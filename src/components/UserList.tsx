"use client";

import { User } from "@/types";

interface Props {
  users: User[];
  currentUserId: string;
}

function initials(name: string) {
  return name.slice(0, 2).toUpperCase();
}

const COLORS = [
  "bg-purple-500", "bg-blue-500", "bg-emerald-500", "bg-rose-500",
  "bg-amber-500", "bg-cyan-500", "bg-fuchsia-500", "bg-teal-500",
];

function avatarColor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) & 0xffffffff;
  return COLORS[Math.abs(h) % COLORS.length];
}

export default function UserList({ users, currentUserId }: Props) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
        In Room · {users.length}
      </p>
      <ul className="space-y-2">
        {users.map((u) => (
          <li key={u.id} className="flex items-center gap-2.5">
            <div className={`w-7 h-7 rounded-full ${avatarColor(u.id)} flex items-center justify-center text-white text-xs font-bold shrink-0`}>
              {initials(u.name)}
            </div>
            <span className="text-sm text-slate-300 truncate">{u.name}</span>
            {u.id === currentUserId && (
              <span className="ml-auto text-xs text-slate-600 shrink-0">you</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
