# Multi-Agent System With Advanced Context Engineering Techniques

A full-stack ChatGPT-style application powered by a **multi-agent supervisor architecture** built with [deepagents](https://github.com/deepagents-ai/deepagents), [LangGraph](https://langchain-ai.github.io/langgraph/), and [Groq](https://groq.com/). The system uses advanced context engineering techniques — hierarchical delegation, RAG over user documents, session summarization, web research, and filesystem-backed agent skills — to deliver grounded, context-aware responses.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Features](#features)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting API Keys](#getting-api-keys)
- [Environment Variables](#environment-variables)
- [Supabase Database Setup](#supabase-database-setup)
- [Installation](#installation)
  - [macOS / Linux](#macos--linux)
  - [Windows](#windows)
- [Running the Project](#running-the-project)
- [API Endpoints](#api-endpoints)
- [How the Multi-Agent System Works](#how-the-multi-agent-system-works)
- [Context Engineering Techniques](#context-engineering-techniques)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Architecture Overview

```
┌──────────────────────────────────────────────────────────────┐
│                     React Frontend (Vite)                    │
│         Supabase Auth · Chat UI · Document Upload            │
│                    SSE streaming consumer                    │
└──────────────────────┬───────────────────────────────────────┘
                       │  HTTP / SSE
┌──────────────────────▼───────────────────────────────────────┐
│                   FastAPI Backend (Uvicorn)                   │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │              Supervisor Agent (Groq LLM)               │  │
│  │         Routes tasks via `task` tool delegation        │  │
│  │                                                        │  │
│  │  ┌──────────────┐ ┌──────────────┐ ┌───────────────┐  │  │
│  │  │  general-    │ │  research-   │ │   session-    │  │  │
│  │  │  purpose     │ │  agent       │ │   summarize   │  │  │
│  │  │  (reasoning, │ │  (Tavily     │ │   (compress   │  │  │
│  │  │   math,      │ │   web search)│ │    context)   │  │  │
│  │  │   code)      │ │              │ │               │  │  │
│  │  └──────────────┘ └──────────────┘ └───────────────┘  │  │
│  │                                                        │  │
│  │  ┌──────────────────────────────────────────────────┐  │  │
│  │  │  rag-agent (Cohere embeddings + Supabase vector) │  │  │
│  │  └──────────────────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  Image Generation Pipeline (Gemini — separate route)    │ │
│  └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
                       │
        ┌──────────────┼──────────────┐
        ▼              ▼              ▼
   ┌─────────┐  ┌───────────┐  ┌───────────┐
   │Supabase │  │  Cohere   │  │  Tavily   │
   │(Auth +  │  │ Embeddings│  │Web Search │
   │pgvector)│  │           │  │           │
   └─────────┘  └───────────┘  └───────────┘
```

---

## Tech Stack

| Layer           | Technologies                                                                 |
|-----------------|------------------------------------------------------------------------------|
| **Frontend**    | React 18, TypeScript, Vite, Tailwind CSS, Radix UI / shadcn, React Router v6, TanStack Query |
| **Backend**     | FastAPI, Uvicorn, SSE streaming (sse-starlette)                              |
| **Orchestration** | deepagents (`create_deep_agent`), LangGraph, LangChain                     |
| **LLMs**        | Groq (Llama 3.3 70B for main, Qwen3 32B for research) + Google Gemini (images) |
| **Web Search**  | Tavily API                                                                   |
| **RAG**         | Cohere embed-v4.0 (1536 dims) + Supabase pgvector                           |
| **Documents**   | PyPDF, python-docx, CSV loader, RecursiveCharacterTextSplitter              |
| **Auth & DB**   | Supabase (Auth + Postgres + Row Level Security)                              |
| **Prompts**     | LangSmith Hub (versioned) with local fallbacks                               |

---

## Features

- **Multi-agent chat** with real-time SSE streaming and subagent activity indicators
- **Web research** via Tavily (toggleable per message with the Globe icon)
- **RAG** over uploaded documents (PDF, DOCX, CSV, TXT) with vector similarity search
- **Session summarization** — compress chat context or ingest summaries from prior sessions
- **Image generation** via Google Gemini (separate pipeline)
- **Supabase Auth** with email/password sign-up, protected routes, and persistent chat history
- **Agent Skills** — filesystem-backed markdown procedures that guide subagent behavior

---

## Project Structure

```
├── backend/
│   ├── app/
│   │   ├── main.py                  # FastAPI entry point
│   │   ├── ssl_bundle.py            # SSL cert setup (certifi)
│   │   ├── config/
│   │   │   └── settings.py          # Pydantic settings (loads .env from repo root)
│   │   ├── api/routes/
│   │   │   ├── chat.py              # POST /api/chat/stream (SSE)
│   │   │   ├── documents.py         # POST /api/documents/upload (RAG ingest)
│   │   │   ├── images.py            # POST /api/images/generate (Gemini)
│   │   │   └── health.py            # GET  /api/health
│   │   ├── models/
│   │   │   └── schemas.py           # Request/response Pydantic models
│   │   ├── prompts/
│   │   │   └── prompt.py            # LangSmith Hub prompts + fallbacks
│   │   └── services/
│   │       ├── chat_agent.py        # Supervisor + subagents (deepagents)
│   │       ├── embeddings.py        # Cohere embed-v4.0
│   │       ├── image_generation.py  # Gemini image generation
│   │       ├── ingest.py            # Upload → split → embed → store
│   │       ├── document_loaders.py  # PDF / DOCX / CSV / TXT loaders
│   │       ├── text_splitter.py     # RecursiveCharacterTextSplitter
│   │       ├── supabase_vector.py   # Insert chunks + match_document_chunks RPC
│   │       └── skills.py            # Load SKILL.md files
│   ├── skills/                      # Agent skill definitions
│   │   ├── rag/SKILL.md
│   │   ├── session_summarize/SKILL.md
│   │   └── web_research/SKILL.md
│   ├── supabase/
│   │   └── schema.sql               # Full database schema (copy-paste into SQL Editor)
│   └── requirements.txt             # Python dependencies
│
├── frontend/
│   ├── src/
│   │   ├── main.tsx                 # React entry
│   │   ├── App.tsx                  # Routes + providers
│   │   ├── pages/                   # Index (chat), SignIn, SignUp, NotFound
│   │   ├── components/              # Chat UI + shadcn components
│   │   ├── contexts/AuthContext.tsx  # Supabase auth provider
│   │   └── lib/
│   │       ├── api.ts               # Backend API client
│   │       ├── supabase.ts          # Supabase browser client
│   │       └── chatPersistence.ts   # Chat history to Supabase
│   ├── package.json
│   ├── vite.config.ts               # Dev server on port 8080
│   └── tailwind.config.ts
│
├── .env                             # Your secrets (gitignored — YOU create this)
├── .gitignore
└── LICENSE                          # MIT
```

---

## Prerequisites

| Tool       | Version       | Install                                                                  |
|------------|---------------|--------------------------------------------------------------------------|
| **Python** | 3.11+  (3.12+ recommended) | [python.org/downloads](https://www.python.org/downloads/)          |
| **Node.js**| 18+ (LTS recommended)      | [nodejs.org](https://nodejs.org/)                                  |
| **npm**    | 9+            | Comes with Node.js                                                       |
| **Git**    | any           | [git-scm.com](https://git-scm.com/)                                     |

**Accounts you'll need (all have free tiers):**

| Service          | Purpose                       | Sign up                                             |
|------------------|-------------------------------|-----------------------------------------------------|
| **Groq**         | LLM inference (main + research) | [console.groq.com](https://console.groq.com/)      |
| **Supabase**     | Auth, Postgres, pgvector      | [supabase.com](https://supabase.com/)               |
| **Cohere**       | Document embeddings (RAG)     | [dashboard.cohere.com](https://dashboard.cohere.com/) |
| **Tavily**       | Web search (optional)         | [app.tavily.com](https://app.tavily.com/)           |
| **Google AI**    | Image generation (optional)   | [aistudio.google.com](https://aistudio.google.com/) |
| **LangSmith**    | Versioned prompts (optional)  | [smith.langchain.com](https://smith.langchain.com/) |

---

## Getting API Keys

### Groq (required)
1. Go to [console.groq.com](https://console.groq.com/) and sign up
2. Navigate to **API Keys** in the sidebar
3. Click **Create API Key**, copy it

### Supabase (required for auth + RAG)
1. Go to [supabase.com](https://supabase.com/) and create a new project
2. In your project dashboard, go to **Settings > API**
3. Copy the **Project URL** (`SUPABASE_URL`)
4. Copy the **anon/public** key (`VITE_SUPABASE_ANON_KEY` — for the frontend)
5. Copy the **service_role** key (`SUPABASE_SECRET_KEY` — for the backend, keep secret)

### Cohere (required for RAG)
1. Go to [dashboard.cohere.com](https://dashboard.cohere.com/) and sign up
2. Navigate to **API Keys**, copy your key

### Tavily (optional — web search)
1. Go to [app.tavily.com](https://app.tavily.com/) and sign up
2. Copy your API key from the dashboard

### Google AI / Gemini (optional — image generation)
1. Go to [aistudio.google.com](https://aistudio.google.com/)
2. Click **Get API Key** > **Create API key**
3. Copy it

### LangSmith (optional — versioned prompts)
1. Go to [smith.langchain.com](https://smith.langchain.com/) and sign up
2. Navigate to **Settings > API Keys**, create one
3. If not set, the app uses local fallback prompts (no features are lost)

---

## Environment Variables

Create a `.env` file **in the repository root** (next to this README):

```bash
# ─── Required ──────────────────────────────────────────────
GROQ_API_KEY=gsk_your_groq_api_key_here

# Supabase
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SECRET_KEY=eyJhbGciOiJIUzI1NiIsInR...    # service_role key (backend only)

# Frontend Supabase (also used by Vite — prefix with VITE_)
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR...  # anon/public key

# Cohere (RAG embeddings)
COHERE_API_KEY=your_cohere_api_key_here

# ─── Optional ──────────────────────────────────────────────
# Tavily (web search — enable the Globe icon in chat to use)
TAVILY_API_KEY=tvly-your_tavily_api_key_here

# Google Gemini (image generation)
GOOGLE_API_KEY=your_google_ai_api_key_here

# LangSmith (versioned prompts — falls back to local prompts if unset)
LANGSMITH_API_KEY=lsv2_your_langsmith_api_key_here

# ─── Tuning (defaults shown — override if desired) ─────────
# GROQ_MODEL=llama-3.3-70b-versatile
# GROQ_RESEARCH_MODEL=qwen/qwen3-32b
# GROQ_TEMPERATURE=0.6
# GROQ_MAX_TOKENS=4096
# COHERE_EMBED_MODEL=embed-v4.0
# COHERE_EMBED_DIMENSIONS=1536
# CHUNK_SIZE=2000
# CHUNK_OVERLAP=400
# VITE_API_URL=http://127.0.0.1:8000
```

> **Security note:** Never commit `.env`. It is already in `.gitignore`.

---

## Supabase Database Setup

After creating your Supabase project:

1. Open the **SQL Editor** in your Supabase dashboard (left sidebar)
2. Copy the entire contents of [`backend/supabase/schema.sql`](backend/supabase/schema.sql)
3. Paste into the SQL Editor and click **Run**

This creates:
- `profiles` table (auto-populated on user signup via trigger)
- `chat_sessions` and `chat_messages` tables (persistent chat history)
- `user_documents` and `document_chunks` tables (RAG with `vector(1536)` column)
- `match_document_chunks` RPC function (cosine similarity search)
- Row Level Security policies (users can only access their own data)

**Enable Email Auth** (if not already):
1. Go to **Authentication > Providers** in your Supabase dashboard
2. Make sure **Email** provider is enabled
3. For development, you can disable "Confirm email" under **Authentication > Settings**

---

## Installation

### macOS / Linux

```bash
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/Multi-Agent-System-With-Advance-Context-Engineering-Techniques.git
cd Multi-Agent-System-With-Advance-Context-Engineering-Techniques

# 2. Create the .env file (see "Environment Variables" above)
cp /dev/null .env
# Then open .env in your editor and paste your keys

# 3. Set up the Python backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

# 4. Set up the frontend
cd frontend
npm install
cd ..
```

### Windows

**Option A: Command Prompt (cmd)**

```cmd
:: 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/Multi-Agent-System-With-Advance-Context-Engineering-Techniques.git
cd Multi-Agent-System-With-Advance-Context-Engineering-Techniques

:: 2. Create the .env file (see "Environment Variables" above)
type nul > .env
:: Then open .env in Notepad/VS Code and paste your keys

:: 3. Set up the Python backend
python -m venv .venv
.venv\Scripts\activate
pip install -r backend\requirements.txt

:: 4. Set up the frontend
cd frontend
npm install
cd ..
```

**Option B: PowerShell**

```powershell
# 1. Clone the repository
git clone https://github.com/YOUR_USERNAME/Multi-Agent-System-With-Advance-Context-Engineering-Techniques.git
cd Multi-Agent-System-With-Advance-Context-Engineering-Techniques

# 2. Create the .env file (see "Environment Variables" above)
New-Item .env -ItemType File
# Then open .env in your editor and paste your keys

# 3. Set up the Python backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt

# 4. Set up the frontend
cd frontend
npm install
cd ..
```

> **PowerShell execution policy:** If you get an error activating the venv, run:
> ```powershell
> Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
> ```

**Option C: WSL (Windows Subsystem for Linux)**

If you have WSL installed, follow the [macOS / Linux](#macos--linux) instructions inside your WSL terminal.

---

## Running the Project

You need **two terminals** — one for the backend, one for the frontend.

### Terminal 1: Backend (FastAPI)

**macOS / Linux:**
```bash
source .venv/bin/activate
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Windows (cmd):**
```cmd
.venv\Scripts\activate
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Windows (PowerShell):**
```powershell
.venv\Scripts\Activate.ps1
cd backend
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

You should see:
```
INFO:     Uvicorn running on http://127.0.0.1:8000
INFO:     Started reloader process
```

Verify: open [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health) — should return `{"status":"ok"}`.

### Terminal 2: Frontend (Vite)

```bash
cd frontend
npm run dev
```

You should see:
```
  VITE v5.x.x  ready in Xms

  ➜  Local:   http://localhost:8080/
```

Open [http://localhost:8080](http://localhost:8080) in your browser to use the app.

---

## API Endpoints

| Method | Path                      | Description                                      |
|--------|---------------------------|--------------------------------------------------|
| `GET`  | `/`                       | Service info                                     |
| `GET`  | `/api/health`             | Health check                                     |
| `POST` | `/api/chat/stream`        | SSE-streamed chat (multi-agent supervisor)        |
| `POST` | `/api/documents/upload`   | Upload a document for RAG (PDF, DOCX, CSV, TXT)  |
| `POST` | `/api/images/generate`    | Generate an image via Gemini                      |

### Chat request body

```json
{
  "messages": [
    { "role": "user", "content": "What is context engineering?" }
  ],
  "session_id": "optional-uuid",
  "user_id": "optional-supabase-user-id",
  "web_search": false,
  "summarize": false,
  "ingested_session_summary": null
}
```

### SSE event types

| Event type       | Description                                             |
|------------------|---------------------------------------------------------|
| `token`          | Streamed text chunk (`lane`: `"main"` or `"subagent"`)  |
| `subagent_start` | A subagent has been delegated to                        |
| `subagent_end`   | Subagent finished, result available                     |
| `done`           | Stream complete                                         |
| `error`          | An error occurred during processing                     |

---

## How the Multi-Agent System Works

The system uses a **supervisor pattern** where a top-level agent (powered by Groq) receives user messages and decides which specialized subagent to delegate work to via the `task` tool:

### Subagents

| Agent               | Purpose                                             | Tools                        |
|---------------------|-----------------------------------------------------|------------------------------|
| **general-purpose** | Reasoning, math, code, data analysis                | None (no web access)         |
| **research-agent**  | Current events, news, real-time data (conditional)  | `tavily_search`              |
| **session-summarize** | Compress chat history, ingest prior sessions       | None                         |
| **rag-agent**       | Answer from uploaded documents                      | `search_user_knowledge_base` |

### Flow

1. User sends a message via the React frontend
2. Frontend opens an SSE connection to `POST /api/chat/stream`
3. The **supervisor** receives the message and decides whether to answer directly or delegate
4. If delegated, a `subagent_start` SSE event is emitted (shown as a thinking indicator in the UI)
5. The subagent processes the task (possibly calling tools like Tavily or the vector store)
6. Results flow back through the supervisor, which synthesizes a final response
7. Tokens stream to the frontend in real time

### Backend Architecture (deepagents)

```python
create_deep_agent(
    model=llm,                                    # Groq Llama 3.3 70B
    system_prompt=_supervisor_instructions(...),   # Dynamic based on web search toggle
    subagents=[...],                              # The 4 specialized agents above
    backend=CompositeBackend(                     # Layered context storage
        default=StateBackend,                     #   ephemeral state
        routes={
            "/skills/": FilesystemBackend,        #   SKILL.md files on disk
            "/memories/": StoreBackend,           #   cross-thread memory
        }
    ),
    checkpointer=MemorySaver(),                   # Conversation memory per thread
    context_schema=AgentContext,                   # user_id + session summary
)
```

---

## Context Engineering Techniques

This project demonstrates several context engineering patterns:

### 1. Hierarchical Delegation
The supervisor agent never calls tools directly — it routes tasks to the right specialist via the `task` tool. This keeps each subagent focused and prevents tool conflicts.

### 2. Versioned System Prompts (LangSmith Hub)
System prompts are pulled from LangSmith Hub by commit hash, ensuring reproducibility across deployments. Local fallback strings activate when LangSmith is unavailable.

### 3. Strict Tool Naming
The research agent's prompt includes character-by-character spelling of `tavily_search` with common misspellings listed as invalid. This prevents Groq models from hallucinating incorrect tool names.

### 4. Session Context Injection
Prior session summaries are injected as `SystemMessage` prefixes before the conversation history. The `summarize` flag triggers a dedicated subagent to compress context.

### 5. RAG with User-Scoped Vector Search
Documents are chunked (2000 tokens, 400 overlap), embedded with Cohere embed-v4.0, and stored in Supabase pgvector. Retrieval is scoped to the authenticated user via Row Level Security.

### 6. Filesystem Agent Skills
Markdown skill files (`backend/skills/*/SKILL.md`) define step-by-step procedures for each subagent domain. These are loaded via `FilesystemBackend` and available to the agent at runtime.

### 7. Composite Backend Architecture
`CompositeBackend` routes different path prefixes to different storage backends — ephemeral state for scratch work, filesystem for skills, and a persistent store for cross-thread memories.

---

## Troubleshooting

### Common Issues

**`GROQ_API_KEY is not set`**
- Make sure your `.env` file is in the **repository root** (not inside `backend/` or `frontend/`)
- Check that the key name is exactly `GROQ_API_KEY` (no quotes around the value in `.env`)

**`ModuleNotFoundError: No module named 'app'`**
- You must run `uvicorn` from inside the `backend/` directory, not the repo root
- Run: `cd backend && uvicorn app.main:app --reload`

**`CORS error` in browser console**
- The backend allows `localhost:8080` and `localhost:5173`. If your frontend runs on a different port, add it to `allow_origins` in `backend/app/main.py`

**`SSL: CERTIFICATE_VERIFY_FAILED` on macOS**
- The app includes `ssl_bundle.py` which sets SSL env vars from `certifi`. If you still get errors:
  ```bash
  pip install --upgrade certifi
  # macOS-specific: run the certificate install script
  /Applications/Python\ 3.12/Install\ Certificates.command
  ```

**`venv activation fails on Windows PowerShell`**
- Run `Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser` and try again

**Web search returns errors**
- Make sure `TAVILY_API_KEY` is set in `.env` and you toggled the Globe icon in the chat input bar

**RAG returns "No relevant chunks found"**
- Upload a document first via the upload button in the chat UI
- Ensure `COHERE_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SECRET_KEY` are set
- Verify you ran the `schema.sql` in your Supabase SQL Editor

**Image generation fails**
- Set `GOOGLE_API_KEY` or `GEMINI_API_KEY` in `.env`
- The Gemini image model (`gemini-3.1-flash-image-preview`) requires access — check your Google AI Studio quota

**LangSmith prompt pull fails (warning in logs)**
- This is non-fatal. If `LANGSMITH_API_KEY` is unset or invalid, the app uses local fallback prompts. No features are lost.

### Checking if everything works

1. **Backend health:** `curl http://127.0.0.1:8000/api/health` should return `{"status":"ok"}`
2. **Frontend:** Open `http://localhost:8080` — you should see a sign-in page
3. **Chat:** After signing up/in, send a message — you should see streaming tokens
4. **Web search:** Toggle the Globe icon, ask about recent news
5. **RAG:** Upload a PDF, then ask a question about its contents
6. **Image gen:** Use the image generation feature in the chat toolbar

---

## License

This project is licensed under the [MIT License](LICENSE).

Copyright (c) 2026 Sarfaraz Ahmed
