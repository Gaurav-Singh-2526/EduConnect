"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { ChatMessageBroadcast, TypedClientSocket } from "@/types/socket";
import { cn } from "@/lib/utils";

export interface SessionChatProps {
  readonly sessionId: string;
  readonly currentUserId: string;
  readonly socket: TypedClientSocket | null;
  readonly accessToken?: string | null;
}

interface MessagesHistoryResponse {
  readonly messages: ChatMessageBroadcast[];
}

function formatMessageTime(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function SessionChat({
  sessionId,
  currentUserId,
  socket,
  accessToken,
}: SessionChatProps) {
  const [messages, setMessages] = useState<ChatMessageBroadcast[]>([]);
  const [draft, setDraft] = useState<string>("");
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Load chronological message history via authenticated REST endpoint
  useEffect(() => {
    let cancelled = false;

    const fetchMessages = async (): Promise<void> => {
      setLoadingHistory(true);
      setHistoryError(null);

      try {
        let token = accessToken ?? null;
        if (!token) {
          const supabase = getSupabaseBrowserClient();
          const { data } = await supabase.auth.getSession();
          token = data.session?.access_token ?? null;
        }

        if (!token || cancelled) {
          setLoadingHistory(false);
          return;
        }

        const apiUrl =
          process.env.NEXT_PUBLIC_API_URL?.trim() || "http://localhost:4000";

        const response = await fetch(
          `${apiUrl}/api/sessions/${sessionId}/messages`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (cancelled) return;

        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            message?: string;
          } | null;
          throw new Error(body?.message ?? "Failed to load chat history.");
        }

        const data = (await response.json()) as MessagesHistoryResponse;
        setMessages((prev) => {
          const seen = new Set(data.messages.map((m) => m.id));
          const liveTrailing = prev.filter((m) => !seen.has(m.id));
          return [...data.messages, ...liveTrailing];
        });
      } catch (error) {
        if (!cancelled) {
          setHistoryError(
            error instanceof Error
              ? error.message
              : "Failed to load chat history."
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingHistory(false);
        }
      }
    };

    void fetchMessages();

    return () => {
      cancelled = true;
    };
  }, [accessToken, sessionId]);

  // Listen for real-time incoming messages over Socket.io
  useEffect(() => {
    if (!socket) {
      return;
    }

    const handleIncomingMessage = (incoming: ChatMessageBroadcast): void => {
      if (incoming.sessionId !== sessionId) return;
      setMessages((prev) => {
        if (prev.some((existing) => existing.id === incoming.id)) {
          return prev;
        }
        return [...prev, incoming];
      });
    };

    socket.on("chat:message", handleIncomingMessage);

    return () => {
      socket.off("chat:message", handleIncomingMessage);
    };
  }, [sessionId, socket]);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || !socket) return;

    socket.emit("chat:send", {
      sessionId,
      content: trimmed,
    });
    setDraft("");
  };

  return (
    <section
      aria-label="Session Chat"
      className="flex h-full min-h-0 flex-col border-t border-gray-200 bg-white text-gray-900"
    >
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-600">
          Session Chat
        </h2>
        <span className="text-[11px] text-gray-400">
          {messages.length} {messages.length === 1 ? "message" : "messages"}
        </span>
      </div>

      {/* Scrollable Message Feed */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-[#f8f9fb] px-4 py-3">
        {loadingHistory ? (
          <p className="text-center text-xs text-gray-500">
            Loading chat history...
          </p>
        ) : historyError ? (
          <p className="text-center text-xs text-red-600">{historyError}</p>
        ) : messages.length === 0 ? (
          <p className="text-center text-xs text-gray-500">
            No messages yet. Say hello to start the session.
          </p>
        ) : (
          messages.map((msg) => {
            if (msg.type === "system") {
              const formattedTime = formatMessageTime(msg.createdAt);
              return (
                <div key={msg.id} className="flex justify-center py-0.5">
                  <span className="rounded-full border border-gray-200 bg-white px-3 py-1 text-[11px] text-gray-500">
                    {msg.content}
                    {formattedTime ? ` at ${formattedTime}` : ""}
                  </span>
                </div>
              );
            }

            const isOwn = msg.senderId === currentUserId;
            return (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col",
                  isOwn ? "items-end" : "items-start"
                )}
              >
                <div className="mb-1 flex items-center gap-1.5 text-[11px] text-gray-500">
                  {!isOwn && (
                    <>
                      <span className="font-medium text-gray-700">
                        {msg.senderName}
                      </span>
                      {msg.senderRole && (
                        <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[10px] capitalize text-gray-700">
                          {msg.senderRole}
                        </span>
                      )}
                    </>
                  )}
                  {isOwn && (
                    <span className="font-medium text-gray-700">You</span>
                  )}
                  <span>{formatMessageTime(msg.createdAt)}</span>
                </div>
                <div
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm",
                    isOwn
                      ? "bg-blue-600 text-white"
                      : "border border-gray-200 bg-white text-gray-900"
                  )}
                >
                  {msg.content}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar (Enter to Send) */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-gray-200 bg-white p-3"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Type a message and press Enter..."
          maxLength={4000}
          className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={!socket || draft.trim().length === 0}
          aria-label="Send message"
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}
