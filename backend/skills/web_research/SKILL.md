---
name: web_research
description: Use when the user needs current, factual information from the web or asks to search the internet. Guides structured research with Tavily.
---

# Web research

## When to use

- Questions about recent events, prices, news, or anything that may have changed after training data.
- The user enabled web search or explicitly asks to look something up online.

## Tool name (must match the host exactly)

The bound tool name is exactly **`tavily_search`** (lowercase, one underscore). Common model typos such as `tverily_search`, `trewily_search`, or `tavily-search` are **invalid** and will error — always use `tavily_search`.

## Steps

1. **Clarify** the information need in one short sentence (internally).
2. **Query** `tavily_search` with a focused search string. Prefer 1–3 targeted queries over one vague query.
3. **Read** titles and snippets; open more specific follow-up searches if gaps remain.
4. **Synthesize** an answer with bullet points or short paragraphs.
5. **Cite** sources using the URLs returned (domain + path is enough).

## Output

- Lead with the direct answer, then supporting detail.
- Keep raw JSON or long paste out of the user-facing reply; summarize instead.
