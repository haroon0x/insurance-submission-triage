# Dev agent trace

Status: owner-approved direction, recorded December 31, 2026. The frontend trace is built. A LangGraph backend now makes live model calls and saves each run as a trial with a real trace under `backend/trials/`. When the backend is reachable, the dev drawer renders the latest trial trace for the current submission (`TAR-2026-0124` and `TAR-2026-0125` currently have traced trials); otherwise it falls back to the saved demo reconstruction described below.

## 1. Purpose

The agent trace is a dev-only view of the agentic process for one submission. It shows what each step receives and what it returns, so the owner and reviewers can inspect the agent design.

It is a visibility aid only. It does not change submission facts, report blocks, fixed checks, routing, the audit trail, or decisions.

## 2. Honesty label

The demo has no model provider connected, and no live model call is made. Each trace is rebuilt from existing demo data. The drawer states this at the top:

> Saved demo trace, not a live model run.

It also shows "Not connected in this demo" for the provider and "No model selected in this demo" for the model, plus the report prepared time as "Saved with report".

Prompts and raw outputs show the intended inputs and response shapes. They are not captured model responses. When backend model calls are built and approved, real prompts, provider and model names, and real outputs replace these saved values.

## 3. Where it appears

The trace appears only under `pnpm dev` in `frontend/`. It is available on submission pages only, never on the queue or guidelines pages.

The toggle sits in the top bar to the left of the role switcher. On screens 640 px and wider it shows a terminal icon, the text "Agent trace", and a "Dev" badge. On smaller screens it is an icon-only button with the label "Open dev agent trace". The button opens a right-side drawer over a dimmed page.

## 4. Steps

Every trace has five ordered steps:

| # | Step | Kind |
|---|---|---|
| 01 | Intake | Code |
| 02 | Document extraction | LLM |
| 03 | Business research | LLM |
| 04 | Report composition | LLM |
| 05 | Checks and routing | Code |

LLM means large language model. Code means fixed deterministic logic with no model call.

### 01 Intake (code)

- Input: channel, message ID, sender, firm, subject, and received time.
- Output: one line per packet document with format, page count when present, and parse status.
- This step groups the email and its attachments into one packet. It makes no model call.

### 02 Document extraction (LLM)

- Input: the system prompt and a user message with excerpts of the broker documents. Excerpts are reconstructed from the demo packet data and document metadata. Scanned documents are marked as read by OCR and vision. Documents that did not arrive are listed as not included.
- Output: raw JSON with business details, locations, building details, values, claims, conflicts, and missing fields, followed by a short parsed result.
- The JSON keeps null for absent fields and records both sides of any conflict. The prompt forbids assumptions and decisions.

### 03 Business research (LLM)

- Input: the system prompt and a user message with the business name, legal name, city and state, and street address anchors. The prompt states the verification rule, requires rejection of directory pages and near-name firms, and forbids decisions.
- Tool calls: one `search_web` call per saved query, with its arguments and the candidate results returned.
- Output: raw JSON with status, summary, verified findings, and rejected near matches with reasons, followed by a parsed result.
- The parsed result states that research is external context only and changes nothing in the file. For the demo, no query verifies, so findings are empty and every candidate is listed as rejected.

### 04 Report composition (LLM)

- Input: the system prompt and a user context with the submission header, extracted facts, fixed checks, routing, open items, conflicts, research, and the allowed block list.
- Output: raw JSON with the report blocks, followed by a parsed block list summary.
- For the demo, the raw output matches the stored preparation report. The prompt lists the six allowed block types and forbids decisions.

### 05 Checks and routing (code)

- Input: extracted facts and demo rules.
- Output: the five fixed review checks, value authority, required authority, appetite exception status, and readiness with the open item count.
- This step makes no model call. Checks and routing are computed in code and passed into report composition as read-only context.

### Drawer behavior

- Five step cards run in order. Selecting a card shows that step.
- For each step, the input and output panels sit side by side on wide screens and stack on small screens.
- Copy buttons copy the full input or output of the selected step.
- Step cards show the step time. Step times come from the seeded audit entries and the demo clock, and labels say "demo time".
- On small screens the drawer fills the screen width.

## 5. Production build

The toggle and drawer exist only in dev:

```ts
const DevAgentTrace = import.meta.env.DEV ? lazy(() => import('../../dev/DevAgentTrace')) : null;
```

In a production build this becomes `null`, so the lazy module and its imports are dropped: the drawer, the trace builder, prompts, labels, and drawer styles. The `pnpm build` output contains no trace strings, no dev chunk, and no `.sheet-right` CSS. The deployed demo link is a production build and shows no toggle.

Tradeoff: the trace can be inspected only locally with `pnpm dev`. Showing it on a hosted demo would need a separate, deliberate decision.

## 6. Data boundary

- Trace types live in `frontend/src/dev/agentTrace.ts` and are separate from `Submission`. Nothing is added to the submission data model, the demo store, or local storage.
- `buildAgentTrace(submission)` reads fields that already exist on the selected submission and calls the same shared helpers as the rest of the app (`buildCheckSummary`, `routingForSubmission`, `researchHeadline`, `reportBlockSummary`, and formatting helpers). It does not write anything.
- The trace is rebuilt from the selected submission in memory. Nothing is saved. It appears only on submission pages because the component reads the submission id from the route.

## 7. Files

| File | Role |
|---|---|
| `frontend/src/dev/agentTrace.ts` | Trace types, labels, demo prompts, and `buildAgentTrace` |
| `frontend/src/dev/DevAgentTrace.tsx` | Header toggle and right-side drawer |
| `frontend/src/dev/devAgentTrace.css` | Drawer layout and slide animation, imported only by the drawer |
| `frontend/src/dev/agentTrace.test.ts` | Unit tests across all eight demo submissions |
| `frontend/src/components/layout/AppShell.tsx` | Dev-only lazy mount in the top bar |

## 8. Tests

`pnpm test` includes `agentTrace.test.ts`. For all eight demo submissions it checks:

- five steps in order with the expected code and LLM kinds,
- non-decreasing step times within the receipt and report prepared time,
- every LLM step has a system prompt, user message, raw JSON output, and no code input,
- every code step has an input and no prompt, raw output, or tool calls,
- every system prompt keeps the no-decision rule,
- extraction excerpts and JSON keep conflicts and missing fields,
- every research query becomes a `search_web` call and every rejected near match appears in tool output and final JSON,
- report raw output equals the stored report blocks,
- five check lines, authority routing, appetite exception notices, and readiness match each file.

## 9. Limits and open items

- This is a saved reconstruction, not a live log. There is no real provider, model, prompt version, latency, token count, or live tool call.
- The prompts shown are demo prompts built to the contract in [Report and research design](06-report-and-research-design.md). Real prompts need approval when backend model and search providers are chosen, and this document and the builder then need updating.
- Research results come from the saved demo snapshot. The search tool is not called live.
- Production observability is out of scope for now, per the owner decision. Backend trace capture would need its own decision covering storage, access, privacy, and retention.
- The drawer uses English, like the rest of the demo.
