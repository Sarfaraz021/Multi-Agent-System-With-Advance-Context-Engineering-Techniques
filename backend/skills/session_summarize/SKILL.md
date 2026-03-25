---
name: session_summarize
description: Use when the user wants to compress or ingest content from a prior chat session into the current conversation.
---

# Session summarization

## When to use

- The user chose to **summarize** the current chat or **ingest** another session.
- You receive a **summary block** in the system message for an ingested session—treat it as authoritative context for that session.

## Steps

1. Identify **goals** of the prior session (decisions, open questions, key facts).
2. Produce a **short structured summary**: context → conclusions → open items.
3. When answering in the new session, **do not contradict** the ingested summary unless the user updates facts.

## Output

- Prefer bullet lists for decisions and action items.
- Keep under ~400 words unless the user asks for more.
