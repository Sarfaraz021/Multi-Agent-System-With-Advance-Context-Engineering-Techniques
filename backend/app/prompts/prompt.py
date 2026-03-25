"""Subagent system prompts from LangSmith Hub (with local fallbacks)."""

from __future__ import annotations

import logging
from functools import lru_cache
from typing import Any

from langchain_core.prompts import BasePromptTemplate, ChatPromptTemplate, PromptTemplate
from langchain_core.runnables.base import RunnableSequence
from langsmith import Client

from app.config.settings import get_settings

logger = logging.getLogger(__name__)

# Hub identifiers (repo:commit hash suffix)
RESEARCH_PROMPT_HUB = "research-agent-system_prompt:3bcf0eff"
RAG_PROMPT_HUB = "rag-agent-system-prompt:5fbf8dac"
SUMMARIZE_PROMPT_HUB = "summarize_agent_system_prompt:ae000542"

_FALLBACK_RESEARCH = (
    "You are a research specialist. Use the web search tool named exactly `tavily_search` to gather sources. "
    "Return a short summary with bullet key findings and list URLs you relied on. "
    "Keep tool output out of the main reply; synthesize. Under 500 words unless asked."
)

_FALLBACK_SUMMARIZE = (
    "You summarize session content for another assistant. "
    "Output: context → key points → decisions → open questions. Be concise."
)

_FALLBACK_RAG = (
    "You retrieve user-specific knowledge. Call search_user_knowledge_base with a focused query. "
    "Ground answers in retrieved chunks; if empty, say no relevant documents were found."
)

# Groq rejects tool calls whose name does not match bound tools (models often typo the name).
_RESEARCH_TOOL_SUFFIX = (
    "\n\n## Tool usage (strict — read before every tool call)\n"
    "You have exactly one web search tool. The API registers it under this exact string:\n"
    "  tavily_search\n"
    "Rules:\n"
    "- Copy that name character-for-character: starts with t-a-v-i-l-y, underscore, s-e-a-r-c-h.\n"
    "- Use lowercase only. One underscore between tavily and search. No hyphens.\n"
    "- Invalid examples that WILL FAIL (do not use): tverily_search, trewily_search, trevily_search, "
    "tavily-search, tavilysearch, verily_search, tavily_search_tool.\n"
    "- If unsure, output the tool call name again as: tavily_search\n"
)


def _unwrap_prompt_template(obj: Any) -> BasePromptTemplate | None:
    if isinstance(obj, BasePromptTemplate):
        return obj
    if isinstance(obj, RunnableSequence) and isinstance(obj.first, BasePromptTemplate):
        return obj.first
    return None


def _prompt_template_to_text(t: BasePromptTemplate) -> str:
    if isinstance(t, ChatPromptTemplate):
        iv = getattr(t, "input_variables", None) or []
        ctx = {k: "" for k in iv}
        try:
            msgs = t.format_messages(**ctx)
        except Exception:
            msgs = t.format_messages()
        parts: list[str] = []
        for m in msgs:
            c = getattr(m, "content", m)
            if isinstance(c, str):
                parts.append(c)
            elif isinstance(c, list):
                for block in c:
                    if isinstance(block, dict) and block.get("type") == "text":
                        parts.append(str(block.get("text", "")))
        return "\n\n".join(parts) if parts else ""
    if isinstance(t, PromptTemplate):
        iv = getattr(t, "input_variables", None) or []
        ctx = {k: "" for k in iv}
        return t.format(**ctx)
    return str(t)


def _pulled_object_to_system_string(obj: Any) -> str:
    if isinstance(obj, str):
        return obj
    tmpl = _unwrap_prompt_template(obj)
    if tmpl is not None:
        return _prompt_template_to_text(tmpl).strip()
    return str(obj).strip()


def _pull_prompt_text(hub_id: str) -> str:
    s = get_settings()
    if not s.langsmith_api_key:
        raise RuntimeError("LANGSMITH_API_KEY is not set")
    client = Client(api_key=s.langsmith_api_key)
    pulled = client.pull_prompt(hub_id)
    return _pulled_object_to_system_string(pulled)


@lru_cache(maxsize=1)
def get_research_system_prompt() -> str:
    try:
        return _pull_prompt_text(RESEARCH_PROMPT_HUB) + _RESEARCH_TOOL_SUFFIX
    except Exception as e:
        logger.warning("Using fallback research system prompt (LangSmith pull failed): %s", e)
        return _FALLBACK_RESEARCH + _RESEARCH_TOOL_SUFFIX


@lru_cache(maxsize=1)
def get_summarize_system_prompt() -> str:
    try:
        return _pull_prompt_text(SUMMARIZE_PROMPT_HUB)
    except Exception as e:
        logger.warning("Using fallback session-summarize system prompt (LangSmith pull failed): %s", e)
        return _FALLBACK_SUMMARIZE


@lru_cache(maxsize=1)
def get_rag_system_prompt() -> str:
    try:
        return _pull_prompt_text(RAG_PROMPT_HUB)
    except Exception as e:
        logger.warning("Using fallback RAG system prompt (LangSmith pull failed): %s", e)
        return _FALLBACK_RAG
