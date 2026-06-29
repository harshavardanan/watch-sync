"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { getSocket, useSocketEvent } from "@/hooks/useSocket";
import { User, ChatMessage, RoomState } from "@/types";
import UserList from "@/components/UserList";
import Chat from "../../../../Chat";

// ReactPlayer must be client-only
const VideoPlayer = dynamic(() => import("@/components/VideoPlayer"), { ssr: false });

export default function RoomPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();

  const [users, setUsers] = useState<User[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [videoUrl, setVideoUrl] = useState("");
  const [inputUrl, setInputUrl] = useState("");
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [socketId, setSocketId] = useState("");
  const [connected, setConnected] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<"chat" | "users">("chat");
  const [copied, setCopied] = useState(false);
  const joinedRef = useRef(false);

  useEffect(() => {
    const socket = getSocket();
    const name = sessionStorage.getItem("ws-name");

    if (!name) {
      router.replace("/");
      return;
    }

    const doJoin = () => {
      if (joinedRef.current) return;
      joinedRef.current = true;
      setSocketId(socket.id ?? "");
      setConnected(true);

      const alreadyJoined = sessionStorage.getItem("ws-joined") === code;

      const applyRoom = (room: RoomState) => {
        setUsers(room.users);
        setVideoUrl(room.videoUrl);
        setInputUrl(room.videoUrl);
        setPlaying(room.playing);
        setCurrentTime(room.currentTime);
      };

      if (alreadyJoined) {
        socket.emit("get-room", { code }, (res: { room: RoomState } | { error: string }) => {
          if ("error" in res) {
            // Room expired; fall back to join
            socket.emit("join-room", { code, userName: name }, (r: { success: true; room: RoomState } | { error: string }) => {
              if ("error" in r) { alert(r.error); router.replace("/"); return; }
              applyRoom(r.room);
            });
            return;
          }
          applyRoom(res.room);
        });
      } else {
        socket.emit(
          "join-room",
          { code, userName: name },
          (res: { success: true; room: RoomState } | { error: string }) => {
            if ("error" in res) { alert(res.error); router.replace("/"); return; }
            sessionStorage.setItem("ws-joined", code);
            applyRoom(res.room);
          }
        );
      }
    };

    if (socket.connected) {
      doJoin();
    } else {
      socket.once("connect", doJoin);
    }

    socket.on("connect", () => setSocketId(socket.id ?? ""));

    return () => {
      socket.off("connect", doJoin);
    };
  }, [code, router]);

  useSocketEvent<User>("user-joined", (user) => {
    setUsers((prev) => [...prev.filter((u) => u.id !== user.id), user]);
  });

  useSocketEvent<User>("user-left", (user) => {
    setUsers((prev) => prev.filter((u) => u.id !== user.id));
  });

  useSocketEvent<{ url: string }>("video-changed", ({ url }) => {
    setVideoUrl(url);
    setInputUrl(url);
    setPlaying(false);
    setCurrentTime(0);
  });

  const handleNewMessage = useCallback((msg: ChatMessage) => {
    setMessages((prev) => [...prev, msg]);
  }, []);

  const handleSetVideo = () => {
    if (!inputUrl.trim()) return;
    getSocket().emit("set-video", { url: inputUrl.trim() });
  };

  const handlePlayPause = useCallback((p: boolean, t: number) => {
    setPlaying(p);
    setCurrentTime(t);
  }, []);

  const handleSeek = useCallback((t: number) => {
    setCurrentTime(t);
  }, []);

  const handleStateChange = useCallback((p: boolean, t: number) => {
    setPlaying(p);
    setCurrentTime(t);
  }, []);

  const copyCode = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!connected) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">Joining room...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="flex items-center gap-4 px-5 py-3 border-b border-[#1a1a24] bg-[#111118] shrink-0">
        <button onClick={() => router.push("/")} className="text-slate-500 hover:text-white transition-colors">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
        </button>
        <div className="flex items-center gap-2">
          <svg width="20" height="20" viewBox="0 0 36 36" fill="none">
            <path d="M14 12l10 6-10 6V12z" fill="#7c6fff" />
          </svg>
          <span className="font-semibold text-white text-sm">WatchSync</span>
        </div>
        <div className="flex-1" />
        <button
          onClick={copyCode}
          className="flex items-center gap-2 bg-[#1a1a24] hover:bg-[#222230] border border-[#222230] px-3 py-1.5 rounded-xl transition-colors"
        >
          <span className="font-mono text-sm font-bold text-accent tracking-widest">{code}</span>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-slate-500">
            <rect x="9" y="9" width="13" height="13" rx="2" />
            <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
          </svg>
          {copied && <span className="text-xs text-emerald-400">Copied!</span>}
        </button>
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          {users.length} watching
        </div>
      </header>

      {/* Main area */}
      <div className="flex flex-1 min-h-0">
        {/* Video + URL bar */}
        <div className="flex-1 flex flex-col p-4 gap-4 min-w-0">
          {/* URL input */}
          <div className="flex gap-2">
            <input
              type="text"
              value={inputUrl}
              onChange={(e) => setInputUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSetVideo()}
              placeholder="Paste YouTube URL or direct .mp4 link..."
              className="flex-1 bg-[#111118] border border-[#222230] rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-accent transition-colors"
            />
            <button
              onClick={handleSetVideo}
              className="bg-accent hover:bg-accent-hover text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap"
            >
              Load Video
            </button>
          </div>

          {/* Player */}
          <VideoPlayer
            url={videoUrl}
            playing={playing}
            currentTime={currentTime}
            onPlayPause={handlePlayPause}
            onSeek={handleSeek}
            onStateChange={handleStateChange}
          />
        </div>

        {/* Sidebar */}
        <div className="w-72 shrink-0 border-l border-[#1a1a24] bg-[#111118] flex flex-col">
          {/* Sidebar tabs */}
          <div className="flex border-b border-[#1a1a24] p-2 gap-1 shrink-0">
            {(["chat", "users"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setSidebarTab(t)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-lg capitalize transition-all ${sidebarTab === t ? "bg-[#1a1a24] text-white" : "text-slate-500 hover:text-white"}`}
              >
                {t === "users" ? `People (${users.length})` : "Chat"}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-hidden p-4">
            {sidebarTab === "chat" ? (
              <Chat
                messages={messages}
                currentUserId={socketId}
                onNewMessage={handleNewMessage}
              />
            ) : (
              <UserList users={users} currentUserId={socketId} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
