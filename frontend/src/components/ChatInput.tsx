import { useState, useRef } from "react";
import { Send, Globe, FileText, Image, Upload, X, ChevronDown, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Session {
  id: string;
  title: string;
  date: string;
}

interface ChatInputProps {
  onSend: (
    message: string,
    options?: {
      webSearch?: boolean;
      imageGen?: boolean;
    }
  ) => void | Promise<void>;
  /** Upload a file for RAG (PDF, TXT, CSV, DOCX). */
  onDocumentUpload?: (file: File) => void | Promise<void>;
  /** True while a document is being uploaded / indexed */
  documentUploading?: boolean;
  /** Opens the summary sheet and streams a summary (does not send a chat message). */
  onSummarize: () => void;
  /** Apply selected prior session as additional context for the model. */
  onApplyIngest: (sessionId: string) => void;
  /** Currently highlighted session in the ingest dropdown (not yet applied). */
  ingestSelectionId: string | null;
  onIngestSelectionChange: (id: string | null) => void;
  disabled?: boolean;
  sessions?: Session[];
  activeSession?: string | null;
}

const ChatInput = ({
  onSend,
  onDocumentUpload,
  documentUploading = false,
  onSummarize,
  onApplyIngest,
  ingestSelectionId,
  onIngestSelectionChange,
  disabled,
  sessions = [],
  activeSession,
}: ChatInputProps) => {
  const [message, setMessage] = useState("");
  const [webSearch, setWebSearch] = useState(false);
  const [imageGenMode, setImageGenMode] = useState(false);
  const [showIngestDropdown, setShowIngestDropdown] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const availableSessions = sessions.filter((s) => s.id !== activeSession);
  const selectedSession = sessions.find((s) => s.id === ingestSelectionId);

  const handleSubmit = async () => {
    if (!message.trim() || disabled) return;
    const text = message;
    setMessage("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    await onSend(text, {
      webSearch,
      imageGen: imageGenMode,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  };

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  };

  const handleSelectSession = (id: string) => {
    onIngestSelectionChange(id);
    setShowIngestDropdown(false);
  };

  const clearIngest = () => {
    onIngestSelectionChange(null);
    setShowIngestDropdown(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !onDocumentUpload) return;
    await onDocumentUpload(file);
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 pb-6">
      {(webSearch || imageGenMode || ingestSelectionId || documentUploading) && (
        <div className="flex flex-wrap gap-2 mb-2 animate-fade-in-up">
          {webSearch && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-accent/15 text-accent text-[11px] font-semibold uppercase tracking-[0.12em]">
              <Globe className="h-3 w-3" /> Web Search
              <button type="button" onClick={() => setWebSearch(false)}>
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {ingestSelectionId && selectedSession && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-accent/15 text-accent text-[11px] font-semibold uppercase tracking-[0.12em]">
              <Layers className="h-3 w-3" /> Ingest target: {selectedSession.title.slice(0, 25)}
              <button type="button" onClick={clearIngest}>
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {imageGenMode && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-accent/15 text-accent text-[11px] font-semibold uppercase tracking-[0.12em]">
              <Image className="h-3 w-3" /> Image Gen
              <button type="button" onClick={() => setImageGenMode(false)}>
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {documentUploading && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-secondary text-muted-foreground text-[11px] font-semibold uppercase tracking-[0.12em]">
              <Upload className="h-3 w-3 animate-pulse" /> Indexing document…
            </span>
          )}
        </div>
      )}

      <div className="border border-border bg-background focus-within:border-accent transition-colors">
        <textarea
          ref={textareaRef}
          value={message}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          placeholder="Send a message..."
          rows={1}
          disabled={disabled}
          className="w-full resize-none bg-transparent px-4 pt-4 pb-2 text-sm focus:outline-none placeholder:text-muted-foreground"
        />

        <div className="flex items-center justify-between px-3 pb-3">
          <div className="flex items-center gap-1 flex-wrap">
            <Button
              variant={webSearch ? "accent" : "ghost"}
              size="xs"
              type="button"
              onClick={() => setWebSearch(!webSearch)}
              className="gap-1"
            >
              <Globe className="h-3.5 w-3.5" />
              <span className="hidden sm:inline text-[11px]">Search</span>
            </Button>

            <Button variant="ghost" size="xs" type="button" onClick={onSummarize} className="gap-1" disabled={disabled}>
              <FileText className="h-3.5 w-3.5" />
              <span className="hidden sm:inline text-[11px]">Summarize</span>
            </Button>

            <div className="relative">
              <Button
                variant={ingestSelectionId ? "accent" : "ghost"}
                size="xs"
                type="button"
                onClick={() => setShowIngestDropdown(!showIngestDropdown)}
                className="gap-1"
              >
                <Layers className="h-3.5 w-3.5" />
                <span className="hidden sm:inline text-[11px]">Ingest Session</span>
                <ChevronDown className="h-3 w-3" />
              </Button>

              {showIngestDropdown && (
                <div className="absolute bottom-full left-0 mb-1 w-72 border border-border bg-background shadow-lg z-50 animate-fade-in-up">
                  <div className="px-3 py-2 border-b border-border">
                    <span className="label-caps text-muted-foreground">Select a session</span>
                  </div>
                  {availableSessions.length === 0 ? (
                    <div className="px-3 py-4 text-xs text-muted-foreground text-center">No other sessions available</div>
                  ) : (
                    <div className="max-h-48 overflow-y-auto">
                      {availableSessions.map((session) => (
                        <button
                          key={session.id}
                          type="button"
                          onClick={() => handleSelectSession(session.id)}
                          className={cn(
                            "w-full text-left px-3 py-2.5 text-xs hover:bg-accent/10 transition-colors flex items-center justify-between",
                            ingestSelectionId === session.id && "bg-accent/15 text-accent"
                          )}
                        >
                          <span className="truncate flex-1">{session.title}</span>
                          <span className="text-[10px] text-muted-foreground ml-2 shrink-0">{session.date}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="p-2 border-t border-border flex gap-2">
                    <Button
                      type="button"
                      variant="accent"
                      size="xs"
                      className="flex-1"
                      disabled={!ingestSelectionId}
                      onClick={() => {
                        if (ingestSelectionId) onApplyIngest(ingestSelectionId);
                        setShowIngestDropdown(false);
                      }}
                    >
                      Apply context
                    </Button>
                    <Button type="button" variant="ghost" size="xs" onClick={() => setShowIngestDropdown(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <Button
              variant={imageGenMode ? "accent" : "ghost"}
              size="xs"
              type="button"
              onClick={() => setImageGenMode(!imageGenMode)}
              className="gap-1"
            >
              <Image className="h-3.5 w-3.5" />
              <span className="hidden sm:inline text-[11px]">Image</span>
            </Button>
            <Button
              variant="ghost"
              size="xs"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="gap-1"
              disabled={disabled || documentUploading || !onDocumentUpload}
              title={onDocumentUpload ? "Upload PDF, TXT, CSV, or DOCX for document search" : undefined}
            >
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline text-[11px]">{documentUploading ? "…" : "Upload"}</span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              accept=".pdf,.docx,.txt,.csv,application/pdf,text/plain,text/csv,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => void handleFileChange(e)}
            />
          </div>

          <Button
            variant="accent"
            size="icon"
            type="button"
            className="h-8 w-8"
            onClick={handleSubmit}
            disabled={!message.trim() || disabled}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <p className="text-center text-[10px] text-muted-foreground mt-2">AI can make mistakes. Verify important information.</p>
    </div>
  );
};

export default ChatInput;
