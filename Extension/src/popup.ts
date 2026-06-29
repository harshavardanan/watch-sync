import type { BackgroundToPopup, PopupToBackground, User, ChatMessage, SharedUrl, FeedItem } from "./types";

// ─── Background port ──────────────────────────────────────────────────────────
const port = chrome.runtime.connect({ name: "popup" });

function toBackground(msg: PopupToBackground) {
  port.postMessage(msg);
}

// ─── State ────────────────────────────────────────────────────────────────────
let mySocketId = "";
let roomUsers: User[] = [];
let chatMessages: ChatMessage[] = [];
let socketConnected = false;

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const screenLogin = document.getElementById("screen-login")!;
const screenRoom  = document.getElementById("screen-room")!;

const inputName  = document.getElementById("input-name") as HTMLInputElement;
const inputCode  = document.getElementById("input-code") as HTMLInputElement;
const btnCreate  = document.getElementById("btn-create")!;
const btnJoin    = document.getElementById("btn-join")!;
const loginError = document.getElementById("login-error")!;

const connDot     = document.getElementById("conn-dot")!;
const connLabel   = document.getElementById("conn-label")!;
const codeDisplay = document.getElementById("room-code-display")!;
const btnCopy     = document.getElementById("btn-copy-code")!;
const btnLeave    = document.getElementById("btn-leave")!;
const userCount   = document.getElementById("user-count")!;

const tabChat     = document.getElementById("tab-chat")!;
const tabUsers    = document.getElementById("tab-users")!;
const panelChat   = document.getElementById("panel-chat")!;
const panelUsers  = document.getElementById("panel-users")!;

const chatMessages$ = document.getElementById("chat-messages")!;
const btnShareUrl   = document.getElementById("btn-share-url")!;
const chatInput     = document.getElementById("chat-input") as HTMLInputElement;
const btnSendChat   = document.getElementById("btn-send-chat")!;
const userList$     = document.getElementById("user-list")!;

// ─── Screen switching ─────────────────────────────────────────────────────────
function showLogin() {
  screenLogin.classList.remove("hidden");
  screenRoom.classList.add("hidden");
  screenRoom.classList.remove("flex");
}
function showRoom(code: string) {
  screenLogin.classList.add("hidden");
  screenRoom.classList.remove("hidden");
  screenRoom.classList.add("flex");
  codeDisplay.textContent = code;
}

// ─── Connection indicator ─────────────────────────────────────────────────────
function updateConnDot(connected: boolean) {
  socketConnected = connected;
  connDot.className = `w-1.5 h-1.5 rounded-full ${connected ? "bg-emerald-400" : "bg-slate-600"}`;
  connLabel.textContent = connected ? "connected" : "disconnected";
}

// ─── Error display ────────────────────────────────────────────────────────────
function showError(msg: string) {
  loginError.textContent = msg;
  loginError.classList.remove("hidden");
  setTimeout(() => loginError.classList.add("hidden"), 3000);
}

// ─── User list rendering ──────────────────────────────────────────────────────
const COLORS = ["bg-purple-500","bg-blue-500","bg-emerald-500","bg-rose-500","bg-amber-500","bg-cyan-500","bg-fuchsia-500","bg-teal-500"];
function avatarColor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) & 0xffffffff;
  return COLORS[Math.abs(h) % COLORS.length];
}

function renderUsers(users: User[]) {
  roomUsers = users;
  userCount.textContent = String(users.length);
  userList$.innerHTML = users.map((u) => `
    <li class="flex items-center gap-2.5">
      <div class="w-7 h-7 rounded-full ${avatarColor(u.id)} flex items-center justify-center text-white text-xs font-bold shrink-0">
        ${u.name.slice(0, 2).toUpperCase()}
      </div>
      <span class="text-slate-300 truncate">${escHtml(u.name)}</span>
      ${u.id === mySocketId ? '<span class="ml-auto text-xs text-slate-600">you</span>' : ""}
    </li>
  `).join("");
}

// ─── Chat rendering ───────────────────────────────────────────────────────────
function escHtml(s: string) {
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}

