import { useState } from "react";
import { Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import ChatBot from "./ChatBot";

export function CoachBlazeFab() {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Hardware console trigger — machined carbon + Volt tab, >=44px touch target */}
      <Button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 h-11 min-w-11 px-3.5 sm:px-4 rounded-sm border border-[#D4FF00]/60 bg-[#0A0A0B] text-[#D4FF00] hover:bg-[#D4FF00] hover:text-[#0A0A0B] shadow-lg shadow-black/70 transition-colors gap-2 font-mono text-xs font-bold uppercase tracking-wider active:translate-y-px"
        aria-label="Open Coach Blaze chat"
      >
        <Terminal className="size-4 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">COACH BLAZE</span>
      </Button>

      {/* Full-height flex Sheet panel — matte carbon performance desk */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="right"
          showCloseButton={false}
          className="w-full sm:max-w-md data-[side=right]:sm:max-w-md p-0 flex flex-col h-dvh gap-0 overflow-hidden bg-[#0A0A0B] border-l border-[#242428] rounded-none"
        >
          <ChatBot onClose={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

export default CoachBlazeFab;
