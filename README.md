# Tarnfield Commercial Insurance: Submission Intake and Underwriting Triage

Lyzr challenge project for a fictional commercial insurer, Tarnfield Commercial Insurance.

## Current status

Frontend demo built. It runs on mock connectors and fixed demo data in the browser. A LangGraph backend works end to end for two demo packets, `TAR-2026-0124` (Halstead Precision Metalworks) and `TAR-2026-0125` (Sable Palm Marine Supply), with live OpenCode model calls and live TinyFish search. When the backend is reachable at `http://localhost:8000`, the frontend console overlays the latest saved trial for each submission, the queue pane has a Receive demo submission control for live mock intake, the dev Agent trace drawer renders the real trial trace, and the file header has a read-only Ask AI about this file drawer. The other six files still use browser demo data.

What the backend covers:

- FastAPI service in `backend/` with a LangGraph `StateGraph`: mock fixture packet intake, pypdf and openpyxl text parsing, OpenCode LLM document extraction, a nested research subgraph (query planning, TinyFish Search, candidate verification), deterministic Python checks and routing, and OpenCode LLM report composition.
- Two mock demo packets: `TAR-2026-0124` Halstead Precision Metalworks and `TAR-2026-0125` Sable Palm Marine Supply. The Receive demo submission dialog in the queue pane runs the live pipeline for either packet and opens the saved trial.
- The primary free model is `deepseek-v4.1-flash-free`. When it is quota-limited or unavailable, one paid OpenCode Go call (`deepseek-v4.1-flash` at the Go base URL) is allowed per LLM call. Free quota is currently exhausted, so live runs used the Go fallback.
- Every backend run is saved as a trial under `backend/trials/`, tracked in the repository. Each new run stores the full trace: prompts, raw model outputs, TinyFish queries and candidates, parsed results, checks and routing, timings, and models used.
- Read-only `POST /api/ask` answers one underwriter question from the current file's structured context with one OpenCode call (free primary, one Go fallback on quota or availability). It returns plain text, allowlisted section citations, and an optional allowlisted visual (`authority_path` or `exposure_bar` for a valid location id). It never changes the run or decision, never calls tools, drops invalid citations and visuals, and appends successful exchanges to `backend/trials/ask-log.jsonl`.
- Traced trials:
  - `run-20270101T193557Z-f2e9c495` for `TAR-2026-0125`: four Go fallback LLM steps, three TinyFish searches, 24 candidates rejected, no verified match, four checks pass with one appetite referral, readiness decision-ready, required authority Chief Underwriting Officer.
  - `run-20270102T041219Z-425f705a` for `TAR-2026-0124`: four Go fallback LLM steps, three TinyFish searches, 24 candidates rejected, no verified match, all five checks pass, readiness decision-ready, required authority Underwriter.
  - `run-20270101T191548Z-1a6cebb9` for `TAR-2026-0125` is an earlier baseline without a trace.
  - See [backend/README.md](backend/README.md).

What the frontend covers:

- minimal triage console in a Cal.com-inspired neutral theme: light gray canvas, white 16 px rounded cards, black pill primary actions, segmented pill tabs, floating sheets and decision dock, and bold tight titles. A persistent queue card sits beside the selected file on desktop, and a single list or full-width file on narrow screens,
- queue of eight fictional demo submissions, newest first, with search and status filters that keep their state in the URL,
- submission file with header, an Authority path panel (a single hairline-divided strip for insured value, value tier, appetite result, and required authority), the agent preparation report, five fixed review checks, and flag callouts for appetite exceptions, conflicts, and open items above the tabs,
- an exposure bar inside Overview for each location, splitting the scheduled total into building, contents, and business income with printed values and percentages,
- a read-only Ask AI about this file drawer opened from a solid near-black button in the file header: suggested questions, a framed composer with a circular send button, plain answer text with a From citation line, optional authority path or exposure card rendered from validated file data, retry on error, and conversation reset when the file changes,
- six detail tabs on every file: Overview, Research, Appetite, Documents, Broker draft, and Audit, with bulky reference detail collapsed by default (search log, rejected near matches, audit research log),
- a preparation report composed of six trusted block types (`summary`, `extracted_facts`, `business_context`, `appetite`, `conflicts`, `open_items`), rendered by trusted components with no agent decision,
- a live-web business research snapshot for each fictional business: no verified match, the queries run, and the rejected near matches,
- human quote, decline, and refer decisions with authority validation, a floating sticky decision dock, a floating right-side decision sheet, and an audit record,
- demo controls under the Demo data chip in the top bar: mock connectors, reset, and a Guidelines link,
- demo guidelines page showing the working assumptions that still need owner approval,
- a dev-only agent trace drawer on submission pages that shows the five agent steps with prompts, tool calls, raw outputs, and parsed results.

The agent prepares information only. It never recommends, suggests, or records quote, decline, or refer.

### Demo-only pieces

