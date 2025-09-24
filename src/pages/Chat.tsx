import { useState, useEffect } from "react";
import { toast } from "@/components/ui/use-toast";
import { useNavigate } from "react-router-dom";
import { ChatSidebar } from "@/components/chat/ChatSidebar";
import { ChatArea } from "@/components/chat/ChatArea";
import { ChatInput } from "@/components/chat/ChatInput";

export interface Message {
  id: string;
  content: string;
  sender: "user" | "assistant";
  timestamp: Date;
}

export interface Conversation {
  id: string;
  title: string;
  messages: Message[];
  lastMessage: Date;
  chatroomId?: string;
}

const Chat = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const storedUsername = localStorage.getItem("chatUsername");
    if (!storedUsername) {
      navigate("/");
      return;
    }
    setUsername(storedUsername);

    // Load conversations from localStorage
    const storedConversations = localStorage.getItem("chatConversations");
    if (storedConversations) {
      const raw = JSON.parse(storedConversations);
      const normalized: Conversation[] = (raw || []).map((c: any) => ({
        ...c,
        lastMessage: c.lastMessage ? new Date(c.lastMessage) : new Date(),
        messages: (c.messages || []).map((m: any) => ({
          ...m,
          timestamp: m.timestamp ? new Date(m.timestamp) : new Date(),
        })),
      }));
      setConversations(normalized);
      if (normalized.length > 0) {
        setActiveConversationId(normalized[0].id);
      }
    }
  }, [navigate]);

  const activeConversation = conversations.find(c => c.id === activeConversationId);

  const createNewConversationAndReturnId = (): string => {
    const newConversation: Conversation = {
      id: Date.now().toString(),
      title: "New Chat",
      messages: [],
      lastMessage: new Date(),
    };

    // Prepend the new conversation; keep previous chatrooms intact
    const updatedConversations = [newConversation, ...conversations];
    setConversations(updatedConversations);
    setActiveConversationId(newConversation.id);
    localStorage.setItem("chatConversations", JSON.stringify(updatedConversations));
    return newConversation.id;
  };

  const createNewConversation = () => {
    void createNewConversationAndReturnId();
  };

  const sendMessage = async (content: string) => {
    let targetConversationId = activeConversationId;
    if (!targetConversationId) {
      targetConversationId = createNewConversationAndReturnId();
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      content,
      sender: "user",
      timestamp: new Date(),
    };
    // Begin new API flow
    let conversationsSnapshot = conversations;
    let targetConv = conversationsSnapshot.find(c => c.id === targetConversationId);

    // If we just created a conversation, it may not yet exist in our local snapshot.
    // Inject a minimal conversation locally so subsequent steps can update it.
    if (!targetConv && targetConversationId) {
      const newConv: Conversation = {
        id: targetConversationId,
        title: "New Chat",
        messages: [],
        lastMessage: new Date(),
      };
      conversationsSnapshot = [newConv, ...conversationsSnapshot];
      setConversations(conversationsSnapshot);
      localStorage.setItem("chatConversations", JSON.stringify(conversationsSnapshot));
      targetConv = newConv;
    }

    const needRoom = !targetConv?.chatroomId; // create a room whenever the conversation lacks one
    const isFirstMessage = !!(targetConv && targetConv.messages.length === 0);

    try {
      setIsLoading(true);

      // 1) If room doesn't exist, create a room with a title
      let roomId = targetConv?.chatroomId;
      if (needRoom) {
        const titleForRoom = isFirstMessage ? content : (targetConv?.title || content);
        console.log("Creating room...", { username, titleForRoom });
        const roomRes = await fetch("http://35.208.78.222:8000/api/v1/chat/rooms", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-User-Name": username,
          },
          body: JSON.stringify({ title: titleForRoom }),
        });
        if (!roomRes.ok) {
          toast({ title: "Room creation failed", description: `Status ${roomRes.status}`, variant: "destructive" });
          throw new Error(`Room creation failed: ${roomRes.status}`);
        }
        const roomData: { id: string; title: string } = await roomRes.json();
        roomId = roomData.id;
        // Update conversation with roomId and title (first message)
        conversationsSnapshot = conversationsSnapshot.map(conv =>
          conv.id === targetConversationId
            ? { ...conv, chatroomId: roomId as string, title: isFirstMessage ? content : (conv.title || titleForRoom) }
            : conv,
        );
        setConversations(conversationsSnapshot);
        localStorage.setItem("chatConversations", JSON.stringify(conversationsSnapshot));
        // Ensure the same conversation stays active
        setActiveConversationId(targetConversationId!);
      }

      // 2) Optimistically add the user's message to the UI
      const withUserMessage = conversationsSnapshot.map(conv => {
        if (conv.id === targetConversationId) {
          const updatedMessages = [...conv.messages, userMessage];
          return {
            ...conv,
            messages: updatedMessages,
            lastMessage: new Date(),
          };
        }
        return conv;
      });
      setConversations(withUserMessage);
      localStorage.setItem("chatConversations", JSON.stringify(withUserMessage));

      // 2b) Show a temporary assistant placeholder so the user sees something immediately
      const tempAssistantId = `temp-${Date.now()}`;
      const withTypingPlaceholder = withUserMessage.map(conv => {
        if (conv.id === targetConversationId) {
          const placeholder = {
            id: tempAssistantId,
            content: "…",
            sender: "assistant" as const,
            timestamp: new Date(),
          };
          return {
            ...conv,
            messages: [...conv.messages, placeholder],
            lastMessage: new Date(),
          };
        }
        return conv;
      });
      setConversations(withTypingPlaceholder);
      localStorage.setItem("chatConversations", JSON.stringify(withTypingPlaceholder));

      // Resolve the roomId from the latest snapshot
      const currentConv = (needRoom ? conversationsSnapshot : withUserMessage).find(c => c.id === targetConversationId);
      const effectiveRoomId = currentConv?.chatroomId || roomId;
      if (!effectiveRoomId) {
        toast({ title: "Missing roomId", description: "Could not determine room after creation.", variant: "destructive" });
        throw new Error("Missing roomId after creation");
      }

      // 3) Send the user message to the messages API to get message_id
      console.log("Sending user message...", { effectiveRoomId, content });
      const msgRes = await fetch(`http://35.208.78.222:8000/api/v1/chat/rooms/${effectiveRoomId}/messages`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-User-Name": username,
        },
        body: JSON.stringify({ role: "user", content }),
      });
      if (!msgRes.ok) {
        toast({ title: "Send message failed", description: `Status ${msgRes.status}`, variant: "destructive" });
        throw new Error(`Send message failed: ${msgRes.status}`);
      }
      const msgData: { id: string } = await msgRes.json();

      // 4) Call invoke API to get assistant response
      console.log("Invoking assistant...", { effectiveRoomId, messageId: msgData.id });
      const invokeRes = await fetch("http://35.208.78.222:5300/invoke", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          "X-User-Name": username,
        },
        body: JSON.stringify({ room_id: effectiveRoomId, message_id: msgData.id }),
      });
      if (!invokeRes.ok) {
        toast({ title: "Invoke failed", description: `Status ${invokeRes.status}`, variant: "destructive" });
        throw new Error(`Invoke failed: ${invokeRes.status}`);
      }
      const invokeData: { status: string; response: string } = await invokeRes.json();

      // 5) Append assistant message
      const aiMessage: Message = {
        id: (Date.now() + 1).toString(),
        content: invokeData.response,
        sender: "assistant",
        timestamp: new Date(),
      };

      const finalConversations = (withTypingPlaceholder || withUserMessage || conversationsSnapshot).map(conv => {
        if (conv.id === targetConversationId) {
          // Replace placeholder if present, else append
          const replaced = conv.messages.some(m => m.id === tempAssistantId)
            ? conv.messages.map(m => (m.id === tempAssistantId ? aiMessage : m))
            : [...conv.messages, aiMessage];
          return {
            ...conv,
            messages: replaced,
            lastMessage: new Date(),
          };
        }
        return conv;
      });

      setConversations(finalConversations);
      localStorage.setItem("chatConversations", JSON.stringify(finalConversations));
      setActiveConversationId(targetConversationId!);
      console.log("Assistant message appended", { conversationId: targetConversationId, response: invokeData.response });
    } catch (e) {
      console.error("Chat flow error", e);
    } finally {
      setIsLoading(false);
    }
  };

  const deleteConversation = (conversationId: string) => {
    const updatedConversations = conversations.filter(c => c.id !== conversationId);
    setConversations(updatedConversations);
    
    if (activeConversationId === conversationId) {
      setActiveConversationId(updatedConversations.length > 0 ? updatedConversations[0].id : null);
    }
    
    localStorage.setItem("chatConversations", JSON.stringify(updatedConversations));
  };

  if (!username) {
    return <div>Loading...</div>;
  }

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      <div className="flex-shrink-0">
        <ChatSidebar
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={setActiveConversationId}
          onNewConversation={createNewConversation}
          onDeleteConversation={deleteConversation}
          username={username}
        />
      </div>
      
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <ChatArea 
          conversation={activeConversation}
          isLoading={isLoading}
          username={username}
        />
        <ChatInput 
          onSendMessage={sendMessage}
          disabled={isLoading}
        />
      </div>
    </div>
  );
};

export default Chat;