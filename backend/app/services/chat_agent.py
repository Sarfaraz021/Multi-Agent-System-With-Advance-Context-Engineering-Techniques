"""Deep Agents supervisor (Groq) with research / session-summarize / RAG subagents."""

from __future__ import annotations

from contextvars import ContextVar
from pathlib import Path
from typing import TypedDict

from deepagents import create_deep_agent
from deepagents.backends import CompositeBackend, FilesystemBackend, StateBackend, StoreBackend
from langchain.agents import create_agent
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_core.tools import tool
from langchain_groq import ChatGroq
from langchain.tools import ToolRuntime
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph.state import CompiledStateGraph
from langgraph.store.memory import InMemoryStore
from tavily import TavilyClient

from app.config.settings import get_settings
from app.prompts.prompt import get_rag_system_prompt, get_research_system_prompt, get_summarize_system_prompt
from app.services.embeddings import embed_query
from app.services.supabase_vector import match_chunks

_request_user_id: ContextVar[str | None] = ContextVar("request_user_id", default=None)

BACKEND_DIR: Path = Path(__file__).resolve().parents[2]


def set_request_user_id(user_id: str | None) -> None:
    _request_user_id.set(user_id)


class AgentContext(TypedDict, total=False):
    user_id: str
    ingested_session_summary: str


def _make_composite_backend():
    """Ephemeral state + on-disk skills + cross-thread /memories/ (InMemoryStore for dev)."""

    def factory(rt):
        return CompositeBackend(
            default=StateBackend(rt),
            routes={
                "/skills/": FilesystemBackend(
                    root_dir=str(BACKEND_DIR / "skills"),
                    virtual_mode=True,
                ),
                "/memories/": StoreBackend(rt),
            },
        )

    return factory


_GP_NO_WEB_SEARCH_PROMPT = (
    "You are a general-purpose assistant that handles multi-step tasks: file operations, "
    "data processing, reasoning, code, and math. "
    "You do not have web search capabilities. If a task requires current internet information, "
    "say so and ask the user to enable the Globe icon or use a search-capable agent."
)


def _supervisor_instructions(*, enable_web_search: bool) -> str:
    if enable_web_search:
        web = (
            "- **research-agent** — THE ONLY agent with web search (Tavily). "
            "Use for any task involving current events, news, prices, or real-time data.\n"
        )
        research_hint = (
            "IMPORTANT: NEVER delegate web/search/news tasks to general-purpose — "
            "it does NOT have web search tools and will error. "
            "Always use **research-agent** for anything that needs internet access.\n"
        )
    else:
        web = (
            "- web search is DISABLED for this request. "
            "If the user asks for current/real-time information, tell them to enable "
            "the Globe (🌐) icon in the input toolbar and resend.\n"
        )
        research_hint = ""

    return f"""You are the main assistant for a ChatGPT-style product.

Delegate work with the `task` tool when specialized help is needed:
{web}{research_hint}- **session-summarize** — summarize prior-session content, compress long context for ingestion, or structure notes for a new chat.
- **rag-agent** — answer from the user's uploaded documents (vector knowledge base).
- **general-purpose** — multi-step tasks that do NOT require web search (file ops, reasoning, math). Never use for web/search tasks.

**Image generation:** You do not generate images inside this chat model. The app has a separate image pipeline (Gemini). If the user asks for a picture, illustration, or to "generate an image":
- Tell them to turn on **Image** in the input toolbar, type what they want, and send; or
- After your reply, they can click **Generate Image** under your message to visualize your last answer.
Never claim that image generation is unavailable — explain these UI steps instead.

For short greetings, clarifications, or tasks you can handle without tools, reply directly.

After a subagent returns, synthesize a concise answer for the user."""


@tool
def search_user_knowledge_base(query: str, runtime: ToolRuntime) -> str:
    """Search the user's uploaded documents (vector / RAG). Use for questions about their files or internal knowledge."""
    ctx = runtime.context or {}
    user_id = ctx.get("user_id") or _request_user_id.get()
    if not user_id:
        return "No user_id in context; cannot search documents."
    try:
        qe = embed_query(query)
        rows = match_chunks(user_id, qe, 8)
    except Exception as e:
        return f"Document search failed: {e!s}"
    if not rows:
        return "No relevant chunks found in uploaded documents."
    lines = []
    for r in rows:
        sim = r.get("similarity")
        content = (r.get("content") or "")[:2000]
        lines.append(f"- (similarity {sim}) {content}")
    return "\n".join(lines)


