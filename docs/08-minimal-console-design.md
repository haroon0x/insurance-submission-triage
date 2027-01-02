# Minimal console design

Status: owner-approved and implemented, recorded January 1, 2027. Updated January 2, 2027 for the refined Authority path, the read-only Ask drawer, and the full Cal.com-style console refresh.

## 1. Decision

The owner chose Direction C, the triage console, from three researched options, and delegated the token choice to the implementer. The result is a light, minimal console with a persistent queue list beside the selected file, one blue accent, and primary facts open with bulky reference detail one click away.

On January 2, 2027 the owner shared a Cal.com page as the reference design and approved a full console refresh in that style. The console now uses a light gray canvas, white rounded cards, near-black ink, solid black pill primary buttons, soft neutral secondary pills, segmented pill tabs, bold tight titles, and floating sheets. Layout, copy, flows, and data did not change. The blue accent stays only for links, focus rings, and the deterministic visual tones.

Research inputs for this decision: a current UI audit, external minimal product UI research, underwriting triage UX research, three token directions, three structural directions, and an information architecture and copy density audit. Sources are in the research brief delivered to the owner.

## 2. Layout

- **Top bar, 56 px:** sits directly on the gray canvas with no bottom border. Bold Tarnfield wordmark, a white Demo data pill, Guidelines as a text link, a white role switcher pill with a dark circular avatar, and the dev-only agent trace pill. The dark sidebar is removed.
- **Queue list, 336 px column, desktop:** a white 16 px card on the canvas with search, a full-width black Receive demo submission pill, status filter pills, and one row per submission. Rows are at least 60 px tall, rounded at 12 px, with the selected row on a soft gray fill. Rows show business name, city and insured value, and a state marker (Ready, 1 exception, 1 open, 1 conflict, Awaiting broker, Awaiting authority, or a decision version such as Quoted v2). Zero-count filters are hidden until they apply.
- **Queue page:** on desktop the right pane shows a short prompt to select a submission inside a white 16 px card. On narrow screens the queue page shows only the list.
- **File pane, desktop:** content capped at 1000 px on the gray canvas. The header sits on the canvas with reference, inbox message, status, readiness, a bold 30 px title with the Ask AI about this file pill, and one metadata line with dot separators (insured value, required authority and reason, broker, received time). Then the Authority path, the preparation report, a row with Review checks and Flags, and a detail section. Each panel is a white 16 px rounded card with a subtle shadow.
- **First glance:** title and metadata, Authority path, preparation report summary, five fixed checks, flag callouts (appetite exception, conflicts, open items), and the tab row. Conflicts and missing items are never collapsed.
- **Tabs:** a white pill track holds Overview, Research, Appetite, Documents, Broker draft, and Audit on every file. The active tab is a dark ink pill with white text. The active tab is kept in `?tab=`. Selecting a tab scrolls the detail section under the top bar. Arrow keys, Home, and End move between tabs. The detail panel is a white 16 px card.
- **Overview:** extracted facts, locations and building details, and claims history, flattened into definition grids and simple tables.
- **Research:** status line, verified findings when present, and two closed disclosures: Rejected near matches and Search log.
- **Appetite:** finding rows for industry, building, and state. The exception callout stays above the tabs, so the tab does not repeat the routing box.
- **Documents:** one line per document with format, file name, parse state, and attachment number. Inbox and date appear once at the top. The mock-attachment note stays.
- **Broker draft:** the copy-only clarification draft, or a short empty state when nothing is needed.
- **Audit:** recorded events oldest first with collapsed Research log and Information used details. The decision record stays inside its audit entry.
- **Human decision:** a floating sticky card at the foot of the file pane, aligned to the card edges, shows the state (None recorded, Referred to a named authority, Quote recorded, or Decline recorded), the latest version when present, and a neutral black pill button (Record decision, Record next decision, or Revise decision). Below 360 px the card stacks its text and a full-width button. The button opens a floating right-side decision sheet, matching the Ask drawer, that holds the existing form, authority locks, reason validation, confirmation dialog, and result. On phones the sheet is full width.
- **Guidelines page:** a bold 30 px page title on the canvas, a sticky pill nav column, and all sections inside one white 16 px card.

