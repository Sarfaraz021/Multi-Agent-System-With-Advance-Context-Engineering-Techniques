import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type SubagentStreamSlice = {
  id: string;
  subagentType: string;
  description: string;
  content: string;
  status: "running" | "complete" | "error";
  result?: string;
};

function StatusIcon({ status }: { status: SubagentStreamSlice["status"] }) {
  switch (status) {
    case "running":
      return <span className="text-accent animate-pulse">◉</span>;
    case "complete":
      return <span className="text-green-600 dark:text-green-400">✓</span>;
    case "error":
      return <span className="text-destructive">✕</span>;
    default:
      return null;
  }
}

function StatusBadge({ status }: { status: SubagentStreamSlice["status"] }) {
  const styles: Record<string, string> = {
    running: "bg-accent/15 text-accent",
    complete: "bg-green-500/15 text-green-700 dark:text-green-400",
    error: "bg-destructive/15 text-destructive",
  };
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide", styles[status])}>
      {status}
    </span>
  );
}

type SubagentCardProps = { subagent: SubagentStreamSlice };

export default function SubagentCard({ subagent }: SubagentCardProps) {
  const [expanded, setExpanded] = useState(true);
  const title = subagent.subagentType || "Subagent";
  const display =
    subagent.status === "complete" && subagent.result
      ? subagent.result
      : subagent.content ||
        (subagent.status === "running" ? "" : subagent.result ?? "");

  return (
    <div className="rounded-lg border border-border bg-secondary/30 text-left">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-start justify-between gap-3 p-3 text-left hover:bg-secondary/50 transition-colors"
      >
        <div className="flex min-w-0 items-start gap-2">
          <span className="mt-0.5 shrink-0">
            <StatusIcon status={subagent.status} />
          </span>
          <div className="min-w-0">
            <h4 className="text-xs font-semibold capitalize truncate">{title}</h4>
            {subagent.description ? (
              <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">{subagent.description}</p>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StatusBadge status={subagent.status} />
          <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", expanded && "rotate-180")} />
        </div>
      </button>

      {expanded && (display || subagent.status === "running") ? (
        <div className="border-t border-border px-3 py-2">
          <div className="text-xs leading-relaxed whitespace-pre-wrap text-foreground/90 max-h-48 overflow-y-auto">
            {display}
            {subagent.status === "running" ? (
              <span className="inline-block h-3 w-0.5 ml-0.5 animate-pulse bg-accent align-middle" />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