def _build_tavily_search_tool(api_key: str):
    """
    Plain @tool wrapper around TavilyClient.

    Using the raw client (not langchain-tavily's TavilySearch BaseTool) gives Groq
    a minimal, well-formed JSON schema (just `query: str`).  TavilySearch's Pydantic
    schema includes optional topic/image/depth fields that can cause Groq to reject
    the entire tools list when combined with the other tools added by deepagents'
    auto-middleware (FilesystemMiddleware, TodoListMiddleware).
    """
    client = TavilyClient(api_key=api_key)

    @tool
    def tavily_search(query: str) -> str:
        """Search the web for current, factual information. Use for recent events, news, prices, and anything that may have changed after training data cutoff."""
        result = client.search(query, max_results=5, search_depth="basic", include_answer=True)
        if not result:
            return "No search results found."
        parts: list[str] = []
        if result.get("answer"):
            parts.append(f"**Summary:** {result['answer']}\n")
        for i, r in enumerate(result.get("results", []), 1):
            title = r.get("title", "No title")
            content = r.get("content", "").strip()
            url = r.get("url", "")
            parts.append(f"{i}. **{title}**\n   {content}\n   Source: {url}")
        return "\n\n".join(parts) if parts else "No search results found."

    return tavily_search


def build_chat_agent(*, enable_web_search: bool) -> CompiledStateGraph:
    s = get_settings()
    if not s.groq_api_key:
        raise ValueError("GROQ_API_KEY is not set.")

    llm = ChatGroq(
        model=s.groq_model,
        temperature=s.groq_temperature,
        max_tokens=s.groq_max_tokens,
        groq_api_key=s.groq_api_key,
    )

    subagents: list = [
        # Override general-purpose with an explicit system prompt that bans tavily_search.
        # moonshotai/kimi-k2 hallucinates this tool call from training data when asked to
        # "search" for anything — even when the tool was never registered.  The description
        # also steers the supervisor away from routing web-search tasks here.
        {
            "name": "general-purpose",
            "description": (
                "Multi-step task executor for non-web tasks: reasoning, math, code, "
                "data analysis, file operations. Does NOT have web search — never use "
                "for news/current events/internet queries."
            ),
            "system_prompt": _GP_NO_WEB_SEARCH_PROMPT,
            "tools": [],
        },
    ]

    if enable_web_search:
        if not s.tavily_api_key:
            raise ValueError("TAVILY_API_KEY is not set but web search was requested.")
        research_llm = ChatGroq(
            model=s.groq_research_model,
            temperature=s.groq_temperature,
            max_tokens=s.groq_max_tokens,
            groq_api_key=s.groq_api_key,
        )
        tavily_search = _build_tavily_search_tool(s.tavily_api_key)

        # Compile research-agent as a CompiledSubAgent (dict with "runnable" key).
        # When SubAgentMiddleware receives a spec with "runnable", it uses it as-is and
        # does NOT inject FilesystemMiddleware / TodoListMiddleware / etc.  This gives
        # Groq exactly ONE tool (tavily_search) — eliminating the schema-conflict that
        # caused "attempted to call tool 'tavily_search' which was not in request.tools".
        research_graph = create_agent(
            model=research_llm,
            tools=[tavily_search],
            system_prompt=get_research_system_prompt(),
            name="research-agent",
        )
        subagents.append(
            {
                "name": "research-agent",
                "description": (
                    "Conducts web research with Tavily for current events, facts, and cited sources. "
                    "Use when the user needs up-to-date information from the internet, or when web search is enabled."
                ),
                "runnable": research_graph,
            }
        )

    subagents.append(
        {
            "name": "session-summarize",
            "description": (
                "Summarizes prior-session or ingested chat content for use in a new session. "
                "Use when the user wants a compact recap, ingestion summary, or structured memory."
            ),
            "system_prompt": get_summarize_system_prompt(),
            "tools": [],
        }
    )

    subagents.append(
        {
            "name": "rag-agent",
            "description": (
                "Answers questions using the user's uploaded documents via vector search. "
                "Use when the user refers to their files, uploads, or internal knowledge base."
            ),
            "system_prompt": get_rag_system_prompt(),
            "tools": [search_user_knowledge_base],
        }
    )

    return create_deep_agent(
        model=llm,
        tools=[],  # supervisor + general-purpose get no direct tools; web search is via research-agent
        system_prompt=_supervisor_instructions(enable_web_search=enable_web_search),
        subagents=subagents,
        backend=_make_composite_backend(),
        store=InMemoryStore(),
        checkpointer=MemorySaver(),
        context_schema=AgentContext,
        name="chatgpt-replica-supervisor",
    )


def lc_messages_from_payload(messages: list[dict[str, str]]) -> list[BaseMessage]:
    out: list[BaseMessage] = []
    for m in messages:
        role = m.get("role", "user")
        content = m.get("content", "")
        if role == "system":
            out.append(SystemMessage(content=content))
        elif role == "assistant":
            out.append(AIMessage(content=content))
        else:
            out.append(HumanMessage(content=content))
    return out
