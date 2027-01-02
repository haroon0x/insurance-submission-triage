# Report and research design

Status: owner-approved direction, recorded December 31, 2026.

This document turns two owner decisions into a light contract for the frontend and backend:

1. The output is a hybrid dynamic report.
2. Business research runs against the live public web.

It supersedes the earlier recommendation-based output notes in the working documents. Where an older document says the agent prepares a recommendation, read that as the preparation report defined here.

## 1. Boundary

- The agent prepares. A person decides.
- The agent never writes, suggests, or records quote, decline, or refer.
- The preparation report carries findings, sources, gaps, conflicts, external context, and questions for the broker.
- Human decisions and the audit trail live in fixed interface components outside the report stream.

## 2. Three layers

### Layer A: fixed control facts (computed by code)

These values are derived from extracted facts and confirmed rules. The agent cannot write or override them. They appear in the header, fixed checks, and human decision panel, and the decision panel validates against them when a person records a decision.

| Control fact | Basis | Status |
|---|---|---|
| Insured value and value basis | Scheduled total, or the higher figure when form and schedule conflict (conflict stays visible) | Confirmed need; conflict handling is a demo assumption |
| Required authority | Underwriter up to $10M, Senior above $10M to $50M, Chief Underwriting Officer above $50M | Confirmed in client Q&A |
| Appetite referral trigger | Any appetite exception is always referred to the Chief Underwriting Officer, whatever the size | Confirmed in client Q&A |
| Claims currency | Five-year claims history, current if issued within 90 days | Confirmed 90-day rule; stale treated as missing is a demo assumption |
| Open item count and readiness | Missing, stale, and conflicting items. Ready when none are open | Working definition, demo assumption |

Demo rules that are still assumptions and need owner approval before they are treated as policy:

- the mandatory document list and the building detail list,
- stale claims history being treated as missing until refreshed,
- the readiness definition and whether an open item blocks a human decision (the current frontend treats readiness as advisory and records open items with the decision),
- whether declines and referrals follow the same authority ladder as quotes,
- the demo loss signal (a neutral review flag, never a recommendation),
- the demo appetite guide lists and thresholds.

External research never changes a control fact and never triggers routing or a decision.

### Layer B: preparation report (agent-composed blocks)

Each submission carries one report object:

```ts
interface PreparationReport {
  preparedAt: string;
  blocks: ReportBlock[];
}

type ReportBlock =
  | { id: string; type: 'summary'; body: string }
  | { id: string; type: 'extracted_facts' }
  | { id: string; type: 'business_context' }
  | { id: string; type: 'appetite' }
  | { id: string; type: 'conflicts' }
  | { id: string; type: 'open_items' };
```

Rules for blocks:

- Only the six block types above exist. Each type maps to a trusted component and unknown types are skipped.
- The agent chooses which blocks appear. The interface places them in fixed positions: summary at the top, extracted facts, research, and appetite in tabs, and conflicts and open items as flags above the tabs. See [Minimal console design](08-minimal-console-design.md).
- Text is plain text. No raw HTML, no agent-written scripts, no agent-defined layout.
- Links appear only inside the business context block, and only with an http or https URL.
- Blocks draw structured findings from the extracted submission so the same fact is not retyped in free text.
- A summary block describes the file. It does not grade the file or point to a decision.

| Block type | Component | Content source | Included when |
|---|---|---|---|
| `summary` | Preparation report panel | Agent summary text | Always |
| `extracted_facts` | Overview tab | Extracted business, locations, values, claims | Always |
| `business_context` | Research tab | Live web research object, with search log and rejected near matches collapsed | Research ran, including a no-match result |
| `appetite` | Appetite tab and exception callout above the tabs | Appetite findings and guide references | Findings exist |
| `conflicts` | Flags panel conflict card | Conflict items with both values and sources | Form and schedule disagree |
| `open_items` | Flags panel open item card | Missing or stale items, source references, broker question | At least one item is open |

