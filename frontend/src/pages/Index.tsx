import { useState, useRef, useEffect } from "react";
import { Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import ChatSidebar from "@/components/ChatSidebar";
import ChatInput from "@/components/ChatInput";
import ChatMessage, { type Message } from "@/components/ChatMessage";
import SessionSummarySheet from "@/components/SessionSummarySheet";
import { UserMenu } from "@/components/UserMenu";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import {
  createSession,
  deleteSessionRemote,
  loadMessages,
  loadSessionList,
  loadSessionSummaries,
  persistSessionMessages,
  saveSessionSummaries,
} from "@/lib/chatPersistence";
import { DEV_USER_ID, generateImage, streamChat, uploadDocument, type ChatMessageDTO } from "@/lib/api";

/** Messages for the composer before a session id exists */
const DRAFT_KEY = "__draft__";

const Index = () => {
  const { user } = useAuth();
  const userId = user?.id ?? DEV_USER_ID;

  const [sessions, setSessions] = useState<{ id: string; title: string; date: string }[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [activeSession, setActiveSession] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const messagesPerSessionRef = useRef<Record<string, Message[]>>({});
  const prevUserIdRef = useRef<string | undefined>(undefined);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const [summaryOpen, setSummaryOpen] = useState(false);
  const [summaryText, setSummaryText] = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [sessionSummaries, setSessionSummaries] = useState<Record<string, string>>({});
  const [ingested, setIngested] = useState<{ sessionId: string; title: string; text: string } | null>(null);
  const [ingestSelectionId, setIngestSelectionId] = useState<string | null>(null);
  const [documentUploading, setDocumentUploading] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    setSessionSummaries(loadSessionSummaries(user.id));
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    saveSessionSummaries(user.id, sessionSummaries);
  }, [user?.id, sessionSummaries]);

  useEffect(() => {
    const id = user?.id;
    if (!id) return;
    if (prevUserIdRef.current !== undefined && prevUserIdRef.current !== id) {
      setActiveSession(null);
      setMessages([]);
      messagesPerSessionRef.current = {};
    }
    prevUserIdRef.current = id;
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    setSessionsLoading(true);
    void loadSessionList(user.id)
      .then((list) => {
        if (!cancelled) setSessions(list);
      })
      .catch((e) => {
        toast.error(e instanceof Error ? e.message : "Could not load conversations.");
      })
      .finally(() => {
        if (!cancelled) setSessionsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  /** Save current thread after edits (skip while streaming). */
  useEffect(() => {
    if (!user?.id || sessionsLoading || !activeSession || isLoading) return;
    const t = setTimeout(() => {
      void persistSessionMessages(activeSession, user.id, messages).catch((e) => {
        console.error(e);
      });
      setSessions((prev) => {
        const i = prev.findIndex((s) => s.id === activeSession);
        if (i <= 0) return prev;
        const copy = [...prev];
        const [row] = copy.splice(i, 1);
        return [{ ...row, date: "Today" }, ...copy];
      });
    }, 700);
    return () => clearTimeout(t);
  }, [messages, activeSession, user?.id, sessionsLoading, isLoading]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const k = activeSession ?? DRAFT_KEY;
    messagesPerSessionRef.current[k] = messages;
  }, [messages, activeSession]);

  const summaryStorageKey = activeSession ?? DRAFT_KEY;

  const handleSelectSession = async (id: string) => {
    setIngested(null);
    try {
      if (activeSession && activeSession !== id) {
        await persistSessionMessages(activeSession, userId, messages);
      }
      const loaded = await loadMessages(id, userId);
      messagesPerSessionRef.current[id] = loaded;
      setMessages(loaded);
      setActiveSession(id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not open chat.");
    }
  };

  const handleNewChat = async () => {
    setIngested(null);
    try {
      if (activeSession) {
        await persistSessionMessages(activeSession, userId, messages);
      }
      messagesPerSessionRef.current[activeSession ?? DRAFT_KEY] = messages;
      setActiveSession(null);
      setMessages(messagesPerSessionRef.current[DRAFT_KEY] ?? []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not save chat.");
    }
  };

  const handleSummarize = async () => {
    if (messages.length === 0) {
      setSummaryOpen(true);
      setSummaryText("Nothing to summarize yet — send a message first.");
      return;
    }
    setSummaryOpen(true);
    setSummaryLoading(true);
    setSummaryText("");

    const payload: ChatMessageDTO[] = [
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      {
        role: "user",
        content:
          "Provide a structured summary of the conversation above: key points, decisions, open questions. Be concise.",
      },
    ];

    try {
      const full = await streamChat({
        messages: payload,
        sessionId: activeSession ?? undefined,
        userId,
        summarize: true,
        onToken: (text) => {
          setSummaryText((s) => s + text);
        },
      });
      setSessionSummaries((prev) => ({ ...prev, [summaryStorageKey]: full }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Summary failed.";
      setSummaryText(`**Error:** ${msg}`);
    } finally {
      setSummaryLoading(false);
    }
  };

  const handleApplyIngest = (sessionId: string) => {
    const sess = sessions.find((s) => s.id === sessionId);
    const stored = sessionSummaries[sessionId];
    const text =
      stored ??
      `Prior session "${sess?.title ?? sessionId}" has no saved summary yet. Open that chat in the sidebar and click Summarize to generate one, then apply ingest again.`;
    setIngested({
      sessionId,
      title: sess?.title ?? "Session",
      text,
    });
    setIngestSelectionId(null);
  };

  const handleGenerateImageFromAssistant = async (assistantMessageId: string) => {
    const idx = messages.findIndex((m) => m.id === assistantMessageId);
    if (idx === -1) return;
    const assistant = messages[idx];
    if (assistant.role !== "assistant" || !assistant.content.trim()) {
      toast.error("Nothing to visualize yet.");
      return;
    }
    const priorUser = [...messages.slice(0, idx)].reverse().find((m) => m.role === "user");
    const promptParts = [
      priorUser ? `User asked: ${priorUser.content.slice(0, 800)}` : null,
      `Create a single clear image that illustrates this assistant reply:\n${assistant.content.slice(0, 2500)}`,
    ].filter(Boolean);
    const prompt = promptParts.join("\n\n");

    setMessages((prev) =>
      prev.map((m) => (m.id === assistantMessageId ? { ...m, imageLoading: true } : m)),
    );
    try {
      const { mime, base64 } = await generateImage(prompt);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantMessageId
            ? { ...m, image: { mime, base64 }, imageLoading: false, showImagePrompt: false }
            : m,
        ),
      );
      toast.success("Image generated");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Image generation failed.";
      toast.error(msg);
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMessageId ? { ...m, imageLoading: false } : m)),
      );
    }
  };

  const handleDismissImagePrompt = (messageId: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === messageId ? { ...m, showImagePrompt: false } : m)),
    );
  };

  const handleDocumentUpload = async (file: File) => {
    setDocumentUploading(true);
    try {
      const r = await uploadDocument(file, userId);
      toast.success(
        `Uploaded "${file.name}" — ${r.chunks} chunks indexed. Ask questions about it in this chat (RAG).`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Document upload failed.");
    } finally {
      setDocumentUploading(false);
    }
  };

  const handleSend = async (
    content: string,
    options?: { webSearch?: boolean; imageGen?: boolean }
  ) => {
    const userMsg: Message = {
      id: Date.now().toString(),
      role: "user",
      content,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    let sessionId = activeSession;
    if (!sessionId) {
      const title = content.slice(0, 40) + (content.length > 40 ? "..." : "");
      try {
        sessionId = await createSession(userId, title);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Could not start chat.");
        return;
      }
      setSessions((prev) => [{ id: sessionId!, title, date: "Just now" }, ...prev]);
      setActiveSession(sessionId);
      delete messagesPerSessionRef.current[DRAFT_KEY];
    }

    const nextMessages = [...messages, userMsg];
    const assistantId = (Date.now() + 1).toString();
    const ts = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

    if (options?.imageGen) {
      const assistantPlaceholder: Message = {
        id: assistantId,
        role: "assistant",
        content: "Generating image…",
        timestamp: ts,
        showImagePrompt: false,
        imageLoading: true,
      };
      setMessages([...nextMessages, assistantPlaceholder]);
      setIsLoading(true);
      try {
        const { mime, base64 } = await generateImage(content.trim());
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content: "Here is your image.",
                  image: { mime, base64 },
                  imageLoading: false,
                }
              : m,
          ),
        );
        toast.success("Image generated");
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Image generation failed.";
        toast.error(msg);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: `**Error:** ${msg}`, imageLoading: false } : m,
          ),
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    setMessages(nextMessages);
    setIsLoading(true);

    const assistantPlaceholder: Message = {
      id: assistantId,
      role: "assistant",
      content: "",
      timestamp: ts,
      showImagePrompt: true,
    };
    setMessages((prev) => [...prev, assistantPlaceholder]);

    const payload: ChatMessageDTO[] = nextMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const ingestedBlock = ingested
      ? `The user is providing additional context from a previous chat session titled "${ingested.title}". Treat the following as background; answer the user's latest message using it when relevant:\n\n---\n${ingested.text}\n---`
      : undefined;

    try {
      await streamChat({
        messages: payload,
        sessionId,
        userId,
        webSearch: options?.webSearch,
        ingestedSessionSummary: ingestedBlock,
        onToken: (text) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId ? { ...m, content: m.content + text, pendingSynthesis: false } : m
            )
          );
        },
        onEvent: (ev) => {
          if (ev.type === "subagent_start") {
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                const next = [
                  ...(m.subagents ?? []),
                  {
                    id: ev.id,
                    subagentType: ev.subagent_type,
                    description: ev.description,
                    content: "",
                    status: "running" as const,
                  },
                ];
                return { ...m, subagents: next };
              })
            );
            return;
          }
          if (ev.type === "subagent_end" && ev.id) {
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                const subagents = (m.subagents ?? []).map((s) =>
                  s.id === ev.id
                    ? { ...s, status: "complete" as const, result: ev.result, content: s.content }
                    : s
                );
                return { ...m, subagents, pendingSynthesis: true };
              })
            );
            return;
          }
          if (ev.type === "token" && ev.lane === "subagent" && ev.subagent_id && ev.text) {
            setMessages((prev) =>
              prev.map((m) => {
                if (m.id !== assistantId) return m;
                const subagents = (m.subagents ?? []).map((s) =>
                  s.id === ev.subagent_id ? { ...s, content: s.content + ev.text } : s
                );
                return { ...m, subagents };
              })
            );
          }
        },
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Request failed.";
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, content: `**Error:** ${msg}` } : m))
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteSession = async (id: string) => {
    try {
      await deleteSessionRemote(id, userId);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      delete messagesPerSessionRef.current[id];
      setSessionSummaries((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (ingested?.sessionId === id) setIngested(null);
      if (activeSession === id) {
        setActiveSession(null);
        setMessages(messagesPerSessionRef.current[DRAFT_KEY] ?? []);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not delete chat.");
    }
  };

  const showTyping =
    isLoading &&
    messages.length > 0 &&
    messages[messages.length - 1]?.role === "assistant" &&
    !messages[messages.length - 1]?.content;

  return (
    <div className="flex h-screen bg-background">
      <SessionSummarySheet
        open={summaryOpen}
        onOpenChange={setSummaryOpen}
        summaryText={summaryText}
        loading={summaryLoading}
      />

      <ChatSidebar
        sessions={sessions}
        activeSession={activeSession}
        onSelectSession={(id) => void handleSelectSession(id)}
        onNewChat={() => void handleNewChat()}
        onDeleteSession={(id) => void handleDeleteSession(id)}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        loading={sessionsLoading}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-border flex items-center justify-between px-4">
          <div className="flex items-center gap-3">
            {sidebarCollapsed && (
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setSidebarCollapsed(false)}>
                <Menu className="h-4 w-4" />
              </Button>
            )}
            <span className="label-caps text-muted-foreground">
              {activeSession ? sessions.find((s) => s.id === activeSession)?.title : "New Chat"}
            </span>
          </div>
          <UserMenu />
        </header>

        {ingested && (
          <div className="border-b border-border bg-secondary/40 px-4 py-3">
            <div className="max-w-3xl mx-auto flex gap-3 items-start">
              <div className="flex-1 min-w-0">
                <p className="label-caps text-muted-foreground mb-1">Ingested context ({ingested.title})</p>
                <p className="text-xs text-foreground/90 leading-relaxed line-clamp-4 whitespace-pre-wrap">{ingested.text}</p>
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" type="button" onClick={() => setIngested(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full px-4">
              <div className="max-w-md text-center space-y-6 animate-fade-in-up">
                <div className="h-16 w-16 mx-auto bg-accent/15 flex items-center justify-center">
                  <span className="text-accent text-2xl font-bold font-mono">AI</span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight">What can I help you with?</h1>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Ask me anything. Enable web search for real-time data, ingest summaries from other sessions, or open Summarize for this chat.
                </p>
                <div className="grid grid-cols-2 gap-3 pt-4">
                  {["Explain quantum entanglement", "Write a marketing email", "Debug my React code", "Summarize a research paper"].map(
                    (prompt, i) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => void handleSend(prompt)}
                        className="p-3 text-left text-xs border border-border hover:border-accent hover:bg-accent/5 transition-colors animate-fade-in-up opacity-0"
                        style={{ animationDelay: `${0.2 + i * 0.1}s`, animationFillMode: "forwards" }}
                      >
                        {prompt}
                      </button>
                    )
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {messages.map((msg, i) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  animationDelay={i * 0.05}
                  isStreaming={isLoading && msg.id === messages[messages.length - 1]?.id && msg.role === "assistant"}
                  onImageGenerate={
                    msg.role === "assistant" && msg.showImagePrompt ? handleGenerateImageFromAssistant : undefined
                  }
                  onDismissImagePrompt={handleDismissImagePrompt}
                />
              ))}
              {showTyping && (
                <div className="flex gap-4 px-4 py-6 max-w-3xl mx-auto animate-fade-in-up">
                  <div className="h-8 w-8 shrink-0 bg-accent/15 flex items-center justify-center">
                    <span className="text-accent text-xs font-mono">AI</span>
                  </div>
                  <div className="flex items-center gap-1 pt-2">
                    <span className="h-1.5 w-1.5 bg-accent animate-pulse" style={{ animationDelay: "0s" }} />
                    <span className="h-1.5 w-1.5 bg-accent animate-pulse" style={{ animationDelay: "0.2s" }} />
                    <span className="h-1.5 w-1.5 bg-accent animate-pulse" style={{ animationDelay: "0.4s" }} />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <ChatInput
          onSend={handleSend}
          onDocumentUpload={handleDocumentUpload}
          documentUploading={documentUploading}
          onSummarize={handleSummarize}
          onApplyIngest={handleApplyIngest}
          ingestSelectionId={ingestSelectionId}
          onIngestSelectionChange={setIngestSelectionId}
          disabled={isLoading}
          sessions={sessions}
          activeSession={activeSession}
        />
      </div>
    </div>
  );
};

export default Index;