- Mock connectors stand in for the Microsoft 365 shared inbox, the policy system API, and shared folders.
- The eight submissions are fictional, dated December 28 to 30, 2026, and stored in local storage.
- Recorded decisions and the acting role persist in the browser under the `tarnfield-triage-demo-v1` key. Reset demo under Demo data in the top bar clears them.
- Broker clarifications are copy only. Nothing is sent.
- In the frontend demo data, business research uses a saved snapshot of real live searches (December 31, 2026) that returned no verified match. The backend research subgraph calls TinyFish Search live; the latest saved trial per submission overlays matching files in the frontend when the backend is running.
- The Authority path and exposure bar are deterministic visuals computed from validated facts and routing rules. The model does not draw them. The same components render inside Ask this file replies after the frontend checks the chosen visual against the current file.
- Ask AI about this file needs the running backend. When the backend is unreachable, the drawer shows a plain error and a Retry control, with no local answer fallback.
- The frontend Agent trace is dev-only. When the backend is reachable it renders the matching submission's latest live trial trace; otherwise it falls back to the saved demo reconstruction.
- The demo clock is fixed to December 30, 2026 and advances one minute per new event.
- The demo appetite guide and its lists, page references, and thresholds are assumptions, not confirmed Tarnfield rules.
- The agent trace is a saved demo reconstruction labelled "Saved demo trace, not a live model run". It has no model provider connected. It appears only under `pnpm dev` and is left out of production builds, so the deployed demo has no trace toggle.

### Run the frontend

Requires Node.js and pnpm. Dependencies are already installed in `frontend/node_modules`.

```bash
cd frontend
pnpm dev
```

Checks:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

### Run the backend

Requires the existing `backend/.venv`. See [backend/README.md](backend/README.md) for environment variables, endpoints, fixtures, trials, and tests.

```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Run the frontend dev server beside it to see the latest trial overlay and the live trace drawer.

```bash
cd frontend
pnpm dev
```

### Repository layout

- `backend/`: FastAPI and LangGraph service, providers, parsers, deterministic rules, fixtures, tests, and README.
- `frontend/`: React, TypeScript, Vite, Tailwind, Radix, Motion, Phosphor icons, Geist fonts.
- `frontend/src/dev/`: dev-only agent trace builder, drawer, styles, and tests. Not part of the production bundle.
- `docs/`: brief record, client Q&A, scope, Outlook implication, assumptions, report and research design, dev agent trace design, and minimal console design.

## Stored documents

- [Client brief](docs/01-client-brief.md): the expanded brief supplied by the user.
- [Client questions and answers](docs/02-client-qa.md): questions sent to the fictional client agent and the replies received.
- [Requirements and scope](docs/03-scope-and-requirements.md): what to build, based only on the brief and client answers.
- [Outlook implication](docs/04-outlook-implication.md): what the shared Microsoft 365 inbox means for the agent and demo.
- [Assumptions and open questions](docs/05-assumptions-and-open-questions.md): facts, working assumptions, unknowns, and possible remaining questions.
- [Report and research design](docs/06-report-and-research-design.md): approved hybrid report and live research contract.
- [Dev agent trace](docs/07-dev-agent-trace.md): approved dev-only agent trace view, its labels, steps, and production exclusion.
- [Minimal console design](docs/08-minimal-console-design.md): approved triage console layout, Cal neutral tokens, disclosure rules, copy rules, deterministic visuals, design of the read-only Ask AI about this file drawer, demo controls, and responsive behavior.
- [Agent rules](AGENTS.md): approval rule and working agreement for coding agents.

## Scope guardrail

Build only the submission intake and underwriting triage scope in the brief:

- receive and organize broker submissions,
- read PDFs, Excel files, and scans,
- extract and check submission information,
- check the submission against appetite,
- research the business on the live public web and label unverified results,
- prepare a preparation report for a human underwriter, with no decision or recommendation,
- let a human decide to quote, decline, or refer,
- save a complete audit record, including research queries, sources, and rejected matches.

Do not expand into pricing, policy binding, billing, claims, a broker portal, or replacement of the existing policy system unless a later requirement explicitly says so.

## Open decisions and next steps

- Authority path and exposure visuals are implemented in the console, and the Authority path was refined to a single hairline-divided strip on January 2, 2027. No further visual or production UI work is planned without the owner.
- Mock intake, both live demo packets, latest-trial overlays per submission, and live traces are in place for `TAR-2026-0124` and `TAR-2026-0125`.
- Read-only Ask AI about this file is built: it answers from the current file and can show the two approved visuals. It cannot change facts, rerun checks, or record or suggest a decision. Further visual cards or actions need owner approval.
- Each Ask AI about this file question costs one OpenCode call, plus at most one primary-only validation retry when the model returns invalid JSON. Free quota is tried first on every call.
- Run more live pipeline trials only when needed so OpenCode Go fallback usage stays small; free quota is tried first on every call.
- Owner approval of remaining demo rules: mandatory document list, building detail list, stale claims handling, loss signal wording, readiness blocking behavior, and authority for declines and referrals.
- Production concerns out of demo scope: authentication, secrets manager, managed storage, monitoring, and provider contracts.
