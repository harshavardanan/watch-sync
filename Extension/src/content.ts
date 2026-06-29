import type { BackgroundToContent, ContentToBackground } from "./types";

// ─── Video sync state (declared early so connectToBackground can reference it) ──
let currentVideo: HTMLVideoElement | null = null;
let isSyncing = false;
let seekDebounceTimer: ReturnType<typeof setTimeout> | null = null;

// ─── Background port (auto-reconnects if service worker restarts) ─────────────
let port: chrome.runtime.Port;

function toBackground(msg: ContentToBackground) {
  try { port.postMessage(msg); } catch { /* port not ready yet */ }
}

function onBackgroundMessage(msg: BackgroundToContent) {
  switch (msg.type) {
    case "sync-play":  applyPlay(msg.currentTime); break;
    case "sync-pause": applyPause(msg.currentTime); break;
    case "sync-seek":  applySeek(msg.currentTime); break;
    case "room-state":
      updateWidget(msg.roomCode, msg.userCount);
      break;
  }
}

function connectToBackground() {
  try {
    port = chrome.runtime.connect({ name: "content" });
    port.onMessage.addListener(onBackgroundMessage);
    port.onDisconnect.addListener(() => {
      // Service worker restarted — reconnect, which will re-receive the room state
      setTimeout(connectToBackground, 500);
    });
    // Re-announce video presence after reconnect so background updates videoPorts
    if (currentVideo) toBackground({ type: "has-video" });
  } catch {
    setTimeout(connectToBackground, 1000);
  }
}

connectToBackground();

// ─── Floating widget ──────────────────────────────────────────────────────────
let widgetHost: HTMLElement | null = null;
let panelOpen = false;

