import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../hooks/useSocket";
import { api } from "../lib/api";
import Sidebar from "./Sidebar";
import ChatPane from "./ChatPane";

export default function ChatApp() {
  const { session, logout } = useAuth();
  const { token, user } = session;
  const { socket, status } = useSocket(token, logout);

  const [rooms, setRooms] = useState([]);
  const [unread, setUnread] = useState({}); // { roomId: count }
  const [activeRoom, setActiveRoom] = useState(null);
  const [loadError, setLoadError] = useState("");

  // Load rooms once connected, and again after every reconnect to catch up on anything missed
  useEffect(() => {
    if (!socket) return;
    let cancelled = false;

    function loadRooms() {
      api("/rooms", { token })
        .then((data) => {
          if (!cancelled) {
            setRooms(data.rooms);
            setLoadError("");
          }
        })
        .catch((err) => {
          if (cancelled) return;
          if (err.message === "Invalid or expired token") logout();
          else setLoadError(err.message);
        });
    }

    socket.on("connect", loadRooms);
    if (socket.connected) loadRooms();

    return () => {
      cancelled = true;
      socket.off("connect", loadRooms);
    };
  }, [socket, token, logout]);

  // Update previews and unread badges from lobby announcements
  const activeRoomId = activeRoom?.id;
  useEffect(() => {
    if (!socket) return;

    function handleActivity(msg) {
      setRooms((prev) =>
        prev.map((r) =>
          r.id === msg.roomId
            ? {
                ...r,
                lastMessage: {
                  username: msg.username,
                  content: msg.content,
                  createdAt: msg.createdAt,
                },
              }
            : r
        )
      );

      // Count it as unread only if it's someone else's message in a room we're not viewing
      if (msg.roomId !== activeRoomId && msg.username !== user.username) {
        setUnread((prev) => ({ ...prev, [msg.roomId]: (prev[msg.roomId] || 0) + 1 }));
      }
    }

    socket.on("room_activity", handleActivity);
    return () => {
      socket.off("room_activity", handleActivity);
    };
  }, [socket, activeRoomId, user.username]);

  // Most recent activity first, like a real chat list
  const sortedRooms = useMemo(() => {
    const activityTime = (r) => new Date(r.lastMessage?.createdAt ?? r.createdAt).getTime();
    return [...rooms].sort((a, b) => activityTime(b) - activityTime(a));
  }, [rooms]);

  function selectRoom(room) {
    setActiveRoom(room);
    setUnread((prev) => ({ ...prev, [room.id]: 0 }));
  }

  async function createRoom(name) {
    const data = await api("/rooms", {
      token,
      method: "POST",
      body: JSON.stringify({ name }),
    });
    setRooms((prev) => [...prev, data.room]);
    setActiveRoom(data.room);
  }

  return (
    <div className="h-dvh flex bg-white">
      <Sidebar
        className={`${activeRoom ? "hidden md:flex" : "flex"} w-full md:w-96`}
        user={user}
        status={status}
        rooms={sortedRooms}
        unread={unread}
        activeRoom={activeRoom}
        onSelect={selectRoom}
        onCreate={createRoom}
        onLogout={logout}
      />

      <section
        className={`${activeRoom ? "flex" : "hidden md:flex"} flex-1 flex-col bg-[#efeae2] min-w-0`}
      >
        {loadError && (
          <p className="bg-red-100 px-4 py-2 text-sm text-red-700">{loadError}</p>
        )}

        {!activeRoom ? (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-2">
            <span className="text-5xl">💬</span>
            <p className="text-lg">Select a room to start chatting</p>
          </div>
        ) : (
          <ChatPane
            key={activeRoom.id}
            room={activeRoom}
            socket={socket}
            token={token}
            user={user}
            status={status}
            onBack={() => setActiveRoom(null)}
          />
        )}
      </section>
    </div>
  );
}