## 3. Copy rules

- A follow-up copy pass on January 1, 2027 cut interface copy further across the console, guidelines, decision sheet, and queue states, and shortened the dev trace step cards, notices, and panel labels. Agent-generated text and the trust copy below stay unchanged.
- Agent-generated text is unchanged: preparation report summary, extracted facts, research summary and reasons, open item text, broker questions, and clarification draft.
- Interface labels and helper lines are shorter. Examples: Overview, Research, Appetite, Documents, Broker draft, Audit; "No verified public information found"; "Shared words or a city, but failed identity verification. Shown for transparency."
- Trust copy stays: "No decision", "The agent prepares. A person decides.", "A person makes the call. The agent prepares the file and never records or suggests a decision.", the demo-data notes, lock reasons, authority limits, source citations, and the browser-saved audit note.

## 4. Decision visuals

Two deterministic visuals sit inside the existing console, computed from validated facts and the Python/frontend rules. The model does not draw them and they never contain a recommendation.

- **Authority path:** a four-node flow above the preparation report: insured value, value tier, appetite result, required authority, with a one-line rule note below. The appetite node uses danger tone for an exception, warn tone for incomplete details, success tone for within guide. It uses the same routing as the decision panel.
- **Authority path refinement (January 2, 2027):** one panel holds a single hairline-divided strip of the four steps. The strip sits in four columns when its card is at least 890 px wide inside (about 1336 px viewport or wider), and stacks below that. Labels are sentence case. The appetite step keeps its tone fill, the neutral and accent fills stay as before, and the arrow separators and nested cards are gone.
- **Exposure bar:** a labeled stacked bar inside Overview for each location, splitting the scheduled total into building, contents, and business income with printed values and percentages. Bar segments use accent tints; the legend carries the same data as text for accessibility.
- Wording in the prototype that implied an exception override ("Always referred", "Outside accepted states") comes from the existing rules and labels. No new recommendation or score appears.
- Small copy rules: the Authority path is shown on every file; exposure appears only when the location total is greater than zero.
- Both visuals have compact variants for the Ask drawer: the Authority path stacks its steps in the narrow column, and the exposure legend uses one row per segment. Content and tones stay the same.

## 5. Read-only Ask AI about this file

