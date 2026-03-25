---
name: rag
description: Use when the user asks about their own uploaded files, internal notes, or knowledge that should come from vector search over their documents.
---

# RAG over user documents

## When to use

- Questions about PDFs, CSVs, TXT, or DOCX the user uploaded to this product.
- Phrases like "in my document", "according to my file", "what did I upload".

## Steps

1. Reformulate the user question into a **short retrieval query** (keywords + intent).
2. Call `search_user_knowledge_base` with that query (not the whole chat history).
3. **Ground** your answer only in retrieved chunks; if nothing relevant is returned, say so and ask for clarification or a new upload.

## Output

- Quote or paraphrase retrieved text; mention that it comes from the user's materials.
- If chunks conflict, report the conflict and ask the user which source wins.
