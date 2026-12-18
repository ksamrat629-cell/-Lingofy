# Lingofy

**Different Languages. One Conversation.**

Lingofy is a real-time multilingual 1-to-1 messaging application built with **MongoDB, Express.js, React.js (Vite + Tailwind CSS + Zustand), Node.js, and Socket.IO**. Users communicate naturally in their preferred languages while Lingofy automatically detects incoming message languages, translates them in transit using Google Cloud Translation API v2 (or a zero-cost Mock provider locally), caches translations, and preserves the original text permanently.

---

## Core Features (MVP)

- **Authentication & Security:** Registration, login, JWT access tokens (in-memory on client), rotated `HttpOnly` refresh token cookies with reuse detection, `helmet`, strict CORS, Zod validation, and tiered rate limiting.
- **Profiles & User Discovery:** Editable display name, bio, client-resized avatar upload or URL, preferred language selection (English, Hindi, Japanese), and privacy-safe user search by name, username, or email.
- **Real-Time 1-to-1 Messaging:** Instant Socket.IO messaging, REST send fallback, cursor-paginated MongoDB history, multi-tab online/offline presence, typing indicators, and `sent` / `delivered` / `read` receipts.
- **Automatic Two-Way Translation:**
  - Modular `TranslationProvider` adapter (`google` v2 REST + `mock` local provider).
  - Automatic language detection per message with `preferredLanguage` fallback when confidence is low (`< 0.70`), plus optional manual input language selector.
  - MongoDB `TranslationCache` (SHA-256 keyed with 30-day TTL) to minimize external API calls.
  - **"Show Original / Show Translation"** toggle on every translated message and graceful failure recovery (**Retry** button).

---

## Monorepo Layout

```text
Lingofy/
├── client/                  # React.js + Vite + Tailwind CSS v4 + Zustand (JavaScript)
│   ├── vercel.json          # SPA rewrite rules for production routing
│   ├── .env.example
│   └── src/
│       ├── api/             # Axios client + single-flight silent refresh interceptor
│       ├── components/      # Avatar, ErrorBoundary, RouteGuards, MessageStatusIcon
│       ├── context/         # SocketContext
│       ├── features/        # auth, chat (Sidebar, Search, MessageList, Bubble, Composer), profile
│       ├── store/           # useAuthStore, useChatStore
│       └── utils/
├── server/                  # Node.js + Express + Mongoose + Socket.IO (JavaScript ESM)
│   ├── .env.example
│   ├── tests/               # Node native test runner suite (unit + E2E with mongodb-memory-server)
│   └── src/
│       ├── config/          # Zod env validation, MongoDB connector, language catalog
│       ├── middlewares/     # JWT auth, Zod validate, rateLimiter, requestLogger, errorHandler
│       ├── modules/         # auth, users, conversations, messages, translation
│       ├── socket/          # Socket.IO JWT handshake, rooms, presence, chat handlers
│       ├── app.js
│       └── server.js
├── README.md
└── .gitignore
```

---

## Local Development Setup

### Prerequisites
- **Node.js** `>= 20.0.0` (tested on v24.11.1)
- **npm** `>= 9`
- **MongoDB** (local `mongod` or a MongoDB Atlas free-tier cluster)

### 1. Backend (`server/`)

```bash
cd server
npm install
cp .env.example .env
```

Edit `server/.env`:
- Set `MONGO_URI` (e.g., `mongodb://127.0.0.1:27017/lingofy` or your MongoDB Atlas URI).
- Set strong 32+ character secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.
- Leave `TRANSLATION_PROVIDER=mock` for free local development, or set `TRANSLATION_PROVIDER=google` and provide `GOOGLE_TRANSLATE_API_KEY`.

Start the backend:
```bash
npm run dev
```
Server runs on `http://localhost:5000` (`GET /api/v1/health`).

### 2. Frontend (`client/`)

Open a second terminal:
```bash
cd client
npm install
cp .env.example .env
npm run dev
```
Frontend runs on `http://localhost:5173`.

---

## Running Tests & Production Build

### Backend Unit & End-to-End Test Suite
Runs all Phase 1–5 tests using Node's built-in test runner and `mongodb-memory-server` (no external MongoDB or Google API key required):
```bash
cd server
npm test
```

### Frontend Production Build
```bash
cd client
npm run build
```

---

## Environment Variables Reference

