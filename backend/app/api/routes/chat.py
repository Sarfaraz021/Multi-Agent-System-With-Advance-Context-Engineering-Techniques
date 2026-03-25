"""SSE streaming chat."""

from __future__ import annotations

import json
import logging
from typing import Any, AsyncIterator

logger = logging.getLogger(__name__)

from fastapi import APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from langchain_core.messages import AIMessageChunk, SystemMessage

from app.models.schemas import ChatRequest
from app.services.chat_agent import build_chat_agent, lc_messages_from_payload, set_request_user_id

router = APIRouter(tags=["chat"])


def _sse(obj: dict[str, Any]) -> str:
    return f"data: {json.dumps(obj)}\n\n"


def _chunk_text(chunk: AIMessageChunk) -> list[str]:
    out: list[str] = []
    c = chunk.content
    if isinstance(c, str) and c:
        out.append(c)
    elif isinstance(c, list):
        for block in c:
            if isinstance(block, dict) and block.get("type") == "text":
                t = block.get("text", "")
                if t:
                    out.append(t)
    return out


def _message_content_to_str(m: Any) -> str:
    raw = getattr(m, "content", None)
    if raw is None and isinstance(m, dict):
        raw = m.get("content")
    if isinstance(raw, str):
        return raw
    if isinstance(raw, list):
        parts: list[str] = []
        for block in raw:
            if isinstance(block, dict) and block.get("type") == "text":
                parts.append(str(block.get("text", "")))
        return "".join(parts)
    return str(raw) if raw is not None else ""


def _task_tool_result_text(data: dict[str, Any]) -> str:
    """Best-effort extract final tool result string from deepagents `task` tool end."""
    out = data.get("output")
    if out is None:
        return ""
    update = getattr(out, "update", None)
    if update is None and isinstance(out, dict):
        update = out.get("update")
    if isinstance(update, dict):
        messages = update.get("messages") or []
        for m in messages:
            return _message_content_to_str(m)
    return str(out)[:4000]


async def _stream_tokens(agent: Any, payload: ChatRequest) -> AsyncIterator[str]:
    set_request_user_id(payload.user_id)

    prefix: list[SystemMessage] = []
    if payload.summarize:
        prefix.append(
            SystemMessage(
                content=(
                    "The user asked to summarize the conversation. "
                    "Produce a clear, structured summary: key points, decisions, open questions. Be concise."
                )
            )
        )
    if payload.ingested_session_summary:
        prefix.append(
            SystemMessage(
                content=(
                    "The user selected a prior session to bring into context. Summary:\n\n"
                    f"{payload.ingested_session_summary}\n\nUse this when relevant."
                )
            )
        )

    msgs = prefix + lc_messages_from_payload([m.model_dump() for m in payload.messages])

    thread_id = payload.session_id or "default-thread"
    ctx: dict[str, str] = {}
    if payload.user_id:
        ctx["user_id"] = payload.user_id
    if payload.ingested_session_summary:
        ctx["ingested_session_summary"] = payload.ingested_session_summary

    config = {"configurable": {"thread_id": thread_id}}

    input_state = {"messages": msgs}

    task_stack: list[dict[str, Any]] = []
    subagent_seq = 0

    try:
        async for ev in agent.astream_events(
            input_state,
            config=config,
            context=ctx or None,
            version="v2",
        ):
            event = ev.get("event")

            if event == "on_tool_start" and ev.get("name") == "task":
                data = ev.get("data") or {}
                inp = data.get("input") or {}
                md = ev.get("metadata") or {}
                ns = str(md.get("checkpoint_ns") or "")
                subagent_seq += 1
                sid = f"sa-{subagent_seq}"
                task_stack.append(
                    {
                        "id": sid,
                        "ns": ns,
                        "subagent_type": str(inp.get("subagent_type") or "subagent"),
                        "description": str(inp.get("description") or ""),
                    }
                )
                yield _sse(
                    {
                        "type": "subagent_start",
                        "id": sid,
                        "subagent_type": inp.get("subagent_type") or "subagent",
                        "description": inp.get("description") or "",
                        "checkpoint_ns": ns,
                    }
                )
                continue

            if event == "on_tool_end" and ev.get("name") == "task":
                data = ev.get("data") or {}
                md = ev.get("metadata") or {}
                ns = str(md.get("checkpoint_ns") or "")
                result_text = _task_tool_result_text(data)
                popped: dict[str, Any] | None = None
                if task_stack and task_stack[-1]["ns"] == ns:
                    popped = task_stack.pop()
                else:
                    for i, t in enumerate(task_stack):
                        if t["ns"] == ns:
                            popped = task_stack.pop(i)
                            break
                yield _sse(
                    {
                        "type": "subagent_end",
                        "id": (popped or {}).get("id"),
                        "result": result_text,
                        "checkpoint_ns": ns,
                    }
                )
                continue

            if event != "on_chat_model_stream":
                continue
            chunk = ev.get("data", {}).get("chunk")
            if chunk is None:
                continue
            if not isinstance(chunk, AIMessageChunk) or not chunk.content:
                continue
            texts = _chunk_text(chunk)
            if not texts:
                continue
            md = ev.get("metadata") or {}
            ns = str(md.get("checkpoint_ns") or "")
            lane = "main"
            subagent_id: str | None = None
            for t in reversed(task_stack):
                if t["ns"] == ns:
                    lane = "subagent"
                    subagent_id = t["id"]
                    break
            for text in texts:
                payload_ev: dict[str, Any] = {"type": "token", "text": text, "lane": lane}
                if subagent_id is not None:
                    payload_ev["subagent_id"] = subagent_id
                yield _sse(payload_ev)

        yield _sse({"type": "done"})
    except Exception as e:
        logger.exception("chat stream failed")
        err_msg = str(e)
        if len(err_msg) > 2000:
            err_msg = err_msg[:2000] + "…"
        yield _sse({"type": "error", "message": err_msg})
        yield _sse({"type": "done"})


@router.post("/chat/stream")
async def chat_stream(body: ChatRequest) -> StreamingResponse:
    try:
        agent = build_chat_agent(enable_web_search=body.web_search)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    return StreamingResponse(_stream_tokens(agent, body), media_type="text/event-stream")
