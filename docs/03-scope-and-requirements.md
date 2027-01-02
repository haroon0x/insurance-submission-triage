# Requirements and scope

Owner decisions recorded after this document:

- The agent must not decline, approve, recommend, or make any decision. It prepares information only. See [Report and research design](06-report-and-research-design.md).
- Output is a hybrid dynamic report: agent-composed blocks drawn by fixed components, fixed control facts in code, and fixed human decision and audit interface.
- Business research runs against the live public web, shows verified sources only, and shows a search log with rejected near matches when nothing verifies.
- A dev-only agent trace drawer shows the agent process for each submission, labelled as a saved demo trace and excluded from production builds. See [Dev agent trace](07-dev-agent-trace.md).
- Read-only "Ask AI about this file" drawer in the console: questions are answered from the current file's structured context with allowlisted citations and optional allowlisted visuals (`authority_path` and `exposure_bar`). It never changes facts, checks, status, or decisions. See [Minimal console design](08-minimal-console-design.md).
- Console visual direction: a Cal.com-style neutral theme (light gray canvas, white rounded cards, black pill actions, segmented pill tabs, floating sheets, bold titles). Deterministic visual tones stay unchanged. See [Minimal console design](08-minimal-console-design.md).

## Actors and flow

1. A mid-sized US business asks a broker for property and general liability insurance.
2. The broker prepares and sends a submission to Tarnfield.
3. Tarnfield underwriting assistants currently read the submission, key details into the policy system, check appetite, and ask the broker for missing information.
4. One of 14 underwriters then decides to quote, decline, or refer.
5. The product must help the assistant and underwriter with the first read and preparation. A person still makes the decision.

Brokers usually send the same business to several insurers. The product should therefore help Tarnfield prepare and respond efficiently, but the brief does not ask us to build competitor tracking or a broker-facing portal.

## Operating context from the brief

- About 1,200 new submissions per month.
- Submissions arrive by email to a shared inbox according to the expanded brief.
- Nine underwriting assistants prepare submissions.
- Fourteen underwriters make decisions.
- Current first response time is three working days on average.
- The product sits alongside the existing policy system. It does not replace it.

## Submission contents

A typical submission contains:

- covering note from the broker,
- application form following the industry standard,
- schedule of locations and values, in varying broker layouts,
- claims history covering five years, issued within the last 90 days,
- PDFs and Excel files, with some scans.

Photos may exist in real submissions, but Dana provided no information about photos. Treat photo handling as an open assumption, not a confirmed core requirement.

## Functional requirements

### Intake

- Represent submissions arriving in a shared Microsoft 365 inbox.
- Group each email and its attachments into one submission packet.
- Preserve source details such as sender, subject, received time, attachment names, and document type.
- Support PDF, Excel, and scanned document inputs in the demo data and agent design.

### Agent preparation

- Extract structured information from the application form.
- Extract locations, values, and other schedule information despite different broker layouts.
- Extract or summarize claims history.
- Check whether claims history appears current, using the 90 day issue rule.
- Identify missing, inconsistent, stale, or unclear information.
- Check the business against a demo appetite guide.
- Highlight appetite exceptions and referral triggers.
- Route any appetite exception to referral, whatever the size.
- Route by quote authority according to insured value:
  - up to $10 million: underwriter,
  - above $10 million and up to $50 million: senior,
  - above $50 million: Chief Underwriting Officer.
- Detect conflicts between the application form and the schedule of locations and values.
- Flag missing building details and missing or stale claims history.
- Prepare the submission for the human underwriter as a report of findings, open items, business context, and sources. The report must not recommend quote, decline, or refer.
- Run live web research about the business under the verification and separation rules in the report and research design document.
- Keep the agent role limited to the first read and preparation. The agent must not make, suggest, or record the final quote, decline, or refer decision.

### Assistant and underwriter workflow

- Present a work queue for assistants and underwriters.
- Show the prepared submission, extracted fields, source documents, missing items, appetite findings, business context, risks, and the preparation report.
- Let an assistant record what is missing or conflicting and prepare a request to the broker.
- Show a decision-readiness status using the working definition in the assumptions document.
- Let an underwriter make the final decision: quote, decline, or refer, subject to authority limits.
- Let a referred file move to a person with higher authority, including a senior for values above $10 million and the Chief Underwriting Officer for values above $50 million.
- Record who made each decision and the stated reason.

### Working definition of decision-ready

Dana did not provide a formal definition, so this is our proposed assumption for the build.

A submission is decision-ready when:

1. The core packet is present: application form, schedule of locations and values, and a five-year claims history issued within the last 90 days.
2. Building details needed for the property risk are present.
3. Core values are extracted and the application form and schedule agree, or every difference is flagged for clarification.
4. Missing, stale, unclear, or conflicting items are listed with a specific broker request.
5. The appetite check is complete and any exception is marked for referral.
6. The required authority level is shown from insured value: underwriter up to $10 million, senior above $10 million up to $50 million, Chief Underwriting Officer above $50 million.
7. The underwriter can see the information used, the agent's preparation report, open items, business context, and the source documents.

Decision-ready means ready for a human underwriter to decide. It does not mean the submission must be quoted.

### System connections shown in the product

- Policy system: mock API connector for creating and reading records. The demo should show the product working alongside this system, not replacing it.
- Microsoft 365: mock shared inbox connector for submission emails and attachments. A broker reply can be drafted or simulated. The demo does not need a real mailbox.
- Shared folders: mock document sources for the appetite guide and underwriting notes. The agent should be able to use these stand-in documents and cite them.

### Audit record

For every submission, save:

- submission and document identifiers,
- a snapshot of the information available at the time of decision,
- information used by the agent,
- source documents or passages supporting key findings,
- appetite checks and exceptions,
- authority check and required approval level,
- form to schedule conflicts and how they were handled,
- agent preparation report (blocks, sources, and open items),
- live business research queries, accepted sources, rejected near matches, and access times,
- missing information requests,
- final human decision,
- decision maker,
- decision reason,
- timestamps for preparation and decision steps.

Regulators and internal audit may review this record later.

## Demo data to create later

- Sample broker submissions in PDF, Excel, and scan-like form.
- At least one straightforward submission.
- At least one submission with missing building details.
- At least one submission with missing claims history.
- At least one submission with stale claims history older than 90 days.
- At least one submission where the application form and schedule disagree on values.
- At least one appetite exception requiring referral.
- At least one submission above $10 million and up to $50 million for the senior route.
- At least one high value submission above $50 million for the Chief Underwriting Officer route.
- A demo appetite guide based on Dana's description: industries, building types, states, and referral conditions.
- Mock policy system records.
- Mock shared inbox messages.
- Mock underwriting notes.

## Explicitly out of scope for now

- Replacing the policy system.
- Real Microsoft 365 mailbox access.
- Real policy system API credentials or production integration.
- Automated premium pricing or rating.
- Binding or issuing a policy.
- Billing and premium collection.
- Claims handling.
- Renewals administration.
- A broker-facing portal.
- MCP or A2A as a client requirement.
- Sending real email to brokers.

## Important distinction

A quote, decline, or refer decision in this project is the underwriter's decision on a particular business submission. It is not a general decision to keep or drop the broker as a distribution partner.
