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

export interface RoomState {
  code: string;
  users: User[];
  videoUrl: string;
  playing: boolean;
  currentTime: number;
  lastUpdated: number;
}