### Backend (`server/.env`)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | No | `development` | `development` \| `production` \| `test` |
| `PORT` | No | `5000` | HTTP + Socket.IO server port |
| `MONGO_URI` | Yes | — | MongoDB connection URI |
| `CLIENT_ORIGIN` | Yes | `http://localhost:5173` | Comma-separated allowed CORS origins |
| `JWT_ACCESS_SECRET` | Yes | — | Min 32-char secret for 15m access JWTs |
| `JWT_REFRESH_SECRET` | Yes | — | Min 32-char secret for refresh JWTs |
| `JWT_ACCESS_EXPIRES_IN` | No | `15m` | Access token lifetime |
| `JWT_REFRESH_EXPIRES_DAYS` | No | `7` | Refresh token lifetime in days |
| `COOKIE_SAME_SITE` | No | `lax` | Set `none` when client & server use separate HTTPS domains |
| `TRUST_PROXY` | No | `true` in prod | Enable behind Render/Railway/Nginx proxies |
| `TRANSLATION_PROVIDER` | No | `mock` | `mock` \| `google` |
| `GOOGLE_TRANSLATE_API_KEY` | If `google` | `""` | Google Cloud Translation API v2 key (backend-only) |

### Frontend (`client/.env`)

| Variable | Default | Description |
|---|---|---|
| `VITE_API_URL` | `http://localhost:5000/api/v1` | Deployed backend REST base URL |
| `VITE_SOCKET_URL` | `http://localhost:5000` | Deployed backend Socket.IO origin |

---

## Deployment Guide

### 1. Database (MongoDB Atlas)
1. Create a MongoDB Atlas cluster and database user.
2. Restrict network access appropriately (or allow your backend provider's outbound IPs).
3. Copy the SRV connection string into `MONGO_URI`.

### 2. Google Cloud Translation API v2
1. Enable **Cloud Translation API** in Google Cloud Console.
2. Create an API key restricted exclusively to **Cloud Translation API** (never expose it in frontend code).
3. Set `TRANSLATION_PROVIDER=google` and `GOOGLE_TRANSLATE_API_KEY=<key>` on the backend host.

### 3. Backend (Render / Railway / Fly.io)
- **Root Directory:** `server`
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- **Health Check Path:** `/api/v1/health`
- **Required Production Env Vars:**
  - `NODE_ENV=production`
  - `MONGO_URI=...`
  - `CLIENT_ORIGIN=https://your-frontend-domain.vercel.app`
  - `JWT_ACCESS_SECRET=<64-char random hex>`
  - `JWT_REFRESH_SECRET=<64-char random hex>`
  - `COOKIE_SAME_SITE=none` *(required if frontend and backend are on different domains so the `HttpOnly` refresh cookie is sent cross-site over HTTPS)*
  - `TRUST_PROXY=true`
  - `TRANSLATION_PROVIDER=google`
  - `GOOGLE_TRANSLATE_API_KEY=...`

### 4. Frontend (Vercel / Netlify)
- **Root Directory:** `client`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- **Env Vars:**
  - `VITE_API_URL=https://your-backend-domain.onrender.com/api/v1`
  - `VITE_SOCKET_URL=https://your-backend-domain.onrender.com`
- `client/vercel.json` is included so direct navigation/refreshes on `/profile`, `/login`, and `/register` rewrite cleanly to `index.html`.

---

## Production-Readiness Checklist

- [x] **Secrets & Credentials:** `GOOGLE_TRANSLATE_API_KEY`, `MONGO_URI`, and JWT secrets loaded strictly from backend environment variables and validated at boot via Zod.
- [x] **Authentication & Session Security:** Short-lived access JWT in memory + rotated `HttpOnly` refresh cookies with reuse detection + bcrypt password hashing (cost 12).
- [x] **Authorization & Privacy:** Membership checks enforced on all conversation, message, Socket.IO room, and retry-translation operations; public user DTOs exclude `email` and `passwordHash`.
- [x] **Validation & Error Handling:** Zod validation on all REST & Socket.IO payloads; centralized handler covering Zod, malformed JSON (`400`), oversized payloads (`413`), duplicates (`409`), and masked `500` errors in production.
- [x] **Rate Limiting:** Global API limiter, strict auth limiter, message/translation limiter, and per-socket burst protection.
- [x] **Observability:** Request ID correlation (`X-Request-Id`), structured JSON logging in production, and DB-aware `/api/v1/health` probe.
- [x] **Database Performance:** Compound indexes on `conversations`, `conversation_participants`, `messages`, and TTL indexes on `refresh_tokens` and `translation_cache`, plus `.lean()` read queries.
- [x] **Frontend Resilience:** React `ErrorBoundary`, single-flight silent token refresh, optimistic UI with failed-send retry, translation failure recovery, and responsive mobile/desktop layout.
