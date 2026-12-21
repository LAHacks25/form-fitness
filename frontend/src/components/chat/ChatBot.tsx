import { useState, useEffect, useRef, type FormEvent } from "react";
import {
  Sparkles,
  Settings,
  RotateCcw,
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
          text: "I couldn't reach the coaching engine just now. Tap retry and we'll get right back on track.",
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

  const providerLabel =
    activeProvider === "gemini" || hasSavedKey
      ? "Gemini"
      : activeProvider === "backend"
        ? "Cloud AI"
        : null;

  return (
    <div className="flex flex-col h-full min-h-0 bg-background text-foreground">
      {/* Quiet Pinned Drawer Header */}
      <header className="shrink-0 border-b border-border bg-card px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-9 shrink-0 rounded-full border border-border bg-secondary flex items-center justify-center text-foreground">
              <Sparkles
                className="size-4 text-[#B8E600]"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <SheetTitle className="text-sm font-semibold text-foreground truncate">
                  Coach Blaze
                </SheetTitle>
                {providerLabel && (
                  <span className="rounded-full border border-border bg-secondary px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {providerLabel}
                  </span>
                )}
              </div>
              <SheetDescription className="text-xs text-muted-foreground truncate mt-0.5">
                Form &amp; training assistant
              </SheetDescription>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleClearChat}
              disabled={chatHistory.length === 0 || isGenerating}
              aria-label="Clear chat"
              title="Clear chat"
              className="size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary disabled:opacity-40"
            >
              <RotateCcw className="size-4" />
            </Button>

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
                "size-8 rounded-lg transition-colors",
                showSettings
                  ? "bg-secondary text-foreground"
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary"
              )}
            >
              <Settings className="size-4" />
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onClose}
              aria-label="Close Coach Blaze"
              className="size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary"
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
            className="mt-3 rounded-xl border border-border bg-background p-3.5 space-y-2.5"
          >
            <div className="space-y-1">
              <Label
                htmlFor="gemini-api-key"
                className="text-xs font-medium text-foreground"
              >
                Optional Gemini API key
              </Label>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Works out of the box. Add your own Gemini key (stored locally in
                this browser) for live Gemini responses.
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
                className="h-8 rounded-lg border-input bg-card font-mono text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
              />
              <Button
                type="submit"
                size="sm"
                className="h-8 gap-1 px-3 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium"
              >
                <Check className="size-3.5" />
                Save
              </Button>
              {hasSavedKey && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleClearGeminiKey}
                  aria-label="Remove saved Gemini API key"
                  title="Remove saved key"
                  className="h-8 w-8 shrink-0 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive"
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
        className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4 bg-background"
        aria-live="polite"
      >
        {/* Welcome Greeting */}
        <ChatMessage
          chat={{
            id: "greeting",
            role: "model",
            text:
              workoutsContext.length > 0
                ? `Hi! I'm **Coach Blaze**, your form and training assistant. I can see **${workoutsContext.length} logged ${workoutsContext.length === 1 ? "session" : "sessions"}** in your log. Ready to refine your form or plan your next workout?`
                : "Hi! I'm **Coach Blaze**, your form and training assistant. Ask me for form cues on pushups, squats, shoulder presses, or leg raises, or let's build a quick routine.",
          }}
        />

        {/* Subtle Rounded Starter Chips */}
        {chatHistory.length === 0 && (
          <div className="pt-1 space-y-2 pl-9">
            <p className="text-xs font-medium text-muted-foreground">
              Suggested prompts
            </p>
            <div className="flex flex-wrap gap-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => handleSendMessage(prompt)}
                  className="rounded-full border border-border bg-card hover:bg-secondary px-3 py-1.5 text-xs font-medium text-foreground/90 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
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
              className="size-7 shrink-0 rounded-full border border-border bg-secondary text-muted-foreground flex items-center justify-center mt-0.5"
              aria-hidden="true"
            >
              <Sparkles className="size-3.5 text-[#B8E600]" />
            </div>
            <div className="rounded-xl bg-secondary/60 px-3.5 py-3 flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-muted-foreground/70 animate-bounce [animation-delay:-0.3s]" />
              <span className="size-1.5 rounded-full bg-muted-foreground/70 animate-bounce [animation-delay:-0.15s]" />
              <span className="size-1.5 rounded-full bg-muted-foreground/70 animate-bounce" />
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
