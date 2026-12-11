# Game Architect Planner

An AI-powered game architecture planner for indie developers. Describe a game
idea in plain English and the app uses Google Gemini to generate a structured
system design (classes, components, state machines). Projects can be saved,
edited in real time, and exported as starter code to a GitHub repository.

Built for CPSC 449 (Web Backend Engineering).

## Features

- **REST API** with Express + MongoDB (Mongoose)
- **JWT authentication** with `user` / `admin` roles (RBAC)
- **Full CRUD** on projects, with per-user ownership enforcement
- **Three external APIs:**
  - RAWG Video Games DB (public reference data)
  - Google Gemini (AI system design generation)
  - GitHub REST API (export starter code to a repo)
- **Real-time updates** via Socket.IO
- **Security:** helmet, CORS, rate limiting, input validation
- **Vanilla JS frontend** served directly by Express

## Tech stack

Node.js, Express, MongoDB/Mongoose, Socket.IO, JWT, bcryptjs,
express-validator, express-rate-limit, helmet, @google/genai, @octokit/rest.

## Project structure

```
├── public/              # Frontend (HTML/CSS/JS served by Express)
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── middleware/
│   ├── auth.js          # verifyToken + requireAdmin
│   ├── errorHandler.js  # 404 + centralized error payload
│   ├── rateLimiter.js   # login + AI limiters
│   └── validate.js      # express-validator rule sets
├── models/
│   ├── Project.js
│   └── User.js
├── routes/
│   ├── authRoutes.js
│   ├── projectRoutes.js
│   ├── gameRoutes.js
│   ├── architectRoutes.js
│   └── exportRoutes.js
├── services/
│   ├── geminiService.js
│   └── githubService.js
├── server.js
└── .env                 # not committed
```

## Setup

1. Install dependencies:
   ```
   npm install
   ```
2. Make sure MongoDB is running locally (default `mongodb://127.0.0.1:27017`).
3. Create a `.env` file (see variables below).
4. Start the server:
   ```
   npm start
   ```
5. Open the app at **http://localhost:5000**

On first start the server seeds one sample project ("Project Apothecary").

## Environment variables

```
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/game_architect
JWT_SECRET=your_long_random_secret
RAWG_API_KEY=your_rawg_key          # optional (falls back to mock data)
GEMINI_API_KEY=your_gemini_key      # optional (falls back to sample design)
GEMINI_MODEL=gemini-3.6-flash
GITHUB_TOKEN=your_github_pat        # required only for GitHub export
```

If the RAWG or Gemini keys are missing, those endpoints still return a valid
response using built-in fallback data, so the app never hard-fails.

## API reference

| Method | Route                        | Auth           | Purpose                       |
|--------|------------------------------|----------------|-------------------------------|
| POST   | `/api/auth/register`         | no             | Create account, get JWT       |
| POST   | `/api/auth/login`            | no (limited)   | Log in, get JWT               |
| GET    | `/api/auth/me`               | yes            | Current user                  |
| GET    | `/api/projects`              | no             | List projects                 |
| GET    | `/api/projects/:id`          | no             | One project                   |
| POST   | `/api/projects`              | yes            | Create project                |
| PUT    | `/api/projects/:id`          | yes (owner)    | Update project                |
| DELETE | `/api/projects/:id`          | yes (owner)    | Delete project                |
| GET    | `/api/games/reference`       | no             | RAWG game search              |
| POST   | `/api/architect/generate`    | yes (limited)  | AI design generation (Gemini) |
| POST   | `/api/export/github`         | yes            | Export nodes to GitHub repo   |

## Roles & access control

- Passwords are hashed with bcryptjs; a JWT carries the user id and role.
- `verifyToken` attaches `req.user`; `requireAdmin` guards admin-only routes.
- Regular users can only update/delete projects they own; admins can modify any.
