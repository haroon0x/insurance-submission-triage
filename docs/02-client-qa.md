# Client questions and answers

The client contact is Dana Whitfield, Head of Underwriting Operations. Responses come from an AI agent acting for the fictional client.

## Question 1: Existing policy system and interfaces

**Question sent:**

> What does your existing policy system look like, and are there any specific integration or compatibility requirements I should build for?
>
> I'm thinking of building an agent that takes in broker submissions and presents the prepared submission and recommendation in a web UI. Would exposing the agent through MCP and A2A be enough for it to work alongside your current system, or are there specific interfaces or workflows it needs to support?

**Reply received:**

> Our policy system has an API to create and read records. Our appetite guide and underwriting notes sit in shared folders, and email is Microsoft 365. I don't have anything on MCP or A2A, or on other interface requirements. My concern is that it works with those systems. What would you assume, and how would you propose connecting to them?

**What this tells us:**

- The policy system exposes an API for creating and reading records.
- The appetite guide and underwriting notes are documents in shared folders.
- Email uses Microsoft 365.
- The client agent has no stated MCP or A2A requirement.
- We must propose working assumptions and a connection approach.

## Question 2: Submission documents and format

**Reply received:**

> Submissions are mostly PDFs and Excel, with some scans. Application forms follow the industry standard, while schedules come in whatever layout the broker uses. We ask for five years of claims history, issued within the last 90 days. I don't have a confirmed arrival route, anything on photos, or a definitive mandatory list. What would you assume for those?

**What this tells us:**

- Main formats are PDF, Excel, and some scanned documents.
- Application forms follow an industry standard form.
- Schedules have broker-specific layouts, so extraction must tolerate layout variation.
- Tarnfield requests five years of claims history.
- Claims history should have been issued within the last 90 days.
- Arrival route is not confirmed by this answer, although the expanded brief says brokers email a shared inbox.
- No information was provided about photos.
- No definitive mandatory document or field list was provided.
- We must state assumptions for arrival route, photos, and mandatory items.

## Question 3: Appetite guide and referral rules

**Reply received:**

> The guide is a 22-page PDF, updated quarterly, listing the industries, building types and states we accept and what must be referred. Any exception is referred, whatever its size. Insured values above $50 million go to the Chief Underwriting Officer. I don't have specific decline rules, revenue, payroll or loss thresholds, or special terms. Please write your own version for the demo. What would you assume?

**What this tells us:**

- The real guide is described as a 22 page PDF.
- It is updated quarterly.
- It lists accepted industries, building types, and states.
- It lists what must be referred.
- Any appetite exception must be referred, regardless of submission size.
- Insured values above $50 million go to the Chief Underwriting Officer.
- No specific decline rules, revenue thresholds, payroll thresholds, loss thresholds, or special terms were provided.
- We are explicitly allowed to write a demo version of the appetite guide.
- Demo decline rules and thresholds must be labelled as assumptions created for the demo, not as confirmed Tarnfield rules.

## Question 4: Decision-ready submission, authority, and audit

**Question sent:**

> What does a decision-ready submission look like for an assistant handing it to an underwriter, and what are the few rules the agent must never get wrong: what makes a submission incomplete or unready, what always requires referral or senior approval, and what must the final record show for audit?

**Reply received:**

> Submissions most often lack claims history or building details, and form and schedule values often conflict, so we ask the broker. Appetite exceptions are always referred. Underwriters quote up to $10 million insured value, seniors $50 million, then the Chief Underwriting Officer. Audit asks what information we had and why we decided. I have no formal decision-ready definition; what would you assume?

**What this tells us:**

- The most common submission gaps are missing claims history and missing building details.
- Application form values and schedule values often conflict.
- When information is missing or conflicting, assistants ask the broker for clarification.
- Appetite exceptions are always referred.
- Quote authority tiers by insured value:
  - Underwriter: up to $10 million.
  - Senior: up to $50 million.
  - Chief Underwriting Officer: above $50 million.
- Audit asks what information the company had at the time of decision and why it decided that way.
- There is no formal client definition of decision-ready. We must define it as a working assumption and make it visible in the product and README.
