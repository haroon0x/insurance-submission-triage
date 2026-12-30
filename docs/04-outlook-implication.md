# What the Outlook shared inbox means for us

## Short answer

It means the **front door** of the current process is an email inbox, not a clean software form.

We do not need a real Outlook connection for the demo. We need to model the working pattern clearly enough that reviewers understand how the agent would connect later.

## Evidence and uncertainty

- The expanded brief says brokers email about 1,200 submissions a month to a shared inbox.
- Dana's document answer said she did not have a confirmed arrival route.
- Working assumption: the shared email inbox is the primary arrival route for the demo, because the expanded brief describes the current process that way.
- This assumption must be listed in the final README.

## What this means for the agent

### 1. Email is an intake channel

The product needs a mock inbox view or an ingestion step that represents:

- broker sender,
- subject,
- received timestamp,
- covering note,
- attachment file names and types,
- linked submission record.

### 2. Attachments are the real submission packet

The agent should treat the attachments as one packet:

- application form,
- schedule of locations and values,
- claims history,
- covering note.

It should classify each document, extract its contents, and connect the extracted facts to the packet.

### 3. Each submission needs a traceable source

Every important extracted field or agent finding should point back to its source email or document. This supports the audit requirement and helps the underwriter trust or correct the agent output.

### 4. Assistants still handle missing information

When information is missing, stale, or unclear, the assistant workflow needs a visible next action:

- mark the missing item,
- record the reason,
- draft a broker reply in the email thread style,
- track whether the broker has responded.

For the demo, sending the email can be simulated. Drafting and tracking the request are the important product behaviours.

### 5. The connector is replaceable

Design the inbox as a connector interface rather than hard-coding mailbox behaviour into the agent. In the demo, the connector reads sample messages. Later, a real Microsoft 365 connector could replace it without changing the preparation workflow.

## Suggested demo behaviour

- Show a shared inbox list.
- Open one email thread and see its attachments grouped as one submission.
- Run the agent first read.
- Review extracted and checked information.
- Draft a missing information request for the broker.
- Record the underwriter decision.
- Show the final audit record.

## Not required for the demo

- Real Microsoft 365 login.
- Reading a live mailbox.
- Sending live email.
- Monitoring arrivals in real time.
- Replacing Outlook for the whole company.
