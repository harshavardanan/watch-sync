"use client";

import { useEffect, useRef, useState } from "react";
import { ChatMessage } from "@/types";
import { getSocket, useSocketEvent } from "@/hooks/useSocket";

interface Props {
  messages: ChatMessage[];
  currentUserId: string;
  onNewMessage: (msg: ChatMessage) => void;
}

export default function Chat({ messages, currentUserId, onNewMessage }: Props) {
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  useSocketEvent<ChatMessage>("chat", onNewMessage);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    getSocket().emit("chat", { text: trimmed });
    setText("");
  };

  function formatTime(ts: number) {
    return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  return (
    <div className="flex flex-col h-full">
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3 shrink-0">Chat</p>

      <div className="flex-1 overflow-y-auto space-y-3 min-h-0 pr-1">
        {messages.length === 0 && (
          <p className="text-xs text-slate-600 text-center mt-8">No messages yet</p>
        )}
        {messages.map((msg) => {
          const isMe = msg.userId === currentUserId;
          return (
            <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
              <div className="flex items-center gap-1.5 mb-0.5">
                {!isMe && <span className="text-xs font-medium text-slate-400">{msg.userName}</span>}
                <span className="text-[10px] text-slate-600">{formatTime(msg.timestamp)}</span>
              </div>
              <div className={`max-w-[85%] px-3 py-1.5 rounded-2xl text-sm leading-snug ${
                isMe ? "bg-accent text-white rounded-tr-sm" : "bg-[#1a1a24] text-slate-200 rounded-tl-sm"
              }`}>
                {msg.text}
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="mt-3 flex gap-2 shrink-0">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          placeholder="Say something..."
          className="flex-1 bg-[#0a0a0f] border border-[#222230] rounded-xl px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-accent transition-colors"
        />
        <button
          onClick={send}
          className="bg-accent hover:bg-accent-hover text-white px-3 py-2 rounded-xl transition-colors shrink-0"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
            <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
          </svg>
        </button>
      </div>
    </div>
  );
}
