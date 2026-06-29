"use client";

import { useEffect, useRef, useCallback } from "react";
import ReactPlayer from "react-player";
import { getSocket, useSocketEvent } from "@/hooks/useSocket";

interface Props {
  url: string;
  playing: boolean;
  currentTime: number;
  onPlayPause: (playing: boolean, currentTime: number) => void;
  onSeek: (currentTime: number) => void;
  onStateChange: (playing: boolean, currentTime: number) => void;
}

export default function VideoPlayer({ url, playing, currentTime, onPlayPause, onSeek, onStateChange }: Props) {
  const playerRef = useRef<ReactPlayer>(null);
  const suppressRef = useRef(false);
  const lastSeekRef = useRef(0);

  useSocketEvent<{ currentTime: number }>("play", ({ currentTime: t }) => {
    suppressRef.current = true;
    onStateChange(true, t);
    if (Math.abs((playerRef.current?.getCurrentTime() ?? 0) - t) > 1) {
      playerRef.current?.seekTo(t, "seconds");
    }
    setTimeout(() => { suppressRef.current = false; }, 300);
  });

  useSocketEvent<{ currentTime: number }>("pause", ({ currentTime: t }) => {
    suppressRef.current = true;
    onStateChange(false, t);
    if (Math.abs((playerRef.current?.getCurrentTime() ?? 0) - t) > 1) {
      playerRef.current?.seekTo(t, "seconds");
    }
    setTimeout(() => { suppressRef.current = false; }, 300);
  });

  // Sync incoming seek from socket
  useSocketEvent<{ currentTime: number }>("seek", ({ currentTime: t }) => {
    suppressRef.current = true;
    playerRef.current?.seekTo(t, "seconds");
    setTimeout(() => { suppressRef.current = false; }, 300);
  });

  const handlePlay = useCallback(() => {
    if (suppressRef.current) return;
    const t = playerRef.current?.getCurrentTime() ?? 0;
    onPlayPause(true, t);
    getSocket().emit("play", { currentTime: t });
  }, [onPlayPause]);

  const handlePause = useCallback(() => {
    if (suppressRef.current) return;
    const t = playerRef.current?.getCurrentTime() ?? 0;
    onPlayPause(false, t);
    getSocket().emit("pause", { currentTime: t });
  }, [onPlayPause]);

  const handleSeek = useCallback((seconds: number) => {
    if (suppressRef.current) return;
    const now = Date.now();
    if (now - lastSeekRef.current < 200) return;
    lastSeekRef.current = now;
    onSeek(seconds);
    getSocket().emit("seek", { currentTime: seconds });
  }, [onSeek]);

  if (!url) {
    return (
      <div className="w-full aspect-video bg-[#111118] rounded-2xl flex flex-col items-center justify-center gap-3 border border-[#222230]">
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
          <circle cx="24" cy="24" r="24" fill="#7c6fff" fillOpacity="0.08" />
          <path d="M18 16l16 8-16 8V16z" fill="#7c6fff" fillOpacity="0.5" />
        </svg>
        <p className="text-slate-500 text-sm">Paste a video URL above to start watching</p>
      </div>
    );
  }

  return (
    <div className="w-full aspect-video rounded-2xl overflow-hidden bg-black">
      <ReactPlayer
        ref={playerRef}
        url={url}
        playing={playing}
        width="100%"
        height="100%"
        controls
        onPlay={handlePlay}
        onPause={handlePause}
        onSeek={handleSeek}
        config={{
          youtube: { playerVars: { modestbranding: 1 } },
        }}
      />
    </div>
  );
}
