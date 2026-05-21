import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MessageCircle } from "lucide-react";
import ChatBot from "./ChatBot";

export function CoachBlazeFab() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Floating action button — fixed bottom-right, violet primary, rounded-full, 44px min touch target (D-05, UI-SPEC) */}
      <Button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 rounded-full size-14 bg-primary hover:bg-primary/90 shadow-lg"
        aria-label="Open Coach Blaze chat"
      >
        <MessageCircle className="size-6" />
      </Button>

      {/* Sheet chat panel (D-05) */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          className="w-[380px] sm:w-[420px] flex flex-col p-0"
        >
          <SheetHeader className="px-4 py-3 border-b border-border shrink-0">
            <SheetTitle className="flex items-center gap-2 text-foreground">
              <div className="rounded-full bg-primary size-8 flex items-center justify-center shrink-0">
                <span className="text-primary-foreground text-xs font-bold">
                  CB
                </span>
              </div>
              Coach Blaze
            </SheetTitle>
          </SheetHeader>

          {/* ScrollArea wraps the entire chat body (D-05 spec) */}
          <ScrollArea className="flex-1 min-h-0">
            <ChatBot onClose={() => setOpen(false)} />
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </>
  );
}

export default CoachBlazeFab;