const WIDGET_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }

  #widget {
    position: fixed; bottom: 20px; right: 20px; z-index: 2147483647;
    display: flex; flex-direction: column; align-items: flex-end; gap: 8px;
  }

  #panel {
    background: #111118; border: 1px solid #222230; border-radius: 16px;
    padding: 14px; width: 220px; box-shadow: 0 8px 32px rgba(0,0,0,0.6);
    display: none; flex-direction: column; gap: 10px;
  }
  #panel.open { display: flex; }

  .panel-header { display: flex; align-items: center; gap: 6px; }
  .panel-title { color: #fff; font-size: 13px; font-weight: 700; flex: 1; }
  .close-btn {
    background: none; border: none; cursor: pointer; color: #475569; padding: 2px;
    display: flex; align-items: center; justify-content: center; border-radius: 6px;
  }
  .close-btn:hover { color: #fff; background: #1a1a24; }

  .room-code-row {
    display: flex; align-items: center; gap: 6px;
    background: #0a0a0f; border: 1px solid #222230; border-radius: 10px; padding: 7px 10px;
  }
  .code-label { color: #64748b; font-size: 10px; text-transform: uppercase; letter-spacing: .05em; }
  .code-value { color: #7c6fff; font-size: 14px; font-weight: 700; font-family: monospace; letter-spacing: .12em; flex: 1; }
  .copy-btn {
    background: none; border: none; cursor: pointer; color: #64748b; padding: 2px;
    display: flex; align-items: center; justify-content: center; border-radius: 4px;
  }
  .copy-btn:hover { color: #7c6fff; }

  .people-row { display: flex; align-items: center; gap: 6px; color: #94a3b8; font-size: 11px; }
  .people-dot { width: 6px; height: 6px; border-radius: 50%; background: #4ade80; }

  .share-btn {
    width: 100%; background: #1a1a24; border: 1px solid #222230; border-radius: 10px;
    color: #e2e2f0; font-size: 11px; font-weight: 500; padding: 8px 10px; cursor: pointer;
    display: flex; align-items: center; gap: 6px;
  }
  .share-btn:hover { background: #222230; border-color: #7c6fff; }
  .share-btn svg { color: #7c6fff; flex-shrink: 0; }

  #fab {
    width: 44px; height: 44px; border-radius: 50%;
    background: #7c6fff; border: none; cursor: pointer;
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 4px 16px rgba(124,111,255,0.5);
    position: relative;
  }
  #fab:hover { transform: scale(1.08); box-shadow: 0 6px 20px rgba(124,111,255,0.7); }

  .fab-badge {
    position: absolute; top: -2px; right: -2px;
    width: 14px; height: 14px; border-radius: 50%;
    background: #4ade80; border: 2px solid #0a0a0f;
    font-size: 8px; color: #000; font-weight: 700;
    display: flex; align-items: center; justify-content: center;
  }

  .copied-toast {
    position: absolute; bottom: 52px; right: 0;
    background: #4ade80; color: #000; font-size: 10px; font-weight: 600;
    padding: 4px 10px; border-radius: 8px; pointer-events: none;
    opacity: 0; transition: opacity .2s;
  }
  .copied-toast.show { opacity: 1; }
`;

const SHARE_ICON = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/></svg>`;

function buildWidget(roomCode: string, userCount: number) {
  widgetHost = document.createElement("div");
  widgetHost.id = "syncroom-host";
  const shadow = widgetHost.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>${WIDGET_CSS}</style>
    <div id="widget">
      <div id="panel">
        <div class="panel-header">
          <svg width="18" height="18" viewBox="0 0 36 36" fill="none"><path d="M14 12l10 6-10 6V12z" fill="#7c6fff"/></svg>
          <span class="panel-title">SyncRoom</span>
          <button class="close-btn" id="btn-close">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="room-code-row">
          <div style="flex:1">
            <div class="code-label">Room code</div>
            <div class="code-value" id="code-display">${roomCode}</div>
          </div>
          <button class="copy-btn" id="btn-copy">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>
          </button>
        </div>
        <div class="people-row">
          <div class="people-dot"></div>
          <span id="people-label">${userCount} watching</span>
        </div>
        <button class="share-btn" id="btn-share">${SHARE_ICON}Share this page</button>
      </div>

      <div style="position:relative">
        <div class="copied-toast" id="toast">Copied!</div>
        <button id="fab" title="SyncRoom">
          <svg width="20" height="20" viewBox="0 0 36 36" fill="none">
            <path d="M14 12l10 6-10 6V12z" fill="#fff"/>
            <circle cx="26" cy="12" r="3" fill="rgba(255,255,255,0.7)"/>
            <circle cx="10" cy="24" r="3" fill="rgba(255,255,255,0.7)"/>
          </svg>
          <div class="fab-badge" id="badge">${userCount}</div>
        </button>
      </div>
    </div>
  `;

  document.documentElement.appendChild(widgetHost);

  const fab      = shadow.getElementById("fab")!;
  const panel    = shadow.getElementById("panel")!;
  const btnClose = shadow.getElementById("btn-close")!;
  const btnCopy  = shadow.getElementById("btn-copy")!;
  const btnShare = shadow.getElementById("btn-share")!;
  const toast    = shadow.getElementById("toast")!;

  fab.addEventListener("click", () => {
    panelOpen = !panelOpen;
    panel.classList.toggle("open", panelOpen);
  });
  btnClose.addEventListener("click", () => {
    panelOpen = false;
    panel.classList.remove("open");
  });
  btnCopy.addEventListener("click", () => {
    navigator.clipboard.writeText(roomCode).then(() => {
      toast.classList.add("show");
      setTimeout(() => toast.classList.remove("show"), 1500);
    });
  });
  btnShare.addEventListener("click", () => {
    toBackground({ type: "share-url", url: location.href, title: document.title });
    btnShare.textContent = "Shared!";
    setTimeout(() => { btnShare.innerHTML = `${SHARE_ICON}Share this page`; }, 1500);
  });
}

function updateWidget(roomCode: string | null, userCount: number) {
  if (!roomCode) {
    widgetHost?.remove();
    widgetHost = null;
    panelOpen = false;
    return;
  }
  if (!widgetHost) {
    buildWidget(roomCode, userCount);
    return;
  }
  const shadow = widgetHost.shadowRoot!;
  const badge       = shadow.getElementById("badge");
  const peopleLabel = shadow.getElementById("people-label");
  const codeDisplay = shadow.getElementById("code-display");
  if (badge) badge.textContent = String(userCount);
  if (peopleLabel) peopleLabel.textContent = `${userCount} watching`;
  if (codeDisplay) codeDisplay.textContent = roomCode;
}

// ─── Video sync ───────────────────────────────────────────────────────────────
function applyPlay(currentTime: number) {
  if (!currentVideo) return;
  isSyncing = true;
  currentVideo.currentTime = currentTime;
  currentVideo.play().catch(() => {}).finally(() => { setTimeout(() => { isSyncing = false; }, 400); });
}

function applyPause(currentTime: number) {
  if (!currentVideo) return;
  isSyncing = true;
  currentVideo.currentTime = currentTime;
  currentVideo.pause();
  setTimeout(() => { isSyncing = false; }, 400);
}

function applySeek(currentTime: number) {
  if (!currentVideo) return;
  isSyncing = true;
  currentVideo.currentTime = currentTime;
  setTimeout(() => { isSyncing = false; }, 400);
}

// ─── Video event listeners ────────────────────────────────────────────────────
function attachListeners(video: HTMLVideoElement) {
  video.addEventListener("play", () => {
    if (isSyncing) return;
    toBackground({ type: "video-play", currentTime: video.currentTime });
  });
  video.addEventListener("pause", () => {
    if (isSyncing) return;
    toBackground({ type: "video-pause", currentTime: video.currentTime });
  });
  video.addEventListener("seeked", () => {
    if (isSyncing) return;
    if (seekDebounceTimer) clearTimeout(seekDebounceTimer);
    seekDebounceTimer = setTimeout(() => {
      toBackground({ type: "video-seek", currentTime: video.currentTime });
    }, 250);
  });
}

// ─── Video detection ──────────────────────────────────────────────────────────
function onVideoFound(video: HTMLVideoElement) {
  if (currentVideo === video) return;
  currentVideo = video;
  attachListeners(video);
  toBackground({ type: "has-video" });
}

function scanForVideo() {
  const video = document.querySelector<HTMLVideoElement>("video");
  if (video) { onVideoFound(video); return true; }
  return false;
}

if (!scanForVideo()) {
  const observer = new MutationObserver(() => {
    if (scanForVideo()) observer.disconnect();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

document.addEventListener("play", (e) => {
  const target = e.target as HTMLVideoElement;
  if (target && target.tagName === "VIDEO" && target !== currentVideo) {
    onVideoFound(target);
  }
}, true);
