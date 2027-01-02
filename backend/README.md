# Tarnfield submission triage backend

This is the first working LangGraph backend for the Tarnfield Commercial Insurance submission triage demo. It runs the mock demo packets `TAR-2026-0124` (Halstead Precision Metalworks) and `TAR-2026-0125` (Sable Palm Marine Supply) through five steps:

1. Intake (code): loads the local fixture packet and extracts text from the PDFs and XLSX file.
2. Document extraction (LLM): reads all parsed document text and returns structured JSON facts, conflicts, and missing items.
3. Business research (nested LangGraph subgraph with its own typed `ResearchState`): three explicit nodes run in order. `plan_queries` asks the LLM for 1 to 3 web search queries, `search` calls TinyFish Search, and `verify` asks the LLM to judge the bounded candidates. Code applies the verification rule before any candidate becomes a finding. The completed research result is written into the parent pipeline state.
4. Checks and routing (code): fixed checks, appetite guide lookup, authority routing, and readiness.
5. Report composition (LLM): returns report blocks from the six allowed block types. A final code step assembles and persists the `Submission`.

The agent prepares the file and never recommends, quotes, declines, or refers. Checks and routing run before report composition and are passed to the report model as read-only context. There is no OCR: PDFs without a text layer get a per-document note and are marked missing.

## Layout

| Path | Role |
|---|---|
| `app/main.py` | FastAPI app factory, CORS, routes, error handlers |
| `app/config.py` | Environment loader and settings |
| `app/packets.py` | Demo packet registry and fixture metadata |
| `app/models/` | Pydantic schemas for LLM outputs, rules, pipeline meta, and `Submission` |
| `app/providers/opencode.py` | OpenCode chat completions client with paid fallback policy |
| `app/providers/tinyfish.py` | TinyFish Search client |
| `app/documents/parsers.py` | pypdf and openpyxl parsing with per-document notes |
| `app/rules/checks.py` | Deterministic checks, appetite guide data, routing, readiness |
| `app/rules/research.py` | Deterministic research verification and research result assembly |
| `app/graph/state.py` | Parent LangGraph pipeline state and dependency container |
| `app/graph/nodes.py` | Intake, extraction, checks, report, finalize nodes and validators |
| `app/graph/research.py` | Nested research subgraph with its own `ResearchState` and three nodes |
| `app/graph/pipeline.py` | Compiled parent LangGraph `StateGraph` and runner |
| `app/models/trace.py` | Pydantic models for the stored `AgentTrace` and its steps |
| `app/models/ask.py` | Pydantic models for `POST /api/ask`: request, compact file context, and result |
| `app/ask.py` | Read-only ask service: context builder, prompt, validation, normalization, ask log |
| `app/trace.py` | Trace capture helpers, step builders, and provider/model labels |
| `app/store.py` | Run persistence under `trials/{run_id}.json` |
| `trials/` | Tracked saved runs and append-only `ask-log.jsonl` |
| `fixtures/TAR-2026-0124/` | Generated mock packet files for Halstead Precision Metalworks |
| `fixtures/TAR-2026-0125/` | Generated mock packet files for Sable Palm Marine Supply |
| `scripts/make_fixtures.py` | Fixture generator for both packets (pure-Python text PDF writer plus openpyxl) |

## Environment

Configuration is read from the process environment, falling back to `backend/.env` through a small built-in loader. Process environment variables take precedence. The `.env` file is gitignored and must not be committed. The `.venv` directory and `data/` scratch output are also gitignored. Saved runs live in `backend/trials/`, which is tracked, so trials are kept in the repository.

