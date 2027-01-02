from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from app.ask import DEFAULT_ASK_LOG_PATH, ask_file
from app.config import Settings
from app.graph.nodes import ModelOutputError
from app.graph.pipeline import compile_pipeline, run_pipeline
from app.graph.state import PipelineDeps
from app.models.ask import AskRequest, AskResult
from app.models.pipeline import StoredRun
from app.packets import (
    DEFAULT_PACKET_ID,
    DEMO_PACKETS,
    FIXTURES_ROOT,
    PacketNotFoundError,
)
from app.providers.opencode import (
    LLMProvider,
    OpenCodeProvider,
    ProviderError,
    sanitize_text,
)
from app.providers.tinyfish import SearchProvider, TinyFishProvider
from app.store import RunStore


class IntakeRequest(BaseModel):
    packet_id: str = DEFAULT_PACKET_ID


def _trial_summary(run: StoredRun) -> dict[str, object]:
    trace = run.trace
    models: list[str] = []
    for usage in run.meta.models_used:
        if usage.model and usage.model not in models:
            models.append(usage.model)
    return {
        "run_id": run.run_id,
        "submission_id": run.submission.id,
        "business_name": run.submission.business_name,
        "saved_at": (
            trace.saved_at if trace is not None else run.submission.report.prepared_at
        ),
        "models": models,
        "trace_available": trace is not None,
        "file": f"{run.run_id}.json",
    }


def create_app(
    *,
    settings: Settings | None = None,
    llm: LLMProvider | None = None,
    search: SearchProvider | None = None,
    store: RunStore | None = None,
    fixtures_dir: Path | None = None,
    ask_log_path: Path | None = None,
) -> FastAPI:
    app_settings = settings or Settings.from_env()
    app = FastAPI(title="Tarnfield Commercial Insurance Triage API", version="0.1.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:5173"],
        allow_credentials=False,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app_store = store or RunStore()
    deps = PipelineDeps(
        llm=llm or OpenCodeProvider(app_settings),
        search=search or TinyFishProvider(app_settings),
        store=app_store,
        fixtures_dir=fixtures_dir or FIXTURES_ROOT,
    )
    app.state.settings = app_settings
    app.state.deps = deps
    app.state.store = app_store
    app.state.pipeline = compile_pipeline(deps)
    app.state.ask_log_path = ask_log_path or DEFAULT_ASK_LOG_PATH

    def _secrets(current: Settings) -> tuple[str, ...]:
        return (current.opencode_api_key, current.tinyfish_api_key)

    @app.exception_handler(ProviderError)
    async def handle_provider_error(request: Request, exc: ProviderError) -> JSONResponse:
        current: Settings = request.app.state.settings
        return JSONResponse(
            status_code=503,
            content={
                "error": {
                    "code": exc.code,
                    "message": sanitize_text(exc.message, _secrets(current), limit=560),
                }
            },
        )

    @app.exception_handler(RequestValidationError)
    async def handle_request_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        current: Settings = request.app.state.settings
        parts: list[str] = []
        for error in exc.errors()[:3]:
            location = ".".join(
                str(piece) for piece in error.get("loc", ()) if piece != "body"
            )
            message = str(error.get("msg", "Invalid value"))
            parts.append(f"{location}: {message}" if location else message)
        summary = sanitize_text(
            "; ".join(parts) or "Invalid request.", _secrets(current)
        )
        return JSONResponse(
            status_code=422,
            content={"error": {"code": "invalid_request", "message": summary}},
        )

    @app.exception_handler(ModelOutputError)
    async def handle_model_output_error(
        request: Request, exc: ModelOutputError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={"error": {"code": exc.code, "message": exc.message}},
        )

    @app.exception_handler(PacketNotFoundError)
    async def handle_packet_not_found(
        request: Request, exc: PacketNotFoundError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=404,
            content={"error": {"code": "packet_not_found", "message": str(exc)}},
        )

    @app.get("/api/health")
    def health(request: Request) -> dict[str, object]:
        current: Settings = request.app.state.settings
        return {
            "status": "ok",
            "primary_model": current.opencode_model,
            "paid_fallback_enabled": current.opencode_paid_fallback_enabled,
        }

    @app.get("/api/demo/packets")
    def list_demo_packets(request: Request) -> dict[str, object]:
        root: Path = request.app.state.deps.fixtures_dir
        packets = []
        for packet in DEMO_PACKETS.values():
            folder = packet.fixture_dir(root)
            filenames = packet.filenames()
            packets.append(
                {
                    "id": packet.id,
                    "business_name": packet.business_name,
                    "filenames": filenames,
                    "available": all((folder / name).is_file() for name in filenames),
                }
            )
        return {"packets": packets}

    @app.post("/api/demo/intake")
    def run_demo_intake(
        request: Request, payload: IntakeRequest | None = None
    ) -> dict[str, object]:
        packet_id = payload.packet_id if payload is not None else DEFAULT_PACKET_ID
        current = request.app.state
        stored = run_pipeline(packet_id, current.deps, current.pipeline)
        return stored.model_dump(mode="json", by_alias=True)

    @app.post("/api/ask")
    def ask_about_file(payload: AskRequest, request: Request) -> AskResult:
        current = request.app.state
        return ask_file(
            llm=current.deps.llm,
            request=payload,
            log_path=current.ask_log_path,
            clock=current.deps.clock,
        )

    @app.get("/api/runs/{run_id}")
    def get_run(run_id: str, request: Request) -> object:
        stored = request.app.state.store.get(run_id)
        if stored is None:
            return JSONResponse(
                status_code=404,
                content={
                    "error": {
                        "code": "run_not_found",
                        "message": f"Run {run_id} was not found.",
                    }
                },
            )
        return stored.model_dump(mode="json", by_alias=True)

    @app.get("/api/trials")
    def list_trials(request: Request) -> dict[str, object]:
        runs = request.app.state.store.list_runs()
        return {"trials": [_trial_summary(run) for run in runs]}

    @app.get("/api/trials/latest")
    def latest_trial(request: Request) -> object:
        stored = request.app.state.store.latest_run()
        if stored is None:
            return JSONResponse(
                status_code=404,
                content={
                    "error": {
                        "code": "trial_not_found",
                        "message": "No saved trials were found.",
                    }
                },
            )
        return stored.model_dump(mode="json", by_alias=True)

    @app.get("/api/trials/latest-by-submission")
    def latest_trials_by_submission(request: Request) -> dict[str, object]:
        runs = request.app.state.store.latest_runs_by_submission()
        return {
            "trials": [run.model_dump(mode="json", by_alias=True) for run in runs]
        }

    return app


app = create_app()