Broker questions appear inside the flags and in the Broker draft tab. The fixed broker clarification draft turns the same items into a copyable email too. Nothing is sent by the product.

### Layer C: fixed action and audit interface

Fixed components around the report content, in the triage console:

- persistent queue list with search, status filters, and one row per submission,
- submission header with insured value, required authority and reason, readiness, broker, and received time,
- fixed checks computed in code and flags for appetite exceptions, conflicts, and open items, both above the tabs,
- tab row for Overview, Research, Appetite, Documents, Broker draft, and Audit; all six stay visible on every file,
- human decision dock with the authority validation and reason form in a right-side sheet,
- broker clarification draft (copy only) in its tab, with an empty state when nothing is asked,
- audit trail in its tab, with research log and information used collapsed.

## 3. Live business research object

The research step runs against the live public web for each business. Its output is stored separately from submission facts:

```ts
interface BusinessResearch {
  status: 'verified_findings' | 'no_verified_match' | 'not_run' | 'unavailable';
  searchedAt: string;
  provider: string;
  summary: string;
  queries: { id: string; query: string; note: string }[];
  findings: {
    id: string;
    title: string;
    url: string;
    siteName: string;
    accessedAt: string;
    summary: string;
    matchedOn: string[];
    conflictNote?: string;
  }[];
  rejected: {
    id: string;
    queryId: string;
    title: string;
    url: string;
    siteName: string;
    reason: string;
  }[];
}
```

### Verification rule

A search result becomes a finding only when it independently matches both:

1. the business name, and
2. at least one location anchor: city and state, street address, phone, or an owned domain that matches the packet.

Anything weaker is rejected. Rejected near matches are listed as rejected with a reason and are never shown as findings. A directory category page, a sitemap, or a company with a similar word or a shared surname is not a match.

### No-match rule (owner approved)

When no result verifies:

- `status` is `no_verified_match`.
- The report says "No verified public information found".
- The block shows the search log: every query, the provider, the search time, the count of rejected near matches, and each rejected match with its reason.
- The block never fills the gap with an unverified result.

### Separation and conflict rules

- External findings sit in their own block with clickable source links, site name, and access date. They never appear inside extracted submission facts.
- If a public source conflicts with the application, the finding keeps both: the source summary and a `conflictNote` that names what the application says and what the source says. The product does not overwrite the file or decide which one is right.
- External research never triggers a decision, referral, or routing change. A person reviews it.
- All queries, findings, rejected matches, access times, and the provider are recorded in the research audit entry. The human decision snapshot lists that business context was held, alongside the documents.

### Fictional demo businesses

The eight demo applicants are fictional. Live searches were run on December 31, 2026 for all eight names using name, city and state, and street address queries. No result verified. Results were unrelated directory pages, sitemaps, similarly named firms in other places, and template pages about a fictional company also named Oakhaven Foods.

The frontend demo therefore uses `no_verified_match` for every submission, with real rejected near matches taken from those searches and marked as a saved demo snapshot. Demo timestamps follow the fixed demo clock of December 30, 2026.

This is honest for fictional data. In production the same rules would accept verified public sources and flag conflicts. Provider and credential choices for live search and the model are still open and need separate owner approval before backend work.

## 4. Audit snapshot

Seeded events for each submission:

1. intake (shared inbox grouping),
2. extraction (documents read, what was mapped),
3. research (queries, rejected matches or verified sources, access time, outcome),
4. report composed (blocks included; states that the agent makes no decision),
5. clarification requested (when already done, as in Marlowe),
6. human decision versions (actor, reason, authority check, information held, readiness and open items at decision time).

The decision entry's information held list includes the parsed documents and one business context line, for example "Business context: live web research (2 searches), no verified match".

## 5. What stays out of the contract

- No pricing, rating, binding, billing, claims handling, or broker portal.
- No agent-written decision, recommendation, score, or suggested action.
- No real mailbox sending or policy system write in the demo.
- No free-form HTML, Markdown rendering, or custom scripts from the agent.
