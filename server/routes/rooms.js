import express from "express";
import pool from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// Every route in this file requires a logged-in user
router.use(requireAuth);

// GET /api/rooms - list all rooms, each with its last message (if any)
router.get("/", async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT r.id, r.name, r.created_at AS "createdAt",
              lm.content AS "lastContent",
              lm.username AS "lastUsername",
              lm.created_at AS "lastAt"
       FROM rooms r
       LEFT JOIN LATERAL (
         SELECT m.content, u.username, m.created_at
         FROM messages m
         JOIN users u ON u.id = m.user_id
         WHERE m.room_id = r.id
         ORDER BY m.created_at DESC, m.id DESC
         LIMIT 1
       ) lm ON true
       ORDER BY r.name`
    );

    const rooms = result.rows.map((r) => ({
      id: r.id,
      name: r.name,
      createdAt: r.createdAt,
      lastMessage: r.lastAt
        ? { username: r.lastUsername, content: r.lastContent, createdAt: r.lastAt }
        : null,
    }));

    res.json({ rooms });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/rooms - create a room
router.post("/", async (req, res) => {
  try {
    const name = (req.body.name || "").trim();

    if (name.length < 2 || name.length > 50) {
      return res.status(400).json({ message: "Room name must be 2-50 characters" });
    }

    const result = await pool.query(
      `INSERT INTO rooms (name, created_by) VALUES ($1, $2)
       RETURNING id, name, created_at AS "createdAt"`,
      [name, req.user.id]
    );
    res.status(201).json({ room: { ...result.rows[0], lastMessage: null } });
  } catch (err) {
    // 23505 = unique violation (room name already exists)
    if (err.code === "23505") {
      return res.status(409).json({ message: "A room with that name already exists" });
    }
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/rooms/:id/messages - the latest 50 messages, oldest first
router.get("/:id/messages", async (req, res) => {
  try {
    const roomId = Number.parseInt(req.params.id, 10);
    if (!Number.isInteger(roomId)) {
      return res.status(400).json({ message: "Invalid room id" });
    }

    const room = await pool.query("SELECT id FROM rooms WHERE id = $1", [roomId]);
    if (room.rows.length === 0) {
      return res.status(404).json({ message: "Room not found" });
    }

    const result = await pool.query(
      `SELECT * FROM (
         SELECT m.id, m.room_id AS "roomId", u.username, m.content, m.created_at AS "createdAt"
         FROM messages m
         JOIN users u ON u.id = m.user_id
         WHERE m.room_id = $1
         ORDER BY m.created_at DESC, m.id DESC
         LIMIT 50
       ) latest
       ORDER BY "createdAt" ASC, id ASC`,
      [roomId]
    );
    res.json({ messages: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;