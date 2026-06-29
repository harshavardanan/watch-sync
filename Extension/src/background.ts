import { io, Socket } from "socket.io-client";
import type {
  User,
  ChatMessage,
  SharedUrl,
  FeedItem,
  PopupToBackground,
  BackgroundToPopup,
  ContentToBackground,
  BackgroundToContent,
} from "./types";

declare const process: { env: { SERVER_URL: string } };
const SERVER_URL = process.env.SERVER_URL;
const MAX_FEED = 200;

// ─── State ────────────────────────────────────────────────────────────────────
let socket: Socket | null = null;
let roomCode: string | null = null;
let currentUserName: string | null = null;
let users: User[] = [];
let feed: FeedItem[] = [];

// ─── Port registries ──────────────────────────────────────────────────────────
let popupPort: chrome.runtime.Port | null = null;
const contentPorts = new Set<chrome.runtime.Port>();
const videoPorts = new Set<chrome.runtime.Port>();

// ─── Helpers ──────────────────────────────────────────────────────────────────
function stateMsg(): BackgroundToPopup {
  return { type: "state", roomCode, users, socketConnected: socket?.connected ?? false, feed };
}

function toPopup(msg: BackgroundToPopup) {
  try { popupPort?.postMessage(msg); } catch { /* popup closed */ }
}

function toAllVideoContent(msg: BackgroundToContent) {
  for (const port of videoPorts) {
    try { port.postMessage(msg); } catch { videoPorts.delete(port); }
  }
}

function broadcastRoomState() {
  const msg: BackgroundToContent = { type: "room-state", roomCode, userCount: users.length };
  for (const port of contentPorts) {
    try { port.postMessage(msg); } catch { contentPorts.delete(port); }
  }
}

function pushFeed(item: FeedItem) {
  feed.push(item);
  if (feed.length > MAX_FEED) feed = feed.slice(-MAX_FEED);
  chrome.storage.session.set({ sr_feed: feed });
}

// ─── Socket management ────────────────────────────────────────────────────────
function connectSocket(): Socket {
  if (socket?.connected) return socket;
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }

  socket = io(SERVER_URL, { transports: ["websocket"], autoConnect: true });

  socket.on("connect", () => {
    toPopup({ type: "socket-connected" });
    if (roomCode && currentUserName) {
      socket!.emit(
        "rejoin-room",
        { code: roomCode, userName: currentUserName },
        (res: { success: boolean; users: User[] }) => {
          if (res.success) {
            users = res.users;
            toPopup(stateMsg());
            broadcastRoomState();
          }
        },
      );
    }
  });

  socket.on("disconnect", () => {
    toPopup({ type: "socket-disconnected" });
  });

  socket.on("play",  ({ currentTime }: { currentTime: number }) => toAllVideoContent({ type: "sync-play", currentTime }));
  socket.on("pause", ({ currentTime }: { currentTime: number }) => toAllVideoContent({ type: "sync-pause", currentTime }));
  socket.on("seek",  ({ currentTime }: { currentTime: number }) => toAllVideoContent({ type: "sync-seek", currentTime }));

  socket.on("user-joined", (user: User) => {
    users = [...users.filter((u) => u.id !== user.id), user];
    toPopup({ type: "user-joined", user, users });
    broadcastRoomState();
  });
  socket.on("user-left", (user: User) => {
    users = users.filter((u) => u.id !== user.id);
    toPopup({ type: "user-left", user, users });
    broadcastRoomState();
  });

  socket.on("chat", (msg: ChatMessage) => {
    pushFeed({ kind: "chat", data: msg });
    toPopup({ type: "chat-message", msg });
  });

  socket.on("url-shared", (msg: SharedUrl) => {
    pushFeed({ kind: "url", data: msg });
    toPopup({ type: "url-shared", msg });
  });

  return socket;
}

// ─── Side panel: open when toolbar icon is clicked ───────────────────────────
chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true }).catch(() => {});

// ─── Port listeners ───────────────────────────────────────────────────────────
chrome.runtime.onConnect.addListener((port) => {
  // ── Popup / Side Panel port ─────────────────────────────────────────────────
  if (port.name === "popup") {
    popupPort = port;
    port.postMessage(stateMsg());

    port.onMessage.addListener((msg: PopupToBackground) => {
      switch (msg.type) {
        case "get-state":
          toPopup(stateMsg());
          break;

        case "create-room": {
          currentUserName = msg.userName;
          const s = connectSocket();
          s.emit(
            "create-room",
            { userName: msg.userName },
            (res: { code: string; users: User[] }) => {
              roomCode = res.code;
              users = res.users;
              feed = [];
              chrome.storage.session.set({ sr_room: roomCode, sr_name: currentUserName });
              toPopup({ type: "room-created", code: res.code, users: res.users });
              broadcastRoomState();
            },
          );
          break;
        }

        case "join-room": {
          currentUserName = msg.userName;
          const s = connectSocket();
          s.emit(
            "join-room",
            { code: msg.code, userName: msg.userName },
            (res: { success: true; users: User[] } | { error: string }) => {
              if ("error" in res) { toPopup({ type: "error", message: res.error }); return; }
              roomCode = msg.code;
              users = res.users;
              feed = [];
              chrome.storage.session.set({ sr_room: roomCode, sr_name: currentUserName });
              toPopup({ type: "room-joined", code: msg.code, users: res.users });
              broadcastRoomState();
            },
          );
          break;
        }

        case "leave-room":
          socket?.disconnect();
          socket = null;
          roomCode = null;
          users = [];
          feed = [];
          chrome.storage.session.remove(["sr_room", "sr_name"]);
          toPopup({ type: "left-room" });
          broadcastRoomState();
          break;

        case "send-chat":
          if (socket?.connected) socket.emit("chat", { text: msg.text });
          break;

        case "share-url":
          if (socket?.connected) socket.emit("share-url", { url: msg.url, title: msg.title });
          break;
      }
    });

    port.onDisconnect.addListener(() => { popupPort = null; });
  }

  // ── Content script port ─────────────────────────────────────────────────────
  else if (port.name === "content") {
    contentPorts.add(port);
    // Immediately send room state so widget renders (or hides) on page load / reconnect
    try { port.postMessage({ type: "room-state", roomCode, userCount: users.length } satisfies BackgroundToContent); } catch { /* ignore */ }

    port.onMessage.addListener((msg: ContentToBackground) => {
      switch (msg.type) {
        case "has-video":  videoPorts.add(port); break;
        case "no-video":   videoPorts.delete(port); break;
        case "video-play":
          if (socket?.connected && roomCode) socket.emit("play",  { currentTime: msg.currentTime });
          break;
        case "video-pause":
          if (socket?.connected && roomCode) socket.emit("pause", { currentTime: msg.currentTime });
          break;
        case "video-seek":
          if (socket?.connected && roomCode) socket.emit("seek",  { currentTime: msg.currentTime });
          break;
        case "share-url":
          if (socket?.connected) socket.emit("share-url", { url: msg.url, title: msg.title });
          break;
      }
    });

    port.onDisconnect.addListener(() => {
      contentPorts.delete(port);
      videoPorts.delete(port);
    });
  }
});

// ─── Restore state on service-worker wake-up ─────────────────────────────────
chrome.storage.session.get(["sr_room", "sr_name", "sr_feed"], (data: Record<string, unknown>) => {
  if (data.sr_room && data.sr_name) {
    roomCode = data.sr_room as string;
    currentUserName = data.sr_name as string;
    if (Array.isArray(data.sr_feed)) feed = data.sr_feed as FeedItem[];
    connectSocket();
  }
});
