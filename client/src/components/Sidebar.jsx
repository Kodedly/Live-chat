import { useState } from "react";
import Avatar from "./Avatar";

const STATUS_COLORS = {
  connected: "bg-green-500",
  connecting: "bg-amber-400",
  disconnected: "bg-red-500",
  error: "bg-red-500",
};

function formatListTime(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { day: "numeric", month: "short" });
}

export default function Sidebar({
  user,
  status,
  rooms,
  unread,
  activeRoom,
  onSelect,
  onCreate,
  onLogout,
  className = "",
}) {
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function handleCreate(e) {
    e.preventDefault();
    setError("");
    try {
      await onCreate(name);
      setName("");
    } catch (err) {
      setError(err.message);
    }
  }

  const visibleRooms = rooms.filter((r) =>
    r.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <aside className={`flex-col border-r border-slate-200 bg-white ${className}`}>
      {/* Header */}
      <div className="flex items-center gap-3 bg-slate-100 px-4 py-3">
        <Avatar name={user.username} />
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-slate-800 truncate">{user.username}</p>
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <span className={`inline-block w-2 h-2 rounded-full ${STATUS_COLORS[status]}`} />
            {status}
          </p>
        </div>
        <button
          onClick={onLogout}
          className="text-sm text-slate-600 hover:text-slate-900"
        >
          Log out
        </button>
      </div>

      {/* Search */}
      <div className="px-3 py-2 border-b border-slate-100">
        <input
          className="w-full rounded-lg bg-slate-100 px-3 py-2 text-sm outline-none"
          placeholder="Search rooms"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {/* Room list */}
      <div className="flex-1 overflow-y-auto">
        {visibleRooms.length === 0 && (
          <p className="p-4 text-sm text-slate-500">
            {rooms.length === 0 ? "No rooms yet. Create one below." : "No rooms match."}
          </p>
        )}

        {visibleRooms.map((room) => {
          const last = room.lastMessage;
          const count = unread[room.id] || 0;

          return (
            <button
              key={room.id}
              onClick={() => onSelect(room)}
              className={`w-full flex items-center gap-3 px-4 py-3 text-left border-b border-slate-100 hover:bg-slate-50 ${
                activeRoom?.id === room.id ? "bg-slate-100" : ""
              }`}
            >
              <Avatar name={room.name} size={48} />

              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-slate-800 truncate">{room.name}</span>
                  {last && (
                    <span
                      className={`text-xs shrink-0 ${
                        count > 0 ? "text-emerald-600 font-medium" : "text-slate-500"
                      }`}
                    >
                      {formatListTime(last.createdAt)}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-slate-500 truncate">
                    {last
                      ? `${last.username === user.username ? "You" : last.username}: ${last.content}`
                      : "No messages yet"}
                  </span>
                  {count > 0 && (
                    <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500 px-1.5 text-xs font-medium text-white">
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* New room */}
      <form onSubmit={handleCreate} className="border-t border-slate-200 p-3 space-y-2">
        <div className="flex gap-2">
          <input
            className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="New room name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button
            type="submit"
            className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700"
          >
            Create
          </button>
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </form>
    </aside>
  );
}