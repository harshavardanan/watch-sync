export interface User {
  id: string;
  name: string;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: number;
}

export interface SharedUrl {
  id: string;
  userId: string;
  userName: string;
  url: string;
  title: string;
  timestamp: number;
}

// ─── Feed item (persisted in background, replayed when popup reconnects) ─────
export type FeedItem =
  | { kind: "chat"; data: ChatMessage }
  | { kind: "url"; data: SharedUrl };

// ─── Port messages: Popup → Background ───────────────────────────────────────
export type PopupToBackground =
  | { type: "create-room"; userName: string }
  | { type: "join-room"; userName: string; code: string }
  | { type: "leave-room" }
  | { type: "send-chat"; text: string }
  | { type: "share-url"; url: string; title: string }
  | { type: "get-state" };

// ─── Port messages: Background → Popup ───────────────────────────────────────
export type BackgroundToPopup =
  | { type: "state"; roomCode: string | null; users: User[]; socketConnected: boolean; feed: FeedItem[] }
  | { type: "room-created"; code: string; users: User[] }
  | { type: "room-joined"; code: string; users: User[] }
  | { type: "left-room" }
  | { type: "user-joined"; user: User; users: User[] }
  | { type: "user-left"; user: User; users: User[] }
  | { type: "chat-message"; msg: ChatMessage }
  | { type: "url-shared"; msg: SharedUrl }
  | { type: "error"; message: string }
  | { type: "socket-connected" }
  | { type: "socket-disconnected" };

// ─── Port messages: Content → Background ─────────────────────────────────────
export type ContentToBackground =
  | { type: "has-video" }
  | { type: "no-video" }
  | { type: "video-play"; currentTime: number }
  | { type: "video-pause"; currentTime: number }
  | { type: "video-seek"; currentTime: number }
  | { type: "share-url"; url: string; title: string };

// ─── Port messages: Background → Content ─────────────────────────────────────
export type BackgroundToContent =
  | { type: "sync-play"; currentTime: number }
  | { type: "sync-pause"; currentTime: number }
  | { type: "sync-seek"; currentTime: number }
  | { type: "room-state"; roomCode: string | null; userCount: number };
