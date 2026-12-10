import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import pool from "./db.js";
import authRoutes from "./routes/auth.js";
import roomRoutes from "./routes/rooms.js";
import { requireAuth } from "./middleware/auth.js";

dotenv.config();
if (!process.env.JWT_SECRET || !process.env.DATABASE_URL) {
  console.error("Missing JWT_SECRET or DATABASE_URL in environment");
  process.exit(1);
}

// Comma-separated list of frontend addresses allowed to talk to this server
const allowedOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim());

const app = express();

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

app.use("/api/auth", authRoutes);
app.use("/api/rooms", roomRoutes);

app.get("/api/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.get("/health", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS time");
    res.json({ status: "ok", dbTime: result.rows[0].time });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: "error", message: "Database not reachable" });
  }
});

const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: { origin: allowedOrigins },
});

// Only logged-in users can connect
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;

  if (!token) {
    return next(new Error("Authentication required"));
  }

  try {
    socket.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new Error("Invalid or expired token"));
  }
});

// Socket.io rooms are just named groups; we prefix ours so they're easy to spot
const roomName = (id) => `room:${id}`;

// Callbacks are optional on the client, so make sure we only call real functions
const reply = (ack, payload) => {
  if (typeof ack === "function") ack(payload);
};

io.on("connection", (socket) => {
  console.log("connected:", socket.user.username);

  // Everyone joins the lobby so room lists can show previews and unread counts
  socket.join("lobby");

  socket.on("join_room", async (roomId, ack) => {
    try {
      if (!Number.isInteger(roomId)) {
        return reply(ack, { ok: false, message: "Invalid room" });
      }

      const room = await pool.query("SELECT id FROM rooms WHERE id = $1", [roomId]);
      if (room.rows.length === 0) {
        return reply(ack, { ok: false, message: "Room not found" });
      }

      // Leave any chat room we're already in (but never the lobby)
      for (const r of socket.rooms) {
        if (r !== socket.id && r.startsWith("room:")) socket.leave(r);
      }

      socket.join(roomName(roomId));
      reply(ack, { ok: true });
    } catch (err) {
      console.error(err);
      reply(ack, { ok: false, message: "Server error" });
    }
  });

  socket.on("send_message", async (payload, ack) => {
    try {
      const roomId = payload?.roomId;
      const text = typeof payload?.text === "string" ? payload.text.trim() : "";

      if (!Number.isInteger(roomId) || !text || text.length > 500) {
        return reply(ack, { ok: false, message: "Invalid message" });
      }

      // You can only post in a room you've joined
      if (!socket.rooms.has(roomName(roomId))) {
        return reply(ack, { ok: false, message: "Join the room first" });
      }

      // The user id comes from the verified token, never from the client
      const result = await pool.query(
        `INSERT INTO messages (room_id, user_id, content)
         VALUES ($1, $2, $3)
         RETURNING id, created_at AS "createdAt"`,
        [roomId, socket.user.id, text]
      );

      const message = {
        id: result.rows[0].id,
        roomId,
        username: socket.user.username,
        content: text,
        createdAt: result.rows[0].createdAt,
      };

      io.to(roomName(roomId)).emit("new_message", message);
      io.to("lobby").emit("room_activity", message);

      reply(ack, { ok: true });
    } catch (err) {
      console.error(err);
      reply(ack, { ok: false, message: "Could not send message" });
    }
  });

    socket.on("typing", (roomId) => {
    // Only forward typing events for rooms this socket has actually joined
    if (!Number.isInteger(roomId) || !socket.rooms.has(roomName(roomId))) return;

    socket.to(roomName(roomId)).emit("typing", {
      roomId,
      username: socket.user.username,
    });
  });

  socket.on("disconnect", () => {
    console.log("disconnected:", socket.user.username);
  });
});
if (process.env.NODE_ENV !== "test") {
  const PORT = process.env.PORT || 5000;
  httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
}

// Exported so the tests can start and stop the server themselves
export { httpServer, io };