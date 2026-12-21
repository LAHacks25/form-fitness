import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  Zap,
  KeyRound,
  RotateCcw,
  Terminal,
  X,
  Check,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { api, type Workout } from "@/lib/api";
import { cn } from "@/lib/utils";
import ChatForm from "./ChatForm";
import ChatMessage, { type ChatMessageItem } from "./ChatMessage";

interface ChatBotProps {
  onClose: () => void;
}

const STARTER_PROMPTS = [
  "Fix my pushup form",
  "Build a 15-min routine",
  "Shoulder press depth tips",
  "Analyze my workout log",
];

function createMessageId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const ChatBot = ({ onClose }: ChatBotProps) => {
  const [chatHistory, setChatHistory] = useState<ChatMessageItem[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [workoutsContext, setWorkoutsContext] = useState<Workout[]>([]);
  const [activeProvider, setActiveProvider] = useState<
    "backend" | "gemini" | "local" | null
  >(null);
  const [lastUserPrompt, setLastUserPrompt] = useState<string | null>(null);

  // Optional Gemini API key settings panel
  const [showSettings, setShowSettings] = useState(false);
  const [geminiKeyInput, setGeminiKeyInput] = useState(() =>
    api.chat.getGeminiKey()
  );
  const [hasSavedKey, setHasSavedKey] = useState(() =>
    Boolean(api.chat.getGeminiKey())
  );

  const bottomRef = useRef<HTMLDivElement>(null);

  // Load recent workouts once so Coach Blaze can personalize advice
  useEffect(() => {
    let active = true;
    api.workouts
      .list()
      .then((list) => {
        if (active) setWorkoutsContext(list);
      })
      .catch(() => {
        // Chat still works smoothly without workout history
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-scroll smoothly whenever messages or typing indicator change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, isGenerating]);

  const requestCoachReply = async (
    historyForApi: Array<{ role: "user" | "model"; text: string }>,
    userMessage: string
  ) => {
    setIsGenerating(true);
    setLastUserPrompt(userMessage);

    try {
      const rawResponse: unknown = await api.chat.sendMessage(
        historyForApi,
        userMessage,
        {
          workouts: workoutsContext,
        }
      );

      let replyText = "";
      let detectedProvider: "backend" | "gemini" | "local" = hasSavedKey
        ? "gemini"
        : "local";

      if (typeof rawResponse === "string") {
        replyText = rawResponse;
      } else if (rawResponse && typeof rawResponse === "object") {
        const obj = rawResponse as {
          text?: string;
          provider?: "backend" | "gemini" | "local";
        };
        replyText = obj.text ?? "";
        if (obj.provider) {
          detectedProvider = obj.provider;
        }
      }

      setActiveProvider(detectedProvider);
      setChatHistory((prev) => [
        ...prev,
        {
          id: createMessageId(),
          role: "model",
          text:
            replyText.trim() ||
            "Let's keep moving! Ask me about any exercise form cue or workout split.",
          provider: detectedProvider,
        },
      ]);
      setLastUserPrompt(null);
    } catch {
      setChatHistory((prev) => [
        ...prev,
        {
          id: createMessageId(),
          role: "model",
          text: "I couldn't reach the coaching engine just now. Tap retry and we'll get right back on track!",
          isError: true,
        },
      ]);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSendMessage = async (userMessage: string) => {
    const cleanHistory = chatHistory
      .filter((m) => !m.isError)
      .map(({ role, text }) => ({ role, text }));

    const nextUserItem: ChatMessageItem = {
      id: createMessageId(),
      role: "user",
      text: userMessage,
    };

    setChatHistory((prev) => [...prev.filter((m) => !m.isError), nextUserItem]);
    await requestCoachReply(cleanHistory, userMessage);
  };

  const handleRetryLast = async () => {
    if (!lastUserPrompt || isGenerating) return;
    const withoutError = chatHistory.filter((m) => !m.isError);
    setChatHistory(withoutError);

    // Exclude the trailing user message since sendMessage takes prior history + userMessage
    const priorHistory = withoutError
      .slice(0, -1)
      .map(({ role, text }) => ({ role, text }));
    await requestCoachReply(priorHistory, lastUserPrompt);
  };

  const handleClearChat = () => {
    setChatHistory([]);
    setLastUserPrompt(null);
    setActiveProvider(null);
  };

  const handleSaveGeminiKey = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = geminiKeyInput.trim();
    api.chat.setGeminiKey(trimmed);
    setHasSavedKey(Boolean(trimmed));
    setShowSettings(false);
    toast.success(
      trimmed
        ? "Gemini API key saved locally for live AI coaching."
        : "Gemini API key cleared. Using built-in Coach Blaze engine."
    );
  };

  const handleClearGeminiKey = () => {
    setGeminiKeyInput("");
    api.chat.setGeminiKey("");
    setHasSavedKey(false);
    toast.success("Cleared custom Gemini API key.");
  };

  const providerBadgeLabel =
    activeProvider === "gemini" || hasSavedKey
      ? "GEMINI AI"
      : activeProvider === "backend"
        ? "CLOUD AI"
        : "SMART COACH";

  return (
    <div className="flex flex-col h-full min-h-0 bg-[#0A0A0B] text-[#F4F4F0]">
      {/* Pinned Hairline Top Header */}
      <header className="shrink-0 border-b border-[#242428] bg-[#121214] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-9 shrink-0 rounded-sm border border-[#D4FF00]/50 bg-[#0A0A0B] flex items-center justify-center text-[#D4FF00]">
              <Zap className="size-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="size-2 shrink-0 bg-[#D4FF00]"
                  aria-hidden="true"
                />
                <SheetTitle className="font-heading text-base font-extrabold uppercase tracking-wide text-[#F4F4F0] truncate">
                  COACH BLAZE // PERFORMANCE DESK
                </SheetTitle>
              </div>
              <SheetDescription className="flex items-center gap-2 mt-0.5 font-mono text-[10px] uppercase tracking-widest text-[#8A8A93] truncate">
                <span className="rounded-sm border border-[#242428] bg-[#0A0A0B] px-1.5 py-0 text-[#D4FF00]">
                  {providerBadgeLabel}
                </span>
                <span className="truncate">FORM &amp; TRAINING CONSOLE</span>
              </SheetDescription>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowSettings((s) => !s)}
              aria-expanded={showSettings}
              aria-controls="coach-blaze-api-settings"
              aria-label="Gemini API key settings"
              title="Gemini API key settings"
              className={cn(
                "size-8 rounded-sm border transition-colors",
                showSettings
                  ? "border-[#D4FF00]/50 bg-[#D4FF00]/15 text-[#D4FF00]"
                  : "border-transparent text-[#8A8A93] hover:text-[#F4F4F0] hover:bg-[#1E1E24]"
              )}
            >
              <KeyRound className="size-4" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleClearChat}
              disabled={chatHistory.length === 0 || isGenerating}
              aria-label="Clear chat"
              title="Clear chat"
              className="size-8 rounded-sm text-[#8A8A93] hover:text-[#F4F4F0] hover:bg-[#1E1E24] disabled:opacity-40"
            >
              <RotateCcw className="size-4" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Close Coach Blaze"
              className="size-8 rounded-sm text-[#8A8A93] hover:text-[#F4F4F0] hover:bg-[#1E1E24]"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>

        {/* Collapsible Optional Gemini API Key Settings */}
        {showSettings && (
          <form
            id="coach-blaze-api-settings"
            onSubmit={handleSaveGeminiKey}
            className="mt-3 rounded-sm border border-[#242428] bg-[#0A0A0B] p-3 space-y-2.5"
          >
            <div className="space-y-1">
              <Label
                htmlFor="gemini-api-key"
                className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F4F4F0]"
              >
                OPTIONAL GEMINI API KEY
              </Label>
              <p className="font-mono text-[11px] text-[#8A8A93] leading-snug">
                Works out of the box. Paste your own Gemini key (stored locally
                in this browser) for live Gemini responses.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                id="gemini-api-key"
                name="geminiApiKey"
                type="password"
                value={geminiKeyInput}
                onChange={(e) => setGeminiKeyInput(e.target.value)}
                placeholder="AIza..."
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-8 rounded-sm border-[#242428] bg-[#121214] font-mono text-xs text-[#F4F4F0] placeholder:text-[#8A8A93] focus-visible:border-[#D4FF00] focus-visible:ring-[#D4FF00]/40"
              />
              <Button
                type="submit"
                size="sm"
                className="h-8 gap-1 px-2.5 rounded-sm bg-[#D4FF00] text-[#0A0A0B] hover:bg-[#D4FF00]/90 font-mono text-[11px] font-bold uppercase tracking-wider"
              >
                <Check className="size-3.5" />
                Save
              </Button>
              {hasSavedKey && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={handleClearGeminiKey}
                  aria-label="Remove saved Gemini API key"
                  title="Remove saved key"
                  className="h-8 w-8 shrink-0 rounded-sm border-[#FF453A]/40 bg-[#FF453A]/10 text-[#FF453A] hover:bg-[#FF453A] hover:text-[#0A0A0B]"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              )}
            </div>
          </form>
        )}
      </header>

      {/* Scrollable Message List */}
      <div
        className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3 bg-[#0A0A0B]"
        aria-live="polite"
      >
        {/* Welcome Greeting */}
        <ChatMessage
          chat={{
            id: "greeting",
            role: "model",
            text:
              workoutsContext.length > 0
                ? `**Let's GO!** I'm Coach Blaze — your AI Form & Training Coach. I can see **${workoutsContext.length} logged ${workoutsContext.length === 1 ? "session" : "sessions"}** in your log. Ready to dial in your form or plan your next workout?`
                : "**Let's GO!** I'm Coach Blaze — your AI Form & Training Coach. Ask me for form cues on pushups, squats, shoulder presses, or leg raises, or let's build a quick routine!",
          }}
        />

        {/* Square-Bevel Quick-Prompt Starter Chips */}
        {chatHistory.length === 0 && (
          <div className="pt-2 space-y-2 pl-9">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-widest text-[#8A8A93]">
              <Terminal
                className="size-3 text-[#D4FF00]"
                aria-hidden="true"
              />
              <span>QUICK COMMANDS</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => handleSendMessage(prompt)}
                  className="rounded-sm border border-[#242428] bg-[#121214] hover:border-[#D4FF00] hover:bg-[#18181C] hover:text-[#D4FF00] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#F4F4F0] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4FF00] disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Message History */}
        {chatHistory.map((chat) => (
          <ChatMessage
            key={chat.id}
            chat={chat}
            onRetry={chat.isError ? handleRetryLast : undefined}
          />
        ))}

        {/* Typing Indicator */}
        {isGenerating && (
          <div
            className="flex items-start gap-2.5 justify-start"
            role="status"
            aria-label="Coach Blaze is typing"
          >
            <div
              className="size-7 shrink-0 rounded-sm border border-[#242428] bg-[#141417] text-[#D4FF00] flex items-center justify-center mt-0.5"
              aria-hidden="true"
            >
              <Zap className="size-3.5" />
            </div>
            <div className="rounded-sm bg-[#141417] border border-[#242428] border-l-2 border-l-[#D4FF00] px-3.5 py-2.5 flex items-center gap-1.5">
              <span className="size-1.5 bg-[#D4FF00] animate-bounce [animation-delay:-0.3s]" />
              <span className="size-1.5 bg-[#D4FF00] animate-bounce [animation-delay:-0.15s]" />
              <span className="size-1.5 bg-[#D4FF00] animate-bounce" />
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Pinned Bottom Composer */}
      <ChatForm onSend={handleSendMessage} isGenerating={isGenerating} />
    </div>
  );
};

export default ChatBot;
