# Game Architect Planner

An AI-powered game architecture planner for indie developers. Describe a game
idea in plain English. The app finds similar real games (RAWG), then uses
Google Gemini to generate a structured system design (classes, components,
state machines) drawn as a node graph. Projects are saved per user, update
live for everyone viewing them, and admins can export starter code to GitHub.

Built for CPSC 449 (Web Back-End Engineering), Fall 2026.

**Live deployment:** https://four49-project.onrender.com

## Features

- **REST API** with Express + MongoDB (Mongoose), layered as routes → controllers → services → models
- **JWT authentication** with two roles, **`user`** and **`admin`** (RBAC)
- **Full CRUD** on projects with ownership enforcement. Projects are **private by default**; the owner can make one public
- **Three external APIs**, all part of the main workflow:
  - **RAWG Video Games DB** (public): "similar games" for each project, and references fed to the AI
  - **Google Gemini** (protected, API key): generates the architecture
  - **GitHub REST API** (protected, token): exports starter code to a repo (admin only)
- **Real-time** via authenticated Socket.IO: live project create/update/delete, live "also viewing" presence, instant role-change notifications
- **Admin dashboard**: system stats, user list, promote/demote, remove users
- **Security**: helmet, CORS, bcrypt, rate limiting (login, sign-up, AI, export), input validation on every write, request size limit, uniform error responses
- **Vanilla JS frontend** served by Express, with role-aware UI

## Tech stack

Node.js 20+, Express 4, MongoDB/Mongoose 8, Socket.IO 4, jsonwebtoken, bcryptjs,
express-validator, express-rate-limit, helmet, @google/genai, @octokit/rest, axios.

## Architecture

```
Browser (public/)  ──HTTP──▶  routes/  ──▶  middleware (auth, roles, validation, rate limits)
        ▲                                     │
        │ Socket.IO (JWT)                     ▼
        └───────────  sockets/  ◀──emit──  controllers/  ──▶  services/ ──▶ RAWG · Gemini · GitHub
                                              │
                                              ▼
                                        models/ ──▶ MongoDB
```

```
├── server.js            # app setup, security middleware, route mounting, startup
├── config/seed.js       # seeds the admin account + a sample project
├── routes/              # URL → middleware → controller wiring only
│   ├── authRoutes.js  projectRoutes.js  gameRoutes.js
│   └── architectRoutes.js  exportRoutes.js  adminRoutes.js
├── controllers/         # request handling + business rules
│   ├── authController.js  projectController.js  gameController.js
│   └── architectController.js  exportController.js  adminController.js
├── services/            # external API clients
│   ├── rawgService.js  geminiService.js  githubService.js
├── middleware/
│   ├── auth.js          # authMiddleware, optionalAuth, requireRole, requireAdmin
│   ├── validate.js      # express-validator rule sets
│   ├── rateLimiter.js   # login / register / AI / export limiters
│   └── errorHandler.js  # 404 + centralized error payload
├── models/              # User.js, Project.js
├── sockets/index.js     # Socket.IO auth + presence
├── utils/httpError.js
├── public/              # frontend (index.html, app.js, styles.css)
├── render.yaml          # Render deployment blueprint
└── .env.example         # copy to .env
```

## Data model

**User**

| Field | Type | Notes |
|-------|------|-------|
| `name` | String | required, ≤ 60 chars |
| `email` | String | required, unique, lowercase |
| `password` | String | bcrypt hash, never returned by the API |
| `role` | `"user"` \| `"admin"` | default `"user"` |
| `createdAt`, `updatedAt` | Date | automatic |

**Project**

| Field | Type | Notes |
|-------|------|-------|
| `title` | String | required, ≤ 100 chars |
| `genre` | String | default `"General"` |
| `description` | String | ≤ 2000 chars |
| `nodes` | Array | `[{ id, type: "Class"\|"Component"\|"StateMachine", label, connections: [id] }]`, ≤ 50 nodes |
| `visibility` | String | `"private"` (default) or `"public"`; a missing value counts as private |
| `owner` | ObjectId → User | indexed; set from the JWT on create |
| `createdAt`, `updatedAt` | Date | automatic |

One user owns many projects. Removing a user (admin) also removes their projects.

## Authentication & RBAC

- Register/login returns a JWT (`{ id, role }`, 7-day expiry) and the client sends `Authorization: Bearer <token>`.
- `authMiddleware` verifies the token **and reloads the user from the database**, so a role change or account removal takes effect on the next request.
- New sign-ups are always `user`. The first admin comes from `ADMIN_EMAIL`/`ADMIN_PASSWORD` at startup, and admins can promote others.
- Socket.IO connections are rejected without a valid JWT. Private projects are never broadcast to other users, and you can't join the presence room of a project you can't see.

