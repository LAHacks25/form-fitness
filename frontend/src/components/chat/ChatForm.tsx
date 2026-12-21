import { useState, useRef, type FormEvent, type KeyboardEvent } from "react";
import { Loader2, SendHorizonal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

interface ChatFormProps {
  onSend: (message: string) => void;
  isGenerating: boolean;
}

const ChatForm: React.FC<ChatFormProps> = ({ onSend, isGenerating }) => {
  const [message, setMessage] = useState("");
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 112)}px`;
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed || isGenerating) return;

    onSend(trimmed);
    setMessage("");

    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();

      // IME-safe check: block premature submission during CJK/IME composition
      // (including Safari's out-of-order keyCode === 229 fallback).
      if (e.nativeEvent.isComposing || e.keyCode === 229) {
        return;
      }

      if (message.trim() && !isGenerating) {
        formRef.current?.requestSubmit();
      }
    }
  };

  const canSubmit = message.trim().length > 0 && !isGenerating;

  return (
    <div className="shrink-0 border-t border-border bg-card p-3">
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="flex items-end gap-2"
      >
        <Label htmlFor="coach-blaze-input" className="sr-only">
          Message Coach Blaze
        </Label>
        <textarea
          ref={textareaRef}
          id="coach-blaze-input"
          name="message"
          rows={1}
          value={message}
          disabled={isGenerating}
          enterKeyHint="send"
          placeholder={
            isGenerating
              ? "Coach Blaze is responding..."
              : "Ask about form, reps, or routines..."
          }
          onChange={(e) => {
            setMessage(e.target.value);
            adjustHeight();
          }}
          onKeyDown={handleKeyDown}
          className="flex-1 min-h-10 max-h-28 resize-none rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!canSubmit}
          className="size-10 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-secondary disabled:text-muted-foreground shrink-0"
          aria-label="Send message"
        >
          {isGenerating ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <SendHorizonal className="size-4" />
          )}
        </Button>
      </form>
      <p className="mt-1.5 text-[11px] text-muted-foreground px-1">
        Enter to send · Shift+Enter for new line
      </p>
    </div>
  );
};

export default ChatForm;
