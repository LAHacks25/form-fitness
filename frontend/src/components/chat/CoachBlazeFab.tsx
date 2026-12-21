import { useState } from "react";
import { MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import ChatBot from "./ChatBot";

export function CoachBlazeFab() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Quiet floating dark pill trigger */}
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 h-11 rounded-full border border-border bg-card/95 backdrop-blur-sm text-foreground shadow-lg shadow-black/40 hover:bg-secondary px-4 gap-2 text-sm font-medium transition-colors"
        aria-label="Open Coach Blaze chat"
      >
        <MessageSquare
          className="size-4 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <span>Coach Blaze</span>
      </Button>

      {/* Full-height quiet drawer */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-full sm:max-w-md data-[side=right]:sm:max-w-md p-0 flex flex-col h-dvh gap-0 overflow-hidden bg-background border-l border-border rounded-none"
        >
          <ChatBot onClose={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

export default CoachBlazeFab;