| Variable | Purpose |
|---|---|
| `OPENCODE_BASE_URL` | OpenAI-compatible base URL for OpenCode free models |
| `OPENCODE_API_KEY` | OpenCode bearer token |
| `OPENCODE_MODEL` | Primary free model name |
| `OPENCODE_PAID_FALLBACK_BASE_URL` | OpenCode Go base URL for the paid subscription model |
| `OPENCODE_PAID_FALLBACK_MODEL` | Paid Go fallback model name |
| `OPENCODE_PAID_FALLBACK_ENABLED` | `true` or `false`; enables the single paid fallback call |
| `TINYFISH_SEARCH_URL` | TinyFish Search endpoint |
| `TINYFISH_API_KEY` | TinyFish API key sent in `X-API-Key` |
| `OPENCODE_TIMEOUT_SECONDS` | Optional per-call timeout, default `45` |
| `TINYFISH_TIMEOUT_SECONDS` | Optional search timeout, default `20` |

`GET /api/health` never returns keys. Provider errors never include keys or stack traces in API responses.

## Run the API

Use the existing virtual environment at `backend/.venv`.

```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --port 8000
```

CORS allows `http://localhost:5173`.

### Endpoints

- `GET /api/health`: service status, primary model, paid fallback enabled flag.
- `GET /api/demo/packets`: the two demo packets (`TAR-2026-0124` Halstead Precision Metalworks and `TAR-2026-0125` Sable Palm Marine Supply) with `id`, `business_name`, `filenames`, and `available`.
- `POST /api/demo/intake`: runs the LangGraph pipeline synchronously. Body is optional: `{"packet_id": "TAR-2026-0124"}` or `{"packet_id": "TAR-2026-0125"}`. The default is `TAR-2026-0125`. Returns `run_id`, `submission`, `meta` (`models_used`, `timings_ms`, `checks`, `routing`), and `trace`.
- `POST /api/ask`: read-only question about the current file. Returns a grounded text answer, allowlisted section citations, and an optional allowlisted visual. See [Ask AI about this file](#ask-ai-about-this-file).
- `GET /api/runs/{run_id}`: returns the stored run in the same shape. Older runs without a trace validate and return `trace: null`.
- `GET /api/trials`: returns `{"trials": [...]}` with one summary per saved run: `run_id`, `submission_id`, `business_name`, `saved_at`, `models`, `trace_available`, and `file`.
- `GET /api/trials/latest`: returns the newest stored run as JSON, ordered by run id timestamp. Returns HTTP 404 with `{"error": {"code": "trial_not_found", ...}}` when no trial is saved.
- `GET /api/trials/latest-by-submission`: returns `{"trials": [...]}` with the newest stored run for each `submission_id`, ordered by run id. Each entry is a full stored run (`run_id`, `submission`, `meta`, `trace`). Returns `{"trials": []}` when no trial is saved.

### Examples

```bash
curl http://localhost:8000/api/health
curl http://localhost:8000/api/demo/packets
curl -X POST http://localhost:8000/api/demo/intake \
  -H 'Content-Type: application/json' \
  -d '{"packet_id": "TAR-2026-0124"}'
curl http://localhost:8000/api/runs/<run_id>
curl http://localhost:8000/api/trials
curl http://localhost:8000/api/trials/latest
curl http://localhost:8000/api/trials/latest-by-submission
```

Error responses use JSON:

```json
{"error": {"code": "fallback_failed", "message": "..."}}
```

Provider failures and invalid model output after one retry return HTTP 503. Request validation failures return HTTP 422 with code `invalid_request` and a short message that does not echo the request body. Unknown packet or run ids return HTTP 404.

## Ask AI about this file

`POST /api/ask` answers one underwriter question from the current file's structured context. It is read-only: it never edits the stored run, the decision record, or the audit trail.

Request body:

```json
{
  "submission": {"...": "current file JSON"},
  "checks": [{"id": "packet", "label": "Application and schedule received", "state": "pass", "detail": "..."}],
  "routing": {"valueAuthority": "underwriter", "requiredAuthority": "cuo", "hasAppetiteException": true},
  "question": "What is missing on this file?",
  "history": [{"question": "...", "answer": "..."}]
}
```

- `submission` is the file JSON shown in the console. The backend validates a compact `AskSubmission` model and keeps only structured file fields (file header, overview, locations, claims, documents, missing items, conflicts, appetite, research, report, checks, routing). Unknown fields, raw document text, HTML, trace data, and audit entries are dropped before the prompt is built.
- `checks` and `routing` are the review checks and routing shown for the file. Check `state` must be `pass`, `action`, or `referral`. Routing accepts camelCase or snake_case keys.
- `question` is required. Leading and trailing whitespace is collapsed; blank questions and questions over 500 characters are rejected.
- `history` is optional, at most 4 previous exchanges. Each question is limited to 500 characters and each answer to 4000 characters.

Response body:

```json
{
  "answer": "An appetite exception requires Chief Underwriting Officer authority.",
  "citations": ["Appetite", "Authority path"],
  "visual": {"type": "authority_path"},
  "model": "deepseek-v4.1-flash-free",
  "fallback_used": false,
  "timings_ms": {"model": 812, "total": 815}
}
```

`visual` is `null`, `{"type": "authority_path"}`, or `{"type": "exposure_bar", "locationId": "<location id>"}`.

Behavior:

- One OpenCode call per question, with no tools and no TinyFish. The free primary model is tried first and OpenCode Go is used only on quota or availability errors, at most once, as in the pipeline.
- The system prompt answers only from the supplied file context in 1 to 3 plain sentences, says when the file does not contain the answer, and forbids recommending, suggesting, approving, declining, quoting, referring, or deciding.
- The model returns strict JSON with `answer`, `citations`, and `visual`. Invalid JSON, a missing answer, or blank answer text gets one validation retry on the primary model with fallback disabled. A second failure returns HTTP 503 with code `invalid_model_output`; a blank answer reports that the answer must not be blank.
- Results are normalized, not retried: citations are mapped case-insensitively to the allowlist (Overview, Documents, Review checks, Flags, Appetite, Research, Report, Authority path, Exposure), unknown labels are dropped, and duplicates are removed. `authority_path` is accepted without params. `exposure_bar` is kept only when `locationId` matches a location id in the submitted file; otherwise the visual is dropped and the text answer stays.
- Failed asks return the sanitized error and write no log entry. Provider errors return HTTP 503 with a redacted message and never include keys or stack traces.

### Ask log

Each successful ask appends one JSON line to `backend/trials/ask-log.jsonl` (tracked, append-only):

```json
{"timestamp": "...", "submission_id": "TAR-2026-0125", "question": "...", "answer": "...", "citations": ["Appetite"], "visual": null, "model": "deepseek-v4.1-flash-free", "fallback_used": false, "timings_ms": {"model": 812, "total": 815}}
```

`model` and `fallback_used` describe the completion that produced the accepted answer. `timings_ms.model` is the total time in model calls, including a validation retry when one ran, and `timings_ms.total` is the full ask time. The log path can be overridden through `create_app(ask_log_path=...)`; the tests use a temporary path so pytest never writes to `backend/trials/`.

## Trials and trace

Each successful run is saved under `backend/trials/{run_id}.json`. The old trial `run-20270101T191548Z-1a6cebb9.json` was moved from `backend/data/runs/` unchanged and has no trace. `trace` is optional on `StoredRun`, so old run files still validate.

New runs store a `trace` object shaped for the frontend dev AgentTrace view: `submissionId`, `savedAt`, `notice`, `noticeDetail`, `providerLabel`, `modelLabel`, and `steps`. Steps run in execution order: Intake (code), Extraction (LLM), Research (LLM), Checks and routing (code), Report (LLM).

- Intake records the packet id, fixture list, and parsed document text with per-document parse notes.
- Extraction records all prompts sent to the model, raw model output text, the retry text with a clear separator when validation retried, and the validated extraction summary.
- Research carries trace data through the existing `plan_queries`, `search`, and `verify` subgraph nodes. It records prompts from query planning and verification, one `search_web` tool call per TinyFish search with query, purpose, params, and result status plus candidates, labeled raw outputs, and the final research result JSON.
- Checks and routing records the extracted facts summary and readable checks, routing, readiness, and open items output.
- Report records the report prompt, raw model output, and the validated block list plus summary text.
- `providerLabel` is `OpenCode`. `modelLabel` is built from `meta.models_used`: the primary model name when no fallback was used, `model (OpenCode Go fallback)` when all calls fell back, or both when a run mixed them. `savedAt` is the run finished time.
- Trace capture never includes API keys or provider secrets. Prompt and tool result text is recorded without redaction except for secrets already stripped from provider errors.

## LLM and search policy

- Each LLM step sends JSON-only prompts and validates the parsed output with Pydantic.
- A schema or JSON validation error gets one bounded retry with the validation error appended. If the second output is still invalid, the run fails clearly with `invalid_model_output` and no run is stored.
- The primary free model is called at `OPENCODE_BASE_URL` with `OPENCODE_MODEL`. The paid fallback is called at `OPENCODE_PAID_FALLBACK_BASE_URL` with `OPENCODE_PAID_FALLBACK_MODEL`. These are separate endpoints: the OpenCode API balance endpoint bills from account balance, while the OpenCode Go endpoint uses the Go subscription.
- Requests send a custom `User-Agent` and a stable `x-opencode-session` header per provider instance, as OpenCode Go requires for routing and prompt caching.
- The paid fallback is used only when the primary call fails with HTTP 429, 404, 403, 5xx, a timeout, or a network unavailability, and only when `OPENCODE_PAID_FALLBACK_ENABLED` is true.
- At most one paid fallback call is made per LLM call. A schema validation retry never uses paid fallback: the retry calls the primary model with fallback disabled.
- Every run records the models used in `meta.models_used`, including `fallback_used`.
- TinyFish errors and timeouts do not crash the pipeline. If every query fails, research has status `unavailable`; the rest of the pipeline continues.
- Research candidates are capped at the top 8 per query. A candidate is accepted only when the business name and at least one location anchor (city and state, street address, phone, or owned domain) both match. Directory and index pages are rejected. Everything else is listed in `rejected` with a short reason.

## Report block contract

Only these block types are valid: `summary`, `extracted_facts`, `business_context`, `appetite`, `conflicts`, `open_items`.

`summary`, `extracted_facts`, `business_context`, and `appetite` are always required. `conflicts` is required only when extraction returns a conflict. `open_items` is required only when a missing or stale item is open. Unknown block types, duplicate types, contract violations, and decision or recommendation wording in the summary body are rejected and retried once.

The summary body is written by the model. The frontend block ids are assigned in code (`summary`, `extracted-facts`, `business-context`, `appetite`, `conflicts`, `open-items`).

## Fixtures

Both mock packets are generated from `scripts/make_fixtures.py` with four files each.

`TAR-2026-0124` Halstead Precision Metalworks (`fixtures/TAR-2026-0124/`):

- `TAR-2026-0124-AF.pdf`
- `TAR-2026-0124-Schedule.xlsx`
- `TAR-2026-0124-LossRuns.pdf`
- `TAR-2026-0124-CoveringNote.pdf`

`TAR-2026-0125` Sable Palm Marine Supply (`fixtures/TAR-2026-0125/`):

- `TAR-2026-0125-Application.pdf`
- `TAR-2026-0125-StatementOfValues.xlsx`
- `TAR-2026-0125-LossRuns.pdf`
- `TAR-2026-0125-CoveringNote.pdf`

Halstead fixtures are text PDFs and an XLSX workbook readable by pypdf and openpyxl. They state one Green Bay, WI location at 1420 Velp Avenue, masonry protected, 1 story, built 1996, sprinklered, 48,000 sq ft, roof age 7, values of $3.4M building, $2.15M contents, $1.25M business income, $6.8M total, and five-year loss runs issued 2026-12-12 with two closed claims ($12,400 and $19,100). All three Halstead appetite dimensions fall within the demo guide.

Regenerate them from the backend directory:

```bash
cd backend
.venv/bin/python scripts/make_fixtures.py
```

## Tests

Tests use fake LLM and search providers and never call live external APIs.

```bash
cd backend
.venv/bin/python -m pytest -q
```

Or from the repository root:

```bash
backend/.venv/bin/python -m pytest backend/tests -q
```
