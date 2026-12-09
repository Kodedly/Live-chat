import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  // Hosted databases (Render, Neon) usually require SSL; local ones don't.
  ssl: process.env.DATABASE_URL?.includes("localhost")
    ? false
    : { rejectUnauthorized: false },
  connectionTimeoutMillis: 10000, // give up on a connection attempt after 10s
  idleTimeoutMillis: 30000, // drop idle connections before Neon does
});

// Without this listener, an error on an idle connection would crash the server
pool.on("error", (err) => {
  console.error("Unexpected database pool error:", err.message);
});

export default pool;