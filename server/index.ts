import { createServer } from "http";
import { Server } from "socket.io";

interface User { id: string; name: string; }

interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  timestamp: number;
}

interface SharedUrl {
  id: string;
  userId: string;
  userName: string;
  url: string;
  title: string;
  timestamp: number;
}

interface Room {
  code: string;
  users: User[];
  videoUrl: string;
  playing: boolean;
  currentTime: number;
  lastUpdated: number;
}

const rooms = new Map<string, Room>();

function generateCode(): string {
  let code: string;
  do { code = Math.floor(100000 + Math.random() * 900000).toString(); } while (rooms.has(code));
  return code;
}

const httpServer = createServer((_, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("SyncRoom server OK");
});

const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

io.on("connection", (socket) => {
  let roomCode: string | null = null;
  let currentUser: User | null = null;

  socket.on("create-room", (
    { userName }: { userName: string },
    cb: (res: { code: string; users: User[] }) => void
  ) => {
    const code = generateCode();
    currentUser = { id: socket.id, name: userName };
    const room: Room = { code, users: [currentUser], videoUrl: "", playing: false, currentTime: 0, lastUpdated: Date.now() };
    rooms.set(code, room);
    roomCode = code;
    socket.join(code);
    cb({ code, users: room.users });
  });

  socket.on("join-room", (
    { code, userName }: { code: string; userName: string },
    cb: (res: { success: true; room: Room; users: User[] } | { error: string }) => void
  ) => {
    const room = rooms.get(code);
    if (!room) return cb({ error: "Room not found" });

    if (!room.users.find((u) => u.id === socket.id)) {
      currentUser = { id: socket.id, name: userName };
      room.users.push(currentUser);
      socket.to(code).emit("user-joined", currentUser);
    } else {
      currentUser = room.users.find((u) => u.id === socket.id) ?? null;
    }
    roomCode = code;
    socket.join(code);
    cb({ success: true, room, users: room.users });
  });

  socket.on("rejoin-room", (
    { code, userName }: { code: string; userName: string },
    cb: (res: { success: boolean; users: User[] }) => void
  ) => {
    const room = rooms.get(code);
    if (!room) return cb({ success: false, users: [] });

    if (!room.users.find((u) => u.id === socket.id)) {
      currentUser = { id: socket.id, name: userName };
      room.users.push(currentUser);
      socket.to(code).emit("user-joined", currentUser);
    } else {
      currentUser = room.users.find((u) => u.id === socket.id) ?? null;
    }
    roomCode = code;
    socket.join(code);
    cb({ success: true, users: room.users });
  });

  socket.on("get-room", (
    { code }: { code: string },
    cb: (res: { room: Room } | { error: string }) => void
  ) => {
    const room = rooms.get(code);
    if (!room) return cb({ error: "Room not found" });
    cb({ room });
  });

  socket.on("set-video", ({ url }: { url: string }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    room.videoUrl = url;
    room.playing = false;
    room.currentTime = 0;
    room.lastUpdated = Date.now();
    io.to(roomCode).emit("video-changed", { url });
  });

  socket.on("play", ({ currentTime }: { currentTime: number }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    room.playing = true;
    room.currentTime = currentTime;
    room.lastUpdated = Date.now();
    socket.to(roomCode).emit("play", { currentTime });
  });

  socket.on("pause", ({ currentTime }: { currentTime: number }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    room.playing = false;
    room.currentTime = currentTime;
    room.lastUpdated = Date.now();
    socket.to(roomCode).emit("pause", { currentTime });
  });

  socket.on("seek", ({ currentTime }: { currentTime: number }) => {
    if (!roomCode) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    room.currentTime = currentTime;
    room.lastUpdated = Date.now();
    socket.to(roomCode).emit("seek", { currentTime });
  });

  socket.on("share-url", ({ url, title }: { url: string; title: string }) => {
    if (!roomCode || !currentUser) return;
    const msg: SharedUrl = {
      id: `${Date.now()}-${socket.id}`,
      userId: socket.id,
      userName: currentUser.name,
      url,
      title,
      timestamp: Date.now(),
    };
    io.to(roomCode).emit("url-shared", msg);
  });

  socket.on("chat", ({ text }: { text: string }) => {
    if (!roomCode || !currentUser) return;
    const msg: ChatMessage = {
      id: `${Date.now()}-${socket.id}`,
      userId: socket.id,
      userName: currentUser.name,
      text,
      timestamp: Date.now(),
    };
    io.to(roomCode).emit("chat", msg);
  });

  socket.on("disconnect", () => {
    if (!roomCode || !currentUser) return;
    const room = rooms.get(roomCode);
    if (!room) return;
    room.users = room.users.filter((u) => u.id !== socket.id);
    socket.to(roomCode).emit("user-left", currentUser);
    if (room.users.length === 0) rooms.delete(roomCode);
  });
});

const PORT = parseInt(process.env.PORT ?? "3001", 10);
httpServer.listen(PORT, () => console.log(`SyncRoom server listening on :${PORT}`));