The Ask AI about this file button sits beside the business name at 560 px and wider, and spans the file width under the title below that. It is 40 px tall, fully rounded, solid ink (#111111) with white text and a chat icon. It opens a right-side dialog drawer styled with the Cal.com/coss.com look: a floating rounded panel inset 8 px on desktop (16 px corners, 512 px wide) and a full-width flush sheet below 640 px. The same floating sheet style now carries the decision sheet and the dev trace drawer.

- **Header:** explicit title "Ask AI about this file", the subtitle "Read-only answers from this file. The agent does not recommend or decide.", and a 36 px ghost close button.
- **Empty state:** up to three suggested questions as full-width rounded rows (12 px corners, at least 44 px tall) with a small up-right arrow: Show the authority path, Show exposure for Location 1 when the file has a location, and What is missing on this file?
- **Thread:** each exchange shows the question in a soft inset rounded block with a small "You" label, then the reply. A pending reply shows "Reading this file..." with a spinner. A completed reply shows 1 to 3 sentences, a muted "From: ..." citation line with allowlisted section labels, and an optional visual card. A failed reply shows the sanitized message and a small outline Retry button. New replies scroll into view.
- **Visual replies:** the model returns a typed visual request only. The frontend checks it against the current file before rendering: `authority_path` renders the embedded Authority path in a 12 px card; `exposure_bar` renders a compact 12 px card with location, address, scheduled total, and the exposure bar. Unknown types, unknown location ids, or a zero-value location render nothing.
- **Composer:** a single framed input (14 px corners, hairline strong border, dark border and soft ink ring on focus). Inside it: the textarea (two rows, 500 character limit, Enter to send, Shift+Enter for a new line), a footer row with "Enter to send, Shift+Enter for a new line" (hidden below 420 px), the character counter, and a 36 px circular near-black send button with an arrow-up icon. The button is disabled when the draft is empty or a reply is pending; the textarea is disabled while pending. A screen-reader-only label names the field.
- **State:** the conversation lives in the drawer component keyed by submission id, so opening another file starts empty. Escape or the close button closes the drawer.
- **Backend:** `POST /api/ask` builds context from the current structured file JSON plus review checks and routing. Raw document text, HTML, traces, and audit records are dropped before the prompt is built. One OpenCode call answers; invalid JSON gets one primary-only validation retry. Successful exchanges append to `backend/trials/ask-log.jsonl`. The agent has no tools and no write path.
- **Design boundary:** the Ask drawer set the pattern for the full console refresh. The whole console now shares the floating sheets, pill controls, 16 px cards, and neutral palette. Deterministic visuals keep their semantic tones.

## 6. Demo controls

The Demo data chip in the top bar opens a small panel with the demo note, the three mock connector rows, a Guidelines link, and Reset demo. Reset clears browser-stored decisions, audit additions, and the acting role. The Guidelines page notes this location.

## 7. Responsive behavior

Desktop first, with working narrow screens:

- At 1100 px and wider, the white queue card is sticky in a 336 px left column and the file fills the right pane. The Authority path shows four columns only when its card is at least 890 px wide inside; otherwise it stacks.
- Below 1100 px, the list and file swap. `/queue` shows the queue card full width. A file opens full width with a back icon in the breadcrumb row and the floating decision dock. Sheets are full width.
- The top bar keeps the wordmark, Demo data, role avatar, and the dev trace icon at 320 px. The Guidelines link appears from 520 px and the full role name from 640 px.
- The segmented tab row scrolls sideways on phones.
- Below 360 px the decision dock stacks its text above a full-width Record decision pill.
- At 560 px and wider the Ask AI about this file button sits inline beside the title; below that it is a full-width button under the title. The Ask drawer, decision sheet, and dev trace drawer float as rounded 16 px panels inset 8 px at 640 px and wider, and are full width and flush below 640 px. The composer helper line hides below 420 px. The embedded Authority path stacks its four steps, and the exposure legend uses one row per segment.

## 8. Tokens: Cal neutral

Defined in `frontend/src/index.css`. Light only. Local Geist and Geist Mono. Near-monochrome UI with one reserved accent.

| Token | Value |
|---|---|
| Page, panel, inset | `#F4F4F5` canvas, `#FFFFFF` cards, `#F4F4F5` wells |
| Hover, selected | `#ECECEF` hover, `#F4F4F5` selected row |
| Ink | `#111111` primary, `#3F3F46` secondary, `#5F6068` tertiary, `#9B9CA3` disabled |
| Hairline, strong border | `#E4E4E7` card hairlines and dividers, `#8B8B93` control boundaries and overlays |
| Accent | `#2E4FD8`, hover `#2441B8`, soft `#E8EEFA`, line `#B9C7F0`, white text on accent. Used only for links, focus rings, and the deterministic visual tones |
| Success | `#157347`, soft `#E7F4ED`, line `#B7DCC7` |
| Warn | `#8A5300`, soft `#FBF0DB`, line `#E6D0A2` |
| Danger | `#B42318`, soft `#FCE9E7`, line `#EBC2BD` |
| Type steps | 12, 13, 14, 16, 22, 30 px (title 30 px on desktop, 22 px on phones; page titles bold and tight) |
| Shape | panels 16 px, controls 10 px, inputs 12 px, buttons and chips fully rounded pills; dots and radio marks stay round |
| Depth | white cards on the gray canvas carry one subtle panel shadow; popovers, dialogs, and floating sheets carry one stronger shadow |
| Density and motion | queue rows at least 60 px, 40 px minimum row elsewhere; 150 ms state, 200 ms sheet in, 140 ms out; reduced motion zeroes durations |

Contrast, computed with WCAG relative luminance: ink 17.18:1 on the canvas, secondary ink 9.5:1, muted ink 5.69:1 on the canvas and 6.25:1 on white cards, accent 6.51:1 on white, white on ink 18.88:1, status text at least 5.19:1 on soft fills, strong borders 3.08:1 on the canvas and 3.38:1 on white cards. Status is always shown with a text label and, where used, a dot or icon.

Blue is no longer an action fill or a selection fill. Primary actions are ink pills, selected tabs and filters are ink pills, selected rows and checked options use the neutral well and an ink border. Hairlines are decorative; inputs and controls use the strong border or a fill plus text label.

## 9. Files

| File | Role |
|---|---|
| `frontend/src/index.css` | Cal neutral tokens, base styles, console shell, floating sheets, Radix styles |
| `frontend/src/components/layout/AppShell.tsx` | 56 px page-colored top bar, skip link, dev trace mount |
| `frontend/src/components/layout/DemoDataMenu.tsx` | Demo data pill, panel, and Reset demo |
| `frontend/src/components/layout/ConsoleLayout.tsx` | Split shell for queue and submission routes |
| `frontend/src/components/queue/QueuePane.tsx` | Queue card, search, filter pills, rows, loading, empty, and error states |
| `frontend/src/pages/QueuePage.tsx` | Desktop queue prompt |
| `frontend/src/pages/SubmissionPage.tsx` | File pane, Authority path, Ask trigger, flags, tabs, decision dock, error and empty states |
| `frontend/src/components/workspace/FlagsPanel.tsx` | Appetite exception, conflict, and open item flags |
| `frontend/src/components/workspace/AuthorityPath.tsx` | Deterministic authority strip above the report, with an embedded 12 px variant for Ask replies |
| `frontend/src/components/workspace/ExposureBar.tsx` | Exposure split bar and legend for each location in Overview, with a stacked variant for Ask replies |
| `frontend/src/lib/visuals.ts` | Authority path model and exposure segment math |
| `frontend/src/components/workspace/AskFile.tsx` | Read-only Ask AI about this file trigger, floating drawer, framed composer, thread, citations, and visual cards |
| `frontend/src/api/askClient.ts` | `POST /api/ask` request builder, response parsing, sanitized errors |
| `frontend/src/lib/ask.ts` | Citation allowlist, suggested questions, client-side visual resolution |
| `backend/app/ask.py`, `backend/app/models/ask.py` | Ask endpoint logic, compact validated file context, normalization, JSONL log |
| `backend/trials/ask-log.jsonl` | Append-only log of successful live ask exchanges |
| `frontend/src/components/workspace/DecisionDock.tsx` | Floating sticky human decision card |
| `frontend/src/components/workspace/DecisionSheet.tsx` | Floating right-side decision sheet |
| `frontend/src/components/workspace/DecisionPanel.tsx` | Decision form, confirmation, result |
| `frontend/src/pages/GuidelinesPage.tsx` | Guidelines with sticky contents column |
| `frontend/src/dev/DevAgentTrace.tsx` | Dev-only trace, floating rounded drawer on the Cal neutral tokens |

Removed as unused: Brand, SidebarContent, QueueFilters, QueueTable, SummaryStrip, JumpNav, ReportStream, SubmissionHeader, ConflictsBlock, OpenItemsBlock, and PageTransition. Their responsibilities moved into the files above or were cut from the interface.

## 10. What did not change

- Decision logic, authority rules, demo data, checks, research rules, and the audit record model. Ask this file is read-only and never edits them; it only appends to its own ask log.
- Copy, information architecture, routes, report block contract, and the deterministic visual content and tones. The refresh changed presentation only.
- The report block contract and its six block types.
- The dev-only trace behavior: it still appears only on submission pages under `pnpm dev`, and is absent from production builds.
- Routes: `/queue`, `/submissions/:submissionId`, `/guidelines`, and the `/` redirect.
- No packages were added.

## 11. Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (8 files, 83 tests), and `pnpm build` pass.
- Browser run on the dev server at 1440, 1280, 1100, 1099, 768, 390, 360, and 320 px: no horizontal overflow or top-bar overlap on the queue or a file; split panes side by side at 1100 px and wider; list hidden and file full width below; first-glance summary, checks, flags, and tabs visible at 1440 x 900; all eight files render all six tabs.
- Queue search, status filters, URL state, selected row, back link on phones, and the desktop prompt.
- Decision flow as Underwriter and Chief Underwriting Officer: nothing preselected, locked options with reasons, validation errors, confirmation dialog above the sheet, version 1 referral, version 2 quote, dock and queue updates, audit entries, browser storage, focus return on close, and Reset demo.
- Assistant role: all options locked and the submit button unavailable.
- Wren & Hollis conflict flag, Sycamore & Salt open item flag, clean Halstead flags, broker draft draft and empty states.
- Mock states: empty queue, connector error, file load error, unknown submission, and 404 page.
- Dev trace: hidden on queue and guidelines, present on a file, five steps, honesty notice, closes cleanly. No console errors across the run.
- After the copy pass: typecheck, lint, 83 tests, and build pass; a fresh browser capture completed with no console errors; a focused decision-flow smoke test passed 12 of 12 checks (validation, confirmation, referral, dock and queue update, audit, dev trace, demo menu reset).
- Production preview: no trace toggle or dev badge; dev trace strings and `.sheet-right` are absent from the production bundle.
- After adding the Authority path and exposure bar: typecheck, lint, 89 tests (10 files), and build pass. Browser checks on the live Sable and Halstead files, Wren's two locations, and a 390 px mobile viewport passed 11 of 11 with no horizontal overflow or console errors.
- After the Authority path refinement and Ask this file drawer (January 2, 2027): backend `pytest` 79 tests pass; frontend typecheck, lint, 109 tests (12 files), and build pass; the production bundle still has no dev trace chunk or trace strings.
- Live Ask browser run before the redesign: the refined Authority path renders as a four-column strip at 1440 px with the exception and result tones, and stacks to one column at 390 px. The drawer opened from the header on `TAR-2026-0125` and answered three live questions through the Go fallback: authority path (text answer plus embedded Authority path card), exposure for Location 1 (text answer plus exposure card with printed values and percentages), and What is missing on this file? on local seed `TAR-2026-0122` (text only, no visual, sent with Enter). Conversation state reset when returning to the file, Escape closed the drawer, and no console errors appeared. Settled position, overflow, and 320 px checks passed 6 of 6. Those live verification asks are recorded in `backend/trials/ask-log.jsonl`.
- After the Cal.com-style Ask refresh (January 2, 2027): typecheck, lint, 109 tests (12 files), and build pass. A browser run with intercepted `/api/ask` responses, so no model calls, passed 15 of 15 checks: the solid near-black trigger sits beside the title at 1440 px, inline at 700 px, and full width under the title at 390 px; the drawer floats at 512 px with 16 px corners on desktop and is full width at 390 px and 320 px; the framed composer, circular send button, disabled and enabled states, pending state, sanitized error with Retry, retry success with the authority path card, a typed exposure question with its card, scroll to newest answer, and Escape close all behave with no overflow or console errors. One live ask through the real backend and the redesigned drawer returned the exposure answer and card through the Go fallback with no console errors.
- After the full Cal.com-style console refresh (January 2, 2027): backend `pytest` 79 tests pass; frontend typecheck, lint, 109 tests (12 files), and build pass. A browser run at 1440, 1280, 1100, 700, 390, and 320 px passed 46 of 46 checks. It covered the gray canvas and 56 px page-colored top bar, white 16 px cards with soft shadows, black pill primary actions with white text, the full-width Receive demo submission pill, pill filter and segmented tab state with URL updates, the floating decision sheet and Ask drawer, ink-only selection states, the aligned floating decision dock, the stacked dock and full-width record pill at 320 px, the Authority path stacking at 1280 and 1100 px and four columns with one-line labels at 1440 px, unchanged semantic tones in the Authority path and exposure bar, the Guidelines card, and header fit without overlap or overflow at every width, with no console errors.
