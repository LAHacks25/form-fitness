import { Fragment } from "react";
import { Zap, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ChatMessageItem {
  id: string;
  role: "user" | "model";
  text: string;
  provider?: "backend" | "gemini" | "local";
  isError?: boolean;
}

interface ChatMessageProps {
  chat: ChatMessageItem;
  onRetry?: () => void;
}

/**
 * Safely renders inline **bold** segments using React elements (zero innerHTML / XSS-safe).
 */
function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#F4F4F0]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

/**
 * Formats plain/light-markdown bot replies cleanly into paragraphs and bullet rows
 * without raw markdown clutter.
 */
function renderFormattedMessage(text: string): React.ReactNode {
  const lines = text.split("\n");

  return (
    <div className="space-y-1.5 whitespace-pre-wrap break-words">
      {lines.map((rawLine, index) => {
        const trimmed = rawLine.trim();

        if (!trimmed) {
          return <div key={index} className="h-1" aria-hidden="true" />;
        }

        const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-0.5">
              <span
                className="mt-2 size-1.5 shrink-0 bg-[#D4FF00]"
                aria-hidden="true"
              />
              <span className="flex-1">{renderInlineBold(bulletMatch[1])}</span>
            </div>
          );
        }

        const numberedMatch = trimmed.match(/^(\d+\.)\s+(.*)$/);
        if (numberedMatch) {
          return (
            <div key={index} className="flex items-start gap-2 pl-0.5">
              <span className="font-mono text-xs font-bold text-[#D4FF00] shrink-0 pt-0.5">
                {numberedMatch[1]}
              </span>
              <span className="flex-1">
                {renderInlineBold(numberedMatch[2])}
              </span>
            </div>
          );
        }

        return <p key={index}>{renderInlineBold(rawLine)}</p>;
      })}
    </div>
  );
}

const ChatMessage: React.FC<ChatMessageProps> = ({ chat, onRetry }) => {
  const isBot = chat.role === "model";

  return (
    <div
      className={cn(
        "flex items-start gap-2.5",
        isBot ? "justify-start" : "justify-end"
      )}
    >
      {isBot && (
        <div
          className={cn(
            "size-7 shrink-0 rounded-sm border flex items-center justify-center mt-0.5",
            chat.isError
              ? "border-[#FF453A]/50 bg-[#FF453A]/10 text-[#FF453A]"
              : "border-[#242428] bg-[#141417] text-[#D4FF00]"
          )}
          aria-hidden="true"
        >
          <Zap className="size-3.5" />
        </div>
      )}

      <div
        className={cn(
          "rounded-sm px-3.5 py-2.5 max-w-[85%] text-sm leading-relaxed",
          isBot
            ? chat.isError
              ? "bg-[#FF453A]/10 border border-[#FF453A]/40 border-l-2 border-l-[#FF453A] text-[#F4F4F0]"
              : "bg-[#141417] border border-[#242428] border-l-2 border-l-[#D4FF00] text-[#F4F4F0]"
            : "bg-[#222226] border border-[#34343B] text-[#F4F4F0] whitespace-pre-wrap break-words"
        )}
      >
        {isBot ? renderFormattedMessage(chat.text) : chat.text}

        {isBot && chat.isError && onRetry && (
          <div className="mt-2.5 pt-2 border-t border-[#FF453A]/25">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRetry}
              className="h-7 gap-1.5 rounded-sm border-[#FF453A]/40 bg-[#0A0A0B] text-[#F4F4F0] hover:border-[#D4FF00] hover:text-[#D4FF00] font-mono text-[11px] uppercase tracking-wider"
            >
              <RotateCcw className="size-3" />
              Try again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatMessage;
