import { useState } from "react";
import { Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import ChatBot from "./ChatBot";

export function CoachBlazeFab() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Floating action button — fixed bottom-right, gradient primary emblem, >=44px touch target */}
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 rounded-full size-14 bg-gradient-to-br from-primary via-violet-500 to-orange-500 hover:brightness-110 text-white shadow-lg shadow-primary/30 ring-2 ring-primary/30 transition-all hover:scale-105 active:scale-95"
        aria-label="Open Coach Blaze chat"
      >
        <Flame className="size-6" />
      </Button>

      {/* Full-height flex Sheet panel — no broken outer ScrollArea */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-full sm:max-w-md data-[side=right]:sm:max-w-md p-0 flex flex-col h-dvh gap-0 overflow-hidden"
        >
          <ChatBot onClose={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

export default CoachBlazeFab;
