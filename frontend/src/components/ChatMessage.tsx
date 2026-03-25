import { User, Bot, Image, Copy, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { cn } from "@/lib/utils";
import SubagentCard, { type SubagentStreamSlice } from "@/components/SubagentCard";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export type { SubagentStreamSlice };

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  showImagePrompt?: boolean;
  /** Generated image (Gemini via /api/images/generate) */
  image?: { mime: string; base64: string };
  /** True while /api/images/generate is in flight */
  imageLoading?: boolean;
  /** Specialist streams spawned via the deep agent `task` tool */
  subagents?: SubagentStreamSlice[];
  /** True after a subagent finished until the coordinator streams main text again */
  pendingSynthesis?: boolean;
}

interface ChatMessageProps {
  message: Message;
  /** Generate an image from this assistant message (and recent context) */
  onImageGenerate?: (messageId: string) => void;
  onDismissImagePrompt?: (messageId: string) => void;
  animationDelay?: number;
  /** Assistant message is still receiving tokens */
  isStreaming?: boolean;
}

function SubagentProgress({ subagents }: { subagents: SubagentStreamSlice[] }) {
  const completed = subagents.filter((s) => s.status === "complete" || s.status === "error").length;
  const total = subagents.length;
  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[10px] text-muted-foreground uppercase tracking-wide">
        <span>Specialists</span>
        <span>
          {completed}/{total} done
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-border">
        <div className="h-full rounded-full bg-accent transition-all duration-300" style={{ width: `${percentage}%` }} />
      </div>
    </div>
  );
}

const ChatMessage = ({
  message,
  onImageGenerate,
  onDismissImagePrompt,
  animationDelay = 0,
  isStreaming = false,
}: ChatMessageProps) => {
  const [copied, setCopied] = useState(false);
  const isUser = message.role === "user";
  const subagents = message.subagents ?? [];
  const showSubagentSection = !isUser && subagents.length > 0;
  const allSubagentsSettled = subagents.length > 0 && subagents.every((s) => s.status === "complete" || s.status === "error");
  const showSynthesis =
    !isUser && Boolean(message.pendingSynthesis) && isStreaming && allSubagentsSettled;

  const handleCopy = () => {
    navigator.clipboard.writeText(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="animate-fade-in-up opacity-0"
      style={{ animationDelay: `${animationDelay}s`, animationFillMode: "forwards" }}
    >
      <div className={cn("flex gap-4 px-4 py-6 max-w-3xl mx-auto", isUser && "flex-row-reverse")}>
        {/* Avatar */}
        <div
          className={cn(
            "h-8 w-8 shrink-0 flex items-center justify-center",
            isUser ? "bg-primary text-primary-foreground" : "bg-accent/15 text-accent"
          )}
        >
          {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
        </div>

        {/* Content */}
        <div className={cn("flex-1 space-y-3", isUser && "text-right")}>
          <div className="flex items-center gap-2">
            <span className="label-caps text-muted-foreground">
              {isUser ? "You" : "Assistant"}
            </span>
            <span className="text-[10px] text-muted-foreground">{message.timestamp}</span>
          </div>

          <div className={cn("text-sm leading-relaxed", isUser ? "inline-block text-left whitespace-pre-wrap" : "prose prose-sm prose-invert max-w-none")}>
            {isUser ? (
              message.content
            ) : (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  code({ className, children, ...props }) {
                    const isBlock = className?.includes("language-");
                    return isBlock ? (
                      <pre className="overflow-x-auto rounded bg-secondary/60 px-3 py-2 text-xs font-mono">
                        <code className={className} {...props}>{children}</code>
                      </pre>
                    ) : (
                      <code className="rounded bg-secondary/60 px-1 py-0.5 text-xs font-mono" {...props}>{children}</code>
                    );
                  },
                  a({ href, children }) {
                    return (
                      <a href={href} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">
                        {children}
                      </a>
                    );
                  },
                }}
              >
                {message.content}
              </ReactMarkdown>
            )}
          </div>

          {!isUser && message.image && (
            <div className="mt-3">
              <img
                src={`data:${message.image.mime};base64,${message.image.base64}`}
                alt="Generated"
                className="max-w-full sm:max-w-md rounded-md border border-border"
              />
            </div>
          )}

          {showSubagentSection && (
            <div className="mt-4 space-y-3 border-l-2 border-accent/40 pl-4">
              <SubagentProgress subagents={subagents} />
              {subagents.map((s) => (
                <SubagentCard key={s.id} subagent={s} />
              ))}
            </div>
          )}

          {showSynthesis && (
            <div className="mt-3 flex items-center gap-2 rounded-md border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
              <span className="animate-spin">⟳</span>
              Synthesizing results from specialists…
            </div>
          )}

          {/* Actions */}
          {!isUser && (
            <div className="flex items-center gap-2 pt-1">
              <Button variant="ghost" size="xs" onClick={handleCopy} className="gap-1 text-muted-foreground">
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span className="text-[10px]">{copied ? "Copied" : "Copy"}</span>
              </Button>
            </div>
          )}

          {/* Image generation prompt */}
          {message.showImagePrompt && !message.image && (
            <div className="mt-4 p-4 border border-border bg-secondary/50 animate-fade-in-up">
              <p className="text-xs text-muted-foreground mb-3">
                {message.imageLoading
                  ? "Generating image…"
                  : "Generate an image from this reply, or use the Image toggle in the input bar for a custom prompt."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="accent"
                  size="xs"
                  onClick={() => onImageGenerate?.(message.id)}
                  className="gap-1"
                  disabled={Boolean(message.imageLoading) || isStreaming || !onImageGenerate}
                >
                  <Image className="h-3 w-3" />
                  {message.imageLoading ? "Working…" : "Generate Image"}
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  type="button"
                  disabled={Boolean(message.imageLoading)}
                  onClick={() => onDismissImagePrompt?.(message.id)}
                >
                  Skip
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatMessage;