function formatTime(ts: number) {
  return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function appendMessage(msg: ChatMessage) {
  chatMessages.push(msg);
  const isMe = msg.userId === mySocketId;
  const el = document.createElement("div");
  el.className = `flex flex-col ${isMe ? "items-end" : "items-start"}`;
  el.innerHTML = `
    <div class="flex items-center gap-1.5 mb-0.5">
      ${!isMe ? `<span class="text-xs font-medium text-slate-400">${escHtml(msg.userName)}</span>` : ""}
      <span class="text-[10px] text-slate-600">${formatTime(msg.timestamp)}</span>
    </div>
    <div class="max-w-[90%] px-3 py-1.5 rounded-2xl text-xs leading-snug break-words ${
      isMe ? "bg-[#7c6fff] text-white rounded-tr-sm" : "bg-[#1a1a24] text-slate-200 rounded-tl-sm"
    }">
      ${escHtml(msg.text)}
    </div>
  `;
  chatMessages$.appendChild(el);
  chatMessages$.scrollTop = chatMessages$.scrollHeight;
}

function appendUrlCard(msg: SharedUrl) {
  const isMe = msg.userId === mySocketId;
  const el = document.createElement("div");
  el.className = "flex flex-col items-start";
  const hostname = (() => { try { return new URL(msg.url).hostname; } catch { return msg.url; } })();
  el.innerHTML = `
    <div class="flex items-center gap-1.5 mb-1">
      <span class="text-xs font-medium text-slate-400">${isMe ? "You" : escHtml(msg.userName)}</span>
      <span class="text-[10px] text-slate-600">shared a link · ${formatTime(msg.timestamp)}</span>
    </div>
    <div class="w-full bg-[#1a1a24] border border-[#222230] rounded-xl p-2.5 flex items-start gap-2.5">
      <div class="w-7 h-7 rounded-lg bg-[#222230] flex items-center justify-center shrink-0 mt-0.5">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#7c6fff" stroke-width="2">
          <path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71"/>
          <path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71"/>
        </svg>
      </div>
      <div class="flex-1 min-w-0">
        <p class="text-xs font-medium text-white truncate">${escHtml(msg.title || hostname)}</p>
        <p class="text-[10px] text-slate-500 truncate">${escHtml(hostname)}</p>
      </div>
      <button class="open-url-btn shrink-0 text-[10px] bg-[#7c6fff] hover:bg-[#9b8fff] text-white px-2 py-1 rounded-lg transition-colors" data-url="${escHtml(msg.url)}">
        Open
      </button>
    </div>
  `;
  el.querySelector(".open-url-btn")?.addEventListener("click", (e) => {
    const url = (e.currentTarget as HTMLElement).dataset.url ?? "";
    chrome.tabs.create({ url });
  });
  chatMessages$.appendChild(el);
  chatMessages$.scrollTop = chatMessages$.scrollHeight;
}

// ─── Tabs ─────────────────────────────────────────────────────────────────────
function setTab(tab: "chat" | "users") {
  const isChat = tab === "chat";
  panelChat.classList.toggle("hidden", !isChat);
  panelChat.classList.toggle("flex", isChat);
  panelUsers.classList.toggle("hidden", isChat);
  tabChat.className  = `flex-1 py-2 text-xs font-medium transition-colors border-b-2 ${isChat ? "text-white border-[#7c6fff]" : "text-slate-500 border-transparent"}`;
  tabUsers.className = `flex-1 py-2 text-xs font-medium transition-colors border-b-2 ${!isChat ? "text-white border-[#7c6fff]" : "text-slate-500 border-transparent"}`;
}

tabChat.addEventListener("click",  () => setTab("chat"));
tabUsers.addEventListener("click", () => setTab("users"));

// ─── Sending chat ─────────────────────────────────────────────────────────────
function sendChat() {
  const text = chatInput.value.trim();
  if (!text) return;
  chatInput.value = "";
  toBackground({ type: "send-chat", text });
}

btnSendChat.addEventListener("click", sendChat);
chatInput.addEventListener("keydown", (e) => { if (e.key === "Enter") sendChat(); });

// ─── Share current page ───────────────────────────────────────────────────────
btnShareUrl.addEventListener("click", () => {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    if (!tab?.url || tab.url.startsWith("chrome://")) return;
    toBackground({ type: "share-url", url: tab.url, title: tab.title ?? tab.url });
  });
});

