from __future__ import annotations

import json
import re
from pathlib import Path

from app.config import BACKEND_ROOT
from app.models.pipeline import StoredRun

RUN_ID_PATTERN = re.compile(r"^[A-Za-z0-9_-]+$")


class RunStore:
    def __init__(self, runs_dir: Path | None = None) -> None:
        self._runs_dir = runs_dir or (BACKEND_ROOT / "trials")

    @property
    def runs_dir(self) -> Path:
        return self._runs_dir

    def _path_for(self, run_id: str) -> Path:
        if not RUN_ID_PATTERN.fullmatch(run_id):
            raise ValueError("Invalid run id.")
        return self._runs_dir / f"{run_id}.json"

    def save(self, run: StoredRun) -> Path:
        self._runs_dir.mkdir(parents=True, exist_ok=True)
        target = self._path_for(run.run_id)
        payload = run.model_dump(mode="json", by_alias=True)
        temp = target.with_name(f".{target.name}.tmp")
        temp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        temp.replace(target)
        return target

    def get(self, run_id: str) -> StoredRun | None:
        if not RUN_ID_PATTERN.fullmatch(run_id):
            return None
        path = self._path_for(run_id)
        if not path.exists():
            return None
        return StoredRun.model_validate_json(path.read_text(encoding="utf-8"))

    def list_runs(self) -> list[StoredRun]:
        if not self._runs_dir.exists():
            return []
        runs: list[StoredRun] = []
        for path in self._runs_dir.glob("*.json"):
            if not RUN_ID_PATTERN.fullmatch(path.stem):
                continue
            runs.append(StoredRun.model_validate_json(path.read_text(encoding="utf-8")))
        return sorted(runs, key=lambda run: run.run_id)

    def latest_run(self) -> StoredRun | None:
        runs = self.list_runs()
        return runs[-1] if runs else None

    def latest_runs_by_submission(self) -> list[StoredRun]:
        latest: dict[str, StoredRun] = {}
        for run in self.list_runs():
            latest[run.submission.id] = run
        return sorted(latest.values(), key=lambda run: run.run_id)
