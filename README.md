# Live Chat

A real-time chat app with a WhatsApp-style interface: rooms, live messages, typing indicators, unread badges, and saved history.

![CI](https://github.com/Kodedly/Live-chat/actions/workflows/ci.yml/badge.svg)

**Live demo:** https://live-chat-livid-chi.vercel.app

> The backend runs on a free hosting tier that sleeps when idle, so the first load can take up to a minute. Rooms are public and visible to everyone, so please don't post anything private.

![Chat screen](docs/screenshots/chat.png)

<p>
  <img src="docs/screenshots/login.png" width="45%" alt="Login screen" />
  <img src="docs/screenshots/mobile.png" width="25%" alt="Mobile layout" />
</p>

## Features

- Register and log in with hashed passwords and JWT authentication
- Create and join chat rooms
- Live messaging with Socket.io, saved to PostgreSQL so history survives refreshes
- Room list with last-message preview, timestamps, and unread badges, sorted by recent activity
- "Typing..." indicator
- Responsive two-pane layout that switches to a single pane on phones
- Automatic reconnect: rooms are rejoined and missed messages reloaded

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Node.js, Express, Socket.io |
| Database | PostgreSQL (Neon in production) |
| Auth | bcrypt password hashing, JSON Web Tokens |
| Testing and CI | Node's built-in test runner, GitHub Actions with a Postgres service |
| Hosting | Vercel (client), Render (server), Neon (database) |

## How it works

- **Auth:** `/api/auth/register` and `/login` return a JWT. The socket handshake sends the same token, and the server verifies it before allowing a connection. The user identity always comes from the verified token, never from the client.
- **Messages:** a message is saved to Postgres first, then broadcast to the room, so what users see always matches what's stored.
- **Rooms:** each socket joins one chat room at a time, plus a shared lobby used only for sidebar previews and unread counts.
- **History:** loaded over REST (the latest 50 messages, using a composite index) and merged with live messages by id to avoid duplicates.

## Run it locally

You need Node 22 and PostgreSQL.

```bash
# 1. Database
createdb chatapp
psql -d chatapp -f server/schema.sql

# 2. Server
cd server
cp .env.example .env        # then fill in DATABASE_URL and JWT_SECRET
npm install
npm run dev

# 3. Client (in a second terminal)
cd client
npm install
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

The client runs on http://localhost:5173 and proxies `/api` and `/socket.io` to the server on port 5000.

## Tests

The server has an integration test suite covering auth, protected routes, rooms, socket authentication, live messaging, and history. It refuses to run unless `DATABASE_URL` points at a database with `test` in its name, so it can never touch your development data.

```bash
createdb chatapp_test
psql -d chatapp_test -f server/schema.sql
cd server
DATABASE_URL=postgresql://user:password@localhost:5432/chatapp_test npm test
```

On Windows PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://user:password@localhost:5432/chatapp_test"
npm test
```

GitHub Actions runs the tests against a fresh Postgres container on every push, and checks that the client builds.

![CI run](docs/screenshots/ci.png)

## Design decisions and trade-offs

- **Token storage:** the JWT is kept in `localStorage` for simplicity. A production app would likely use an httpOnly cookie to reduce exposure to XSS.
- **Public rooms:** every user can see every room, so the lobby broadcast sends message previews to all connected users. Private rooms would need that broadcast limited to members.
- **Unread counts** live in memory and reset on refresh. Persisting them would need a "last read" table.
- **CORS** is restricted to the configured frontend origin for both HTTP and WebSockets.

## Future work

- Persistent unread counts and read receipts
- Private rooms and direct messages
- Rate limiting on socket events
- Pagination for older messages