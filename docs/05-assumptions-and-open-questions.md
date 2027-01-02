# Assumptions and open questions

## Confirmed from the brief or Dana

| Item | Status |
|---|---|
| Client is fictional: Tarnfield Commercial Insurance | Confirmed |
| Business is mid-sized US property and general liability insurance | Confirmed |
| Insurance is sold through independent brokers | Confirmed |
| About 1,200 new submissions per month | Confirmed in expanded brief |
| Nine underwriting assistants prepare submissions | Confirmed in expanded brief |
| Fourteen underwriters decide quote, decline, or refer | Confirmed in expanded brief |
| Current first response averages three working days | Confirmed in expanded brief |
| Brokers usually send the same business to several insurers | Confirmed in expanded brief |
| Policy system has an API to create and read records | Confirmed by Dana |
| Appetite guide and underwriting notes are in shared folders | Confirmed by Dana |
| Email is Microsoft 365 | Confirmed by Dana |
| Submissions are mostly PDF and Excel, with some scans | Confirmed by Dana |
| Application forms follow the industry standard | Confirmed by Dana |
| Schedules use whatever layout the broker uses | Confirmed by Dana |
| Five years of claims history is requested | Confirmed by Dana |
| Claims history should be issued within the last 90 days | Confirmed by Dana |
| Appetite guide is a 22 page PDF updated quarterly | Confirmed by Dana |
| Guide lists industries, building types, states, and referral conditions | Confirmed by Dana |
| Any appetite exception is referred, whatever its size | Confirmed by Dana |
| Most common gaps are missing claims history and missing building details | Confirmed by Dana |
| Application form and schedule values often conflict | Confirmed by Dana |
| Underwriters quote up to $10 million insured value | Confirmed by Dana |
| Seniors quote up to $50 million insured value | Confirmed by Dana |
| Insured values above $50 million go to the Chief Underwriting Officer | Confirmed by Dana |
| Audit asks what information Tarnfield had and why it decided | Confirmed by Dana |
| No formal client definition of decision-ready exists | Confirmed by Dana |

## Owner decisions for this build

These come from the project owner, not from Dana, and override earlier working notes where they differ:

- Backend framework: Python FastAPI with LangGraph for the five-step pipeline.
- LLM provider: OpenCode models with `deepseek-v4.1-flash-free` as primary. Paid `deepseek-v4.1-flash` through OpenCode Go is allowed only on quota or availability failures, once per LLM call, never for schema validation retries.
- Document processing: pypdf and openpyxl text parsing only. No OCR. Scanned PDFs without a text layer are marked missing with a note.
- Live business research: TinyFish Search API. Public web results only, with deterministic verification in Python.
- Backend mock intake uses two demo fixture packets, `TAR-2026-0124` (Halstead Precision Metalworks) and `TAR-2026-0125` (Sable Palm Marine Supply). The queue pane has a Receive demo submission control that runs the live pipeline for either packet. The frontend dev console overlays the latest saved trial per submission when the backend is reachable, and its dev Agent trace drawer shows the real trial trace. The other six files remain browser demo data.
- Every backend run is saved as a repository trial under `backend/trials/` with a full trace when available. Secrets stay in the untracked `backend/.env`.
- Two deterministic visuals are built in the console: the Authority path above the preparation report and the exposure bar inside Overview for each location. Both are computed from validated facts and rules; the model does not draw them. A read-only "Ask AI about this file" drawer is built: it answers from the current file's structured context, cites allowlisted sections, and can show those two visuals when the underwriter asks. It cannot change facts, rerun checks, or record or suggest a decision.
- Console visual direction: on January 2, 2027 the owner approved a full Cal.com-style refresh using a Cal.com page as reference. The console moved from the Slate look to a light gray canvas, white 16 px cards, near-black pill primary actions, soft neutral secondary pills, segmented pill tabs, bold tight titles, and floating sheets. Layout, copy, flows, and data did not change. The blue accent stays only for links, focus rings, and the deterministic visual tones.
- The agent must not decline, approve, recommend, or make decisions. It prepares information only.
- Output: hybrid dynamic report. The agent composes report blocks from a fixed block set, a few control facts stay deterministic in code, and the human decision and audit interface is fixed.
- Business research: live public web research for each business, with a verification rule and a separate business context block.
- When live research finds no verified match for a fictional demo business: show no-match plus the search log and rejected near matches.
- Frontend stack: React 19, TypeScript, Vite, Tailwind CSS v4, Radix primitives, React Router, TanStack Query, React Hook Form, Zod, Motion, Phosphor icons, self-hosted Geist fonts, pnpm, Vitest.
- Dev-only agent trace: a top bar toggle on submission pages opens a right-side drawer with the five agent steps, prompts, tool calls, raw outputs, and parsed results. The demo shows a saved reconstruction labelled "Saved demo trace, not a live model run", and the trace is compiled out of production builds. No production observability is needed.

