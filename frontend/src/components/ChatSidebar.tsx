import { useState } from "react";
import { MessageSquare, Plus, ChevronLeft, Settings, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ChatSession {
  id: string;
  title: string;
  date: string;
}

interface SidebarProps {
  sessions: ChatSession[];
  activeSession: string | null;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onDeleteSession: (id: string) => void;
  collapsed: boolean;
  onToggle: () => void;
  /** True while loading conversations from storage */
  loading?: boolean;
}

const ChatSidebar = ({
  sessions,
  activeSession,
  onSelectSession,
  onNewChat,
  onDeleteSession,
  collapsed,
  onToggle,
  loading = false,
}: SidebarProps) => {
  return (
    <div
      className={cn(
        "h-full border-r border-border bg-secondary/50 flex flex-col transition-all duration-300",
        collapsed ? "w-0 overflow-hidden" : "w-72"
      )}
    >
      {/* Header */}
      <div className="p-4 flex items-center justify-between border-b border-border">
        <span className="label-caps text-muted-foreground">Conversations</span>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onNewChat}>
            <Plus className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onToggle}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Sessions */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {loading && sessions.length === 0 && (
          <p className="px-3 py-2 text-xs text-muted-foreground">Loading conversations…</p>
        )}
        {!loading && sessions.length === 0 && (
          <p className="px-3 py-2 text-xs text-muted-foreground">No chats yet. Send a message to start.</p>
        )}
        {sessions.map((session) => (
          <div
            key={session.id}
            className={cn(
              "group flex items-center gap-2 px-3 py-2.5 cursor-pointer transition-colors",
              activeSession === session.id
                ? "bg-accent/10 border-l-2 border-accent"
                : "hover:bg-secondary border-l-2 border-transparent"
            )}
            onClick={() => onSelectSession(session.id)}
          >
            <MessageSquare className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="text-sm truncate">{session.title}</p>
              <p className="text-[10px] text-muted-foreground">{session.date}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
              onClick={(e) => {
                e.stopPropagation();
                onDeleteSession(session.id);
              }}
            >
              <Trash2 className="h-3 w-3 text-muted-foreground" />
            </Button>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-border">
        <Button variant="ghost" size="sm" className="w-full justify-start gap-2 text-muted-foreground">
          <Settings className="h-3.5 w-3.5" />
          <span className="text-xs">Settings</span>
        </Button>
      </div>
    </div>
  );
};

export default ChatSidebar;
