"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { getSocket } from "@/hooks/useSocket";

export default function Home() {
  const router = useRouter();
  const [tab, setTab] = useState<"create" | "join">("create");
  const [userName, setUserName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleCreate = () => {
    if (!userName.trim()) return setError("Enter your name");
    setError("");
    setLoading(true);
    const socket = getSocket();
    socket.emit("create-room", { userName: userName.trim() }, (res: { code: string } | { error: string }) => {
      setLoading(false);
      if ("error" in res) return setError(res.error);
      sessionStorage.setItem("ws-name", userName.trim());
      sessionStorage.setItem("ws-joined", res.code);
      router.push(`/room?code=${res.code}`);
    });
  };

  const handleJoin = () => {
    if (!userName.trim()) return setError("Enter your name");
    if (!joinCode.trim()) return setError("Enter a room code");
    setError("");
    setLoading(true);
    const socket = getSocket();
    socket.emit("join-room", { code: joinCode.trim(), userName: userName.trim() }, (res: { success: true } | { error: string }) => {
      setLoading(false);
      if ("error" in res) return setError(res.error);
      sessionStorage.setItem("ws-name", userName.trim());
      sessionStorage.setItem("ws-joined", joinCode.trim());
      router.push(`/room?code=${joinCode.trim()}`);
    });
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-4">
      <div className="mb-12 text-center">
        <div className="flex items-center justify-center gap-3 mb-3">
          <svg width="36" height="36" viewBox="0 0 36 36" fill="none" className="text-accent">
            <circle cx="18" cy="18" r="18" fill="#7c6fff" fillOpacity="0.15" />
            <path d="M14 12l10 6-10 6V12z" fill="#7c6fff" />
            <circle cx="26" cy="12" r="3" fill="#9b8fff" />
            <circle cx="10" cy="24" r="3" fill="#9b8fff" />
          </svg>
          <h1 className="text-4xl font-bold tracking-tight text-white">WatchSync</h1>
        </div>
        <p className="text-slate-400 text-sm">Watch any video together, perfectly in sync</p>
      </div>

      <div className="w-full max-w-sm bg-[#111118] border border-[#222230] rounded-2xl p-6 shadow-xl">
        <div className="flex mb-6 bg-[#0a0a0f] rounded-xl p-1">
          {(["create", "join"] as const).map((t) => (
            <button
              key={t}
              onClick={() => { setTab(t); setError(""); }}
              className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${tab === t ? "bg-accent text-white shadow" : "text-slate-400 hover:text-white"}`}
            >
              {t === "create" ? "Create Room" : "Join Room"}
            </button>
          ))}
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Your name</label>
            <input
              type="text"
              placeholder="e.g. Alex"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (tab === "create" ? handleCreate() : handleJoin())}
              className="w-full bg-[#0a0a0f] border border-[#222230] rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          {tab === "join" && (
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Room code</label>
              <input
                type="text"
                placeholder="6-digit code"
                value={joinCode}
                maxLength={6}
                onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && handleJoin()}
                className="w-full bg-[#0a0a0f] border border-[#222230] rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-accent transition-colors tracking-widest font-mono"
              />
            </div>
          )}

          {error && <p className="text-red-400 text-xs">{error}</p>}

          <button
            onClick={tab === "create" ? handleCreate : handleJoin}
            disabled={loading}
            className="w-full bg-accent hover:bg-accent-hover disabled:opacity-50 text-white font-semibold py-2.5 rounded-xl transition-colors text-sm"
          >
            {loading ? "Connecting..." : tab === "create" ? "Create Room" : "Join Room"}
          </button>
        </div>
      </div>

      <p className="mt-8 text-xs text-slate-600">No account needed. Rooms are temporary.</p>
    </main>
  );
}
