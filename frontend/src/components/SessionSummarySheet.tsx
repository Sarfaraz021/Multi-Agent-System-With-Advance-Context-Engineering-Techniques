import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type SessionSummarySheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  summaryText: string;
  loading?: boolean;
};

export default function SessionSummarySheet({
  open,
  onOpenChange,
  title = "Session summary",
  summaryText,
  loading,
}: SessionSummarySheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-full sm:max-w-md flex flex-col gap-0">
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>
            Run Summarize again after new messages to replace this text. Close when you are done reading.
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 overflow-y-auto mt-4 min-h-[160px] text-sm border border-border p-3 bg-secondary/30">
          {loading && !summaryText ? (
            <div className="flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin shrink-0" />
              <span>Generating summary…</span>
            </div>
          ) : null}
          {summaryText && (
            <div className="prose prose-sm prose-invert max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{summaryText}</ReactMarkdown>
            </div>
          )}
        </div>
        <Button type="button" variant="outline" className="mt-4" onClick={() => onOpenChange(false)}>
          Close
        </Button>
      </SheetContent>
    </Sheet>
  );
}
