import { useRef, FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SendHorizonal } from "lucide-react";

// Define the chat message type
interface ChatMessageType {
  role: "user" | "model";
  text: string;
}

// Define props interface for the component
interface ChatFormProps {
  chatHistory: ChatMessageType[];
  setChatHistory: React.Dispatch<React.SetStateAction<ChatMessageType[]>>;
  generateBotResponse: (history: ChatMessageType[]) => Promise<void>;
}

const ChatForm: React.FC<ChatFormProps> = ({
  chatHistory,
  setChatHistory,
  generateBotResponse,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // Add null check to prevent TypeScript errors
    if (!inputRef.current) return;

    const userMessage = inputRef.current.value.trim();
    if (!userMessage) {
      return;
    }

    inputRef.current.value = "";

    setChatHistory((history) => [
      ...history,
      { role: "user", text: userMessage },
    ]);

    // "Thinking..." placeholder pattern preserved verbatim (ChatForm.tsx lines 41-51)
    setTimeout(() => {
      setChatHistory((history) => [
        ...history,
        { role: "model", text: "Thinking..." },
      ]);

      generateBotResponse([
        ...chatHistory,
        { role: "user", text: userMessage },
      ]);
    }, 600);
  };

  return (
    <form
      action="#"
      className="flex items-center gap-2"
      onSubmit={handleFormSubmit}
    >
      <Input
        ref={inputRef}
        type="text"
        placeholder="Message Coach Blaze..."
        className="flex-1 bg-background"
        required
      />
      <Button
        type="submit"
        size="icon"
        className="size-9 bg-primary hover:bg-primary/90 shrink-0"
        aria-label="Send message"
      >
        <SendHorizonal className="size-4" />
      </Button>
    </form>
  );
};

export default ChatForm;
