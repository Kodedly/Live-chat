import { useEffect, useRef, useState } from "react";
import { api } from "../lib/api";
import Avatar from "./Avatar";
import MessageBubble from "./MessageBubble";

function dayKey(value) {
  return new Date(value).toDateString();
}

function dayLabel(value) {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { day: "numeric", month: "long", year: "numeric" });
}

function typingLabel(names) {
  if (names.length === 1) return `${names[0]} is typing...`;
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing...`;
  return "Several people are typing...";
}

export default function ChatPane({ room, socket, token, user, status, onBack }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [typingUsers, setTypingUsers] = useState([]);
  const bottomRef = useRef(null);
  const typingTimers = useRef({}); // username -> timeout id
  const lastTypingSent = useRef(0);

  // The parent gives this component key={room.id}, so it starts fresh for every room
  useEffect(() => {
    if (!socket) return;
    let cancelled = false;
    const timers = typingTimers.current;

    function removeTyping(username) {
      clearTimeout(timers[username]);
      delete timers[username];
      setTypingUsers((prev) => prev.filter((u) => u !== username));
    }

    function handleNewMessage(msg) {
      if (msg.roomId !== room.id) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      removeTyping(msg.username); // they sent it, so they're no longer typing
    }

    function handleTyping({ roomId, username }) {
      if (roomId !== room.id || username === user.username) return;

      clearTimeout(timers[username]);
      setTypingUsers((prev) => (prev.includes(username) ? prev : [...prev, username]));
      // If we hear nothing more for 3 seconds, assume they stopped
      timers[username] = setTimeout(() => removeTyping(username), 3000);
    }

    // Join the room, then load history. Also runs again after a reconnect,
    // because the server forgets which rooms a socket was in when it drops.
    function joinAndLoad() {
      socket.emit("join_room", room.id, async (res) => {
        if (cancelled) return;
        if (!res.ok) {
          setError(res.message);
          setLoading(false);
          return;
        }

        try {
          const data = await api(`/rooms/${room.id}/messages`, { token });
          if (cancelled) return;

          // Merge history with any live messages that arrived while loading
          setMessages((prev) => {
            const byId = new Map();
            [...data.messages, ...prev].forEach((m) => byId.set(m.id, m));
            return [...byId.values()].sort((a, b) => a.id - b.id);
          });
          setError("");
        } catch (err) {
          if (!cancelled) setError(err.message);
        } finally {
          if (!cancelled) setLoading(false);
        }
      });
    }

    socket.on("new_message", handleNewMessage);
    socket.on("typing", handleTyping);
    socket.on("connect", joinAndLoad);
    if (socket.connected) joinAndLoad();

    return () => {
      cancelled = true;
      Object.values(timers).forEach(clearTimeout);
      socket.off("new_message", handleNewMessage);
      socket.off("typing", handleTyping);
      socket.off("connect", joinAndLoad);
    };
  }, [socket, room.id, token, user.username]);

  // Scroll to the newest message whenever the list changes
  useEffect(() => {
    bottomRef.current?.scrollIntoView();
  }, [messages]);

  function handleChange(e) {
    const value = e.target.value;
    setText(value);

    // Tell the room we're typing, at most once every 2 seconds
    const now = Date.now();
    if (socket && value && now - lastTypingSent.current > 2000) {
      lastTypingSent.current = now;
      socket.emit("typing", room.id);
    }
  }

  function handleSend(e) {
    e.preventDefault();
    const content = text.trim();
    if (!content || !socket) return;

    setError("");
    setText("");
    socket.emit("send_message", { roomId: room.id, text: content }, (res) => {
      if (!res.ok) {
        setError(res.message);
        setText(content); // give the text back so nothing is lost
      }
    });
  }

  return (
    <>
      {/* Header */}
      <div className="flex items-center gap-3 bg-slate-100 px-4 py-3">
        <button
          onClick={onBack}
          className="md:hidden text-xl text-slate-600"
          aria-label="Back to rooms"
        >
          ←
        </button>
        <Avatar name={room.name} />
        <div className="min-w-0">
          <p className="font-semibold text-slate-800 truncate">{room.name}</p>
          {typingUsers.length > 0 && (
            <p className="text-xs text-emerald-600">{typingLabel(typingUsers)}</p>
          )}
        </div>
      </div>

      {error && <p className="bg-red-100 px-4 py-2 text-sm text-red-700">{error}</p>}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-1">
        {loading && <p className="text-center text-sm text-slate-500">Loading messages...</p>}
        {!loading && messages.length === 0 && (
          <p className="text-center text-sm text-slate-500">
            No messages yet. Say hello!
          </p>
        )}

        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayKey(prev.createdAt) !== dayKey(m.createdAt);
          const showName = newDay || prev.username !== m.username;

          return (
            <div key={m.id} className={showName ? "pt-2" : ""}>
              {newDay && (
                <div className="flex justify-center py-2">
                  <span className="rounded-lg bg-white/80 px-3 py-1 text-xs text-slate-600 shadow-sm">
                    {dayLabel(m.createdAt)}
                  </span>
                </div>
              )}
              <MessageBubble
                message={m}
                own={m.username === user.username}
                showName={showName}
              />
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {/* Input bar */}
      <form onSubmit={handleSend} className="flex items-center gap-2 bg-slate-100 px-3 py-2">
        <input
          className="flex-1 rounded-full bg-white px-4 py-2 outline-none"
          placeholder={status === "connected" ? "Type a message" : "Connecting..."}
          value={text}
          onChange={handleChange}
          maxLength={500}
          disabled={status !== "connected"}
        />
        <button
          type="submit"
          disabled={status !== "connected" || !text.trim()}
          className="rounded-full bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </>
  );
}