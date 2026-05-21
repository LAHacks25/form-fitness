import { cn } from "@/lib/utils";

interface ChatMessageType {
  role: "user" | "model";
  text: string;
}

interface ChatMessageProps {
  chat: ChatMessageType;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ chat }) => {
  const isBot = chat.role === "model";

  return (
    <div
      className={cn(
        "flex items-start gap-2",
        isBot ? "justify-start" : "justify-end flex-row-reverse"
      )}
    >
      {isBot && (
        <div className="rounded-full bg-primary size-8 shrink-0 flex items-center justify-center">
          <span className="text-primary-foreground text-xs font-bold">CB</span>
        </div>
      )}
      <div
        className={cn(
          "rounded-lg px-3 py-2 max-w-[80%] text-sm",
          isBot
            ? "bg-card text-foreground"
            : "bg-primary text-primary-foreground"
        )}
      >
        {/* Plain text rendering via React escaping — safe from XSS (T-04-XSS) */}
        {chat.text}
      </div>
    </div>
  );
};

export default ChatMessage;
