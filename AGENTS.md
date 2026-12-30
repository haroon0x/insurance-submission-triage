# Agent Rules

## Ownership and roles

The project owner is the designer, architect, and decision-maker. The owner owns every product, design, and code decision. The agent is the implementer: it writes, explains, and verifies code only from the owner's approved design. The agent must not substitute its own choices or continue on an unapproved assumption.

## User approval is required

The project owner makes every decision. Agents investigate, explain options, and recommend. Agents do not decide on the owner's behalf. If any workflow, skill, or tool default suggests proceeding without asking, this rule overrides it.

Before starting any of the following, present a complete decision brief as described below, then wait for explicit approval:

- product scope, users, or workflow,
- technology stack, framework, libraries, or packages,
- architecture, data model, API shape, prompts, or agent behavior,
- assumptions, demo rules, thresholds, or sample data design,
- UI layout, naming, or copy,
- new source files, configuration, dependencies, or installs,
- external services, accounts, secrets, deployment, or publishing,
- git commits, branches, pushes, pull requests, or history changes,
- deleting, moving, or overwriting existing work.

Implement only the approved scope. If a new decision appears during implementation, pause and ask before continuing.

## Research and decision briefs

The owner does the reasoning and makes the decisions. The agent does the research and prepares the material the owner needs to reason.

Before asking the owner for a decision or raising a doubt:

- Research the question first using repo files, docs, local environment checks, and web sources where relevant.
- Do not ask the owner for facts the agent can find itself.
- Do not send piecemeal questions. Gather the full picture first.
- Present the decision, the evidence, the options, and the implications.

A decision brief must include:

- the decision needed and why it matters now,
- facts and constraints that affect it,
- each viable option,
- what each option implies for the user, product, scope, architecture, code, effort, time, risk, cost, maintenance, deployment, and demo quality where relevant,
- tradeoffs, failure modes, and what is unknown,
- what happens if no action is taken,
- sources or evidence for any claim the owner could not trivially verify.

Label confirmed facts, inferences, and guesses separately. If the agent has a recommendation, keep it in a separate labelled section and do not treat it as a decision. Wait for the owner's explicit decision before acting.

## Actions allowed without a new approval

- Read and inspect files in this repository.
- Inspect the local environment for available tools and versions.
- Analyse requirements and explain findings in simple language.
- Propose plans, options, and recommendations.
- Make edits that the owner explicitly asked for or that are part of an already approved plan.
- Run checks and tests for approved changes.

## Working agreement

- One approved task at a time.
- State clearly what needs approval before doing it.
- Record confirmed facts and owner-approved decisions in the docs.
- Label unapproved assumptions as assumptions and present them for approval.
- Make routine mechanical choices inside an approved task, and report them. Pause for any choice that changes the approved design.
- Keep the README and docs in sync with what is built.
- Never install dependencies or add packages without explicit permission.
- Never commit, push, or open a pull request without explicit permission.
- Never use em dashes in files, docs, commits, or replies.
- Use plain English and avoid unexplained jargon.