// ─── Create / Join room ───────────────────────────────────────────────────────
btnCreate.addEventListener("click", () => {
  const name = inputName.value.trim();
  if (!name) return showError("Enter your name");
  (btnCreate as HTMLButtonElement).disabled = true;
  btnCreate.textContent = "Creating...";
  toBackground({ type: "create-room", userName: name });
});

btnJoin.addEventListener("click", () => {
  const name = inputName.value.trim();
  const code = inputCode.value.trim();
  if (!name) return showError("Enter your name");
  if (!code || code.length !== 6) return showError("Enter a 6-digit code");
  (btnJoin as HTMLButtonElement).disabled = true;
  btnJoin.textContent = "Joining...";
  toBackground({ type: "join-room", userName: name, code });
});

inputCode.addEventListener("input", () => {
  inputCode.value = inputCode.value.replace(/\D/g, "");
});

[inputName, inputCode].forEach(el => el.addEventListener("keydown", e => {
  if (e.key === "Enter") btnJoin.click();
}));

// ─── Leave ────────────────────────────────────────────────────────────────────
btnLeave.addEventListener("click", () => {
  toBackground({ type: "leave-room" });
  chatMessages.length = 0;
  chatMessages$.innerHTML = "";
  userList$.innerHTML = "";
  showLogin();
  resetLoginButtons();
});

function resetLoginButtons() {
  (btnCreate as HTMLButtonElement).disabled = false;
  btnCreate.textContent = "Create Room";
  (btnJoin as HTMLButtonElement).disabled = false;
  btnJoin.textContent = "Join";
}

// ─── Copy room code ───────────────────────────────────────────────────────────
btnCopy.addEventListener("click", () => {
  const code = codeDisplay.textContent ?? "";
  navigator.clipboard.writeText(code).then(() => {
    const prev = codeDisplay.textContent;
    codeDisplay.textContent = "copied!";
    codeDisplay.classList.add("text-emerald-400");
    setTimeout(() => {
      codeDisplay.textContent = prev;
      codeDisplay.classList.remove("text-emerald-400");
    }, 1500);
  });
});

// ─── Messages from background ─────────────────────────────────────────────────
port.onMessage.addListener((msg: BackgroundToPopup) => {
  switch (msg.type) {
    case "state":
      updateConnDot(msg.socketConnected);
      if (msg.roomCode) {
        showRoom(msg.roomCode);
        renderUsers(msg.users);
        // Restore chat history
        chatMessages$.innerHTML = "";
        chatMessages.length = 0;
        for (const item of (msg.feed ?? [])) {
          if (item.kind === "chat") appendMessage(item.data);
          else appendUrlCard(item.data);
        }
      } else {
        showLogin();
        resetLoginButtons();
      }
      break;

    case "room-created":
    case "room-joined":
      chatMessages.length = 0;
      chatMessages$.innerHTML = "";
      showRoom(msg.code);
      renderUsers(msg.users);
      updateConnDot(true);
      resetLoginButtons();
      break;

    case "left-room":
      showLogin();
      resetLoginButtons();
      updateConnDot(false);
      break;

    case "user-joined":
    case "user-left":
      renderUsers(msg.users);
      break;

    case "chat-message":
      appendMessage(msg.msg);
      break;

    case "url-shared":
      appendUrlCard(msg.msg);
      break;

    case "socket-connected":
      updateConnDot(true);
      break;

    case "socket-disconnected":
      updateConnDot(false);
      break;

    case "error":
      showError(msg.message);
      resetLoginButtons();
      break;
  }
});

// ─── Init ─────────────────────────────────────────────────────────────────────
toBackground({ type: "get-state" });
