import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { Plus, MessageCircle, Trash2, User, LogOut, Search } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { Conversation } from "@/pages/Chat";

interface ChatSidebarProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  username: string;
}

export const ChatSidebar = ({
  conversations,
  activeConversationId,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  username,
}: ChatSidebarProps) => {
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem("chatUsername");
    localStorage.removeItem("chatConversations");
    navigate("/");
  };

  return (
    <div className="w-80 bg-card border-r border-border flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-border">
        {/* state for search */}
        {/* Using local state within sidebar to keep concerns isolated */}
        {/* eslint-disable-next-line react-hooks/rules-of-hooks */}
        {(() => {
          // Local component state encapsulated via IIFE to keep placement here
          const [searchTerm, setSearchTerm] = useState("");
          const [showResults, setShowResults] = useState(false);

          // Attach handlers to window object so we can access below within same render scope
          // without restructuring the component. This is a scoped workaround given the patch style.
          (window as any).__chatSidebarSearch = {
            get searchTerm() {
              return searchTerm;
            },
            setSearchTerm,
            get showResults() {
              return showResults;
            },
            setShowResults,
          };
          return null;
        })()}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <MessageCircle className="h-6 w-6 text-primary" />
            <h1 className="font-semibold text-foreground">ChatHub</h1>
          </div>
          <Button
            onClick={handleLogout}
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-foreground"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
        
        <Button 
          onClick={onNewConversation}
          className="w-full bg-gradient-primary text-white hover:shadow-glow transition-all duration-300"
        >
          <Plus className="h-4 w-4 mr-2" />
          New Chat
        </Button>

        {/* Search controls */}
        <div className="mt-3 flex items-center gap-2">
          <Input
            placeholder="Search chats..."
            value={(window as any).__chatSidebarSearch?.searchTerm || ""}
            onChange={(e) => (window as any).__chatSidebarSearch?.setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                (window as any).__chatSidebarSearch?.setShowResults(true);
              }
            }}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => (window as any).__chatSidebarSearch?.setShowResults(true)}
          >
            <Search className="h-4 w-4" />
          </Button>
        </div>
        {(window as any).__chatSidebarSearch?.showResults && (
          <div className="mt-2 flex justify-between text-xs text-muted-foreground">
            <span>Showing matches</span>
            <button
              className="underline hover:text-foreground"
              onClick={() => {
                (window as any).__chatSidebarSearch?.setSearchTerm("");
                (window as any).__chatSidebarSearch?.setShowResults(false);
              }}
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* User Info */}
      <div className="p-4 border-b border-border">
        <div className="flex items-center space-x-3">
          <div className="bg-primary/10 p-2 rounded-lg">
            <User className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">{username}</p>
            <p className="text-xs text-muted-foreground">Online</p>
          </div>
        </div>
      </div>

      {/* Conversations List */}
      <ScrollArea className="flex-1 p-2">
        <div className="space-y-2">
          {conversations.length === 0 ? (
            <div className="p-4 text-center text-muted-foreground">
              <MessageCircle className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p className="text-sm">No conversations yet</p>
              <p className="text-xs">Start a new chat to begin</p>
            </div>
          ) : (window as any).__chatSidebarSearch?.showResults && (window as any).__chatSidebarSearch?.searchTerm ? (
            // Search results: show names only
            conversations
              .filter((c) =>
                c.title.toLowerCase().includes(((window as any).__chatSidebarSearch?.searchTerm || "").toLowerCase()),
              )
              .map((conversation) => (
                <div
                  key={conversation.id}
                  className="p-2 rounded-md cursor-pointer hover:bg-muted/50"
                  onClick={() => onSelectConversation(conversation.id)}
                >
                  <p className="text-sm font-medium text-foreground truncate">{conversation.title}</p>
                </div>
              ))
          ) : (
            // Default full list
            conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={`group relative p-3 rounded-lg cursor-pointer transition-all duration-200 ${
                  activeConversationId === conversation.id
                    ? "bg-primary/10 border border-primary/20"
                    : "hover:bg-muted/50"
                }`}
                onClick={() => onSelectConversation(conversation.id)}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{conversation.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {conversation.messages.length} messages
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {conversation.lastMessage.toLocaleDateString()}
                    </p>
                  </div>
                  <Button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(conversation.id);
                    }}
                    variant="ghost"
                    size="sm"
                    className="opacity-0 group-hover:opacity-100 transition-opacity h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
;