See [Report and research design](06-report-and-research-design.md) for the report and research contract and [Dev agent trace](07-dev-agent-trace.md) for the trace design.

## Working assumptions proposed by us

These assumptions are not confirmed client facts. They should be repeated in the final README.

1. **Primary arrival route:** The shared email inbox is the primary submission route for the demo, based on the expanded brief's current process description.
2. **Core packet:** A typical packet contains a covering note, application form, schedule of locations and values, and claims history.
3. **Photos:** Photos are not treated as a required core document type for the first demo, because Dana had no information about photos. If a photo appears in a sample, the agent should record it as supporting evidence rather than fail the submission.
4. **Mandatory items:** The demo needs a working mandatory list for completeness checking. Until Dana confirms one, mark the list as an assumption. Candidate items are the application form, schedule of locations and values, and current five year claims history, plus the core business, location, value, and operations fields needed for appetite and underwriting review.
5. **Stale claims history:** Claims history issued more than 90 days ago is flagged as stale and treated as missing for decision preparation until refreshed.
6. **Demo appetite guide:** We will write our own demo guide using Dana's confirmed structure: industries, building types, states, and referral conditions.
7. **Demo decline rules and thresholds:** Any specific decline rules, revenue thresholds, payroll thresholds, loss thresholds, or special terms in the demo are invented for demonstration and must be labelled as assumptions.
8. **Policy API shape:** The demo policy connector will model create and read operations for account, submission, and decision records. Exact real endpoints and fields are unknown.
9. **Shared folder shape:** The demo will model appetite guides and underwriting notes as searchable documents with titles, dates, and source references.
10. **Microsoft 365 shape:** The demo inbox will model broker emails, threads, senders, timestamps, and attachments. No real mailbox access is assumed.
11. **Human authority:** The agent prepares information only and never recommends or records a decision. An underwriter, or a higher authority after referral, makes the final decision.
12. **Authority ladder:** Quote authority follows insured value. An underwriter can quote up to $10 million, a senior can quote above $10 million up to $50 million, and the Chief Underwriting Officer handles above $50 million. Appetite exceptions are always referred regardless of value.
13. **Decision-ready definition:** A submission is decision-ready when the core packet is present and readable, building details are present, form and schedule values agree or conflicts are flagged, missing or stale items have a specific broker request, appetite checks and authority routing are complete, and the underwriter can see the information used, preparation report, open items, business context, and sources. This is our working definition because Dana has no formal one.
14. **Conflict handling:** When the application form and schedule disagree, do not silently choose one value. Flag the conflict, show both values and their sources, and ask the broker to confirm.
15. **Decline and referral authority:** The $10 million and $50 million limits are confirmed for quoting. For the demo, declines and referrals follow the same authority ladder unless a higher referral is required by an appetite exception.
16. **Audit snapshot:** The audit record stores the information available at the time of decision and the decision reason. Later corrections are added as new versions and do not overwrite what was known earlier.

## Unknowns Dana has already flagged

- No confirmed arrival route in Dana's document answer, despite the expanded brief saying shared inbox email.
- No information on photos.
- No definitive mandatory list.
- No MCP or A2A requirement or information.
- No specific decline rules.
- No revenue, payroll, or loss thresholds.
- No special quote terms.
- No formal definition of decision-ready.
- No explicit confirmation whether the authority ladder also governs declines and referrals.

## Possible remaining questions, not sent yet

Use remaining questions only if the answer would change the build. Possible topics:

1. Audit and compliance: exact decision record fields, reason codes, retention period, and approval limits.
2. Security: restrictions on broker and business documents, user roles, and whether external email drafting or sending is allowed.
3. Success measures: which current step should improve first, and what outcome counts as success for assistants and underwriters.
4. Scope confirmation: whether pricing support, quote terms, or policy creation are expected inside this product, or remain in the existing policy system.

## Client concerns to answer in our design

Dana asked what we would assume and how we propose connecting to their systems. Our proposed answer is:

- Assume a record create/read API on the policy system and connect through a replaceable policy connector.
- Assume Microsoft 365 provides the shared inbox and broker email threads and connect through a replaceable inbox connector.
- Assume appetite guides and underwriting notes remain documents in shared folders and connect through a replaceable document connector.
- Use mock versions of these connectors for the challenge, with the same visible behaviour expected from real connections.
- Write the agent preparation report, human decision, and audit trail back as structured records so the work remains visible alongside the existing policy system.