| Action | Visitor | `user` | `admin` |
|--------|:------:|:------:|:-------:|
| Browse **public** projects, RAWG search | ✅ | ✅ | ✅ |
| See **private** projects | | own only | ✅ all |
| Create projects, generate with AI | | ✅ | ✅ |
| Edit / delete **own** projects, change their visibility | | ✅ | ✅ |
| Edit / delete **any** project | | | ✅ |
| Export to GitHub (uses the server's token) | | | ✅ |
| View stats, list users, change roles, remove users | | | ✅ |

Admins can't change their own role or delete themselves, so the system can't be left without an admin by accident.

## Setup (local)

1. `npm install`
2. Start MongoDB locally (default `mongodb://127.0.0.1:27017`) or use a MongoDB Atlas connection string.
3. `cp .env.example .env` and fill it in (at minimum `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
4. `npm start` (or `npm run dev` with auto-reload)
5. Open **http://localhost:5000** and log in with the admin account, or register a regular user.

On first start the server creates the admin account and a sample project ("Project Apothecary") owned by that admin.

## Environment variables

| Variable | Required | Purpose |
|----------|:--------:|---------|
| `PORT` | | default `5000` (hosting platforms set this) |
| `NODE_ENV` | | `production` enables proxy trust and hides internal error messages |
| `MONGODB_URI` | ✅ | MongoDB connection string |
| `JWT_SECRET` | ✅ | ≥ 16 chars; the server refuses to start without it |
| `JWT_EXPIRES_IN` | | default `7d` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | ✅* | seeds/promotes the admin account (*needed to use admin features) |
| `CORS_ORIGIN` | | comma-separated allowed origins; blank allows all |
| `RAWG_API_KEY` | | RAWG key; if missing, sample games are returned |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | | Gemini key/model; if missing, a sample design is returned |
| `GITHUB_TOKEN` | | PAT with `repo` scope; if missing, export returns 503 |

## Deployment

The app (API, frontend and Socket.IO) runs as one Node web service.

1. **Database:** create a free MongoDB Atlas cluster, add a database user, allow access from anywhere (`0.0.0.0/0`), and copy the `mongodb+srv://…` connection string (add `/game_architect` before the `?`).
2. **Render:** New → **Blueprint** → select this repo. `render.yaml` sets the build/start commands, the health check (`/api/health`) and generates `JWT_SECRET`.
3. Fill in the secret variables in the Render dashboard: `MONGODB_URI`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `RAWG_API_KEY`, `GEMINI_API_KEY`, `GITHUB_TOKEN`.
4. Deploy, open `https://<service>.onrender.com/api/health` (should report `database: connected`), then put the URL at the top of this README.

Render's free plan sleeps after inactivity. Open the site a minute before a demo to wake it up.

## API reference

All responses are JSON. Errors always look like `{ "success": false, "message": "...", "errors": [{ "field", "message" }] }`.

| Method | Route | Access | Purpose |
|--------|-------|--------|---------|
| GET | `/api/health` | public | Server + database status |
| POST | `/api/auth/register` | public (rate limited) | Create a `user` account, returns JWT |
| POST | `/api/auth/login` | public (rate limited) | Log in, returns JWT |
| GET | `/api/auth/me` | logged in | Current user |
| GET | `/api/projects` | optional token | Projects you can see: public ones, plus your own (admins see all). `?mine=true` returns only yours |
| GET | `/api/projects/:id` | optional token | One project; a private one is `404` for anyone but its owner and admins |
| POST | `/api/projects` | logged in | Create project (`title`, `genre?`, `description?`, `nodes?`) |
| PUT | `/api/projects/:id` | owner or admin | Partial update |
| DELETE | `/api/projects/:id` | owner or admin | Delete |
| GET | `/api/games/reference` | public | RAWG search (`?search=roguelike&limit=1-10`) |
| POST | `/api/architect/generate` | logged in (rate limited) | `{ description, genre? }` → RAWG references + Gemini design |
| POST | `/api/export/github` | **admin** (rate limited) | `{ repo, projectId }` or `{ repo, nodes }` → starter files + README in a private repo |
| GET | `/api/admin/stats` | **admin** | Counts, top genres, online sockets |
| GET | `/api/admin/users` | **admin** | All users with project counts |
| PATCH | `/api/admin/users/:id/role` | **admin** | `{ role: "user" \| "admin" }` |
| DELETE | `/api/admin/users/:id` | **admin** | Remove a user and their projects |

**Socket.IO** (connect with `io({ auth: { token } })`):

| Direction | Event | Payload |
|-----------|-------|---------|
| client → server | `join_project` / `leave_project` | `projectId` / none |
| server → viewers of the project | `project_created`, `project_updated`, `project_deleted` | project / `{ id }`. Public projects go to everyone; private ones only to the owner and admins |
| server → project room | `project_viewers` | `{ projectId, viewers: [{ id, name }] }` |
| server → one user | `role_changed`, `account_deleted` | `{ role }` / none |

## Known limitations

- No automated test suite yet. Testing was done manually through the UI and Postman.
- GitHub export writes to the **server owner's** GitHub account, which is why it's admin-only. Per-user GitHub OAuth would be the next step.
- Without API keys, RAWG and Gemini return built-in sample data (the UI labels it), so the demo still works if a quota runs out.
- JWTs are stored in `localStorage` and can't be revoked before they expire (though role changes and deletions apply right away because the user is reloaded from the DB on every request).
- Rate limits and socket presence are kept in memory, so they're per instance. Scaling to several instances would need a shared store (e.g. Redis) and the Socket.IO Redis adapter.
- Editing is last-write-wins: two people saving the same project at the same moment don't merge changes. The live presence indicator shows who else is viewing.
- The Render free plan sleeps when idle, so the first request after a while can take about 30 seconds.

## AI assistance

I used Claude as a coding assistant, but I directed it with what we learned in class: routing, REST APIs, CRUD, and auth.

Then I deployed it using render just like one of the labs.

Gemini, however, is also part of the app itself, as the AI Architect feature.
