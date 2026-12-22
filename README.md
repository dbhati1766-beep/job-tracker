# Job Application & Placement Tracker

A responsive full-stack web app built with the **MERN** stack (MongoDB, Express, React with Vite, Node.js) and **Socket.io** to track job applications, interviews, offers, and rejections in real time across open browser tabs.

## Features

- **User Authentication**: Register, login, and protected routes using `bcryptjs` password hashing and `HS256` JWT tokens.
- **Per-User Data Isolation**: Users can only view, create, edit, or delete their own job applications.
- **Job Tracking CRUD**: Add, edit, delete, and quickly update application status (`Applied`, `Interview`, `Offer`, `Rejected`) with applied dates and notes.
- **Live Stats Cards**: Global application counts from `GET /api/jobs/stats`, clickable to filter the list.
- **Real-Time Multi-Tab Sync**: Authenticated **Socket.io** rooms (`user:<userId>`) update job lists and count cards instantly across all open tabs for the same user—never leaking data to other users.
- **Cross-Tab Logout & Session Handling**: Logging out in one tab or receiving a `401` expired-token response cleanly signs out open tabs.
- **Responsive Design**: Clean desktop/tablet table view that switches automatically to stacked cards on mobile screens, plus loading, empty, and error states.
- **Security Hardening**: Strict CORS allow-list, `helmet` security headers, `100kb` JSON body limit, auth endpoint rate limiting, strict date and input validation, and JSON `404` handling.

## Tech Stack

- **Frontend**: React 19, Vite, React Router (`react-router-dom`), Axios, Socket.io Client, CSS
- **Backend**: Node.js, Express 5, Mongoose 9, MongoDB, Socket.io, `bcryptjs`, `jsonwebtoken`, `helmet`, `express-rate-limit`, `cors`, `dotenv`

## Project Structure

```text
job-tracker/
├── .gitignore
├── README.md
├── client/          # React + Vite responsive website (Vercel)
│   ├── .env.example
│   ├── vercel.json
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── utils/
│   └── vite.config.js
└── server/          # Express + Mongoose + Socket.io API (Render)
    ├── .env.example
    ├── config/
    ├── middleware/
    ├── models/
    ├── routes/
    ├── index.js
    └── socket.js
```

## Prerequisites

- **Node.js** (v18+ recommended)
- **MongoDB** (local MongoDB instance or a MongoDB Atlas cluster)

## Setup Instructions

### 1. Install dependencies

Open a terminal in the project root:

```powershell
cd server
npm install

cd ..\client
npm install
```

> **Windows PowerShell note:** If `npm` is blocked by execution policy (`npm.ps1 cannot be loaded`), use `npm.cmd` instead (for example, `npm.cmd install`, `npm.cmd run dev`).

### 2. Configure environment variables

Copy `server/.env.example` to `server/.env` and fill in your real values (never commit `server/.env`):

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string_here
JWT_SECRET=replace_with_a_long_random_secret_at_least_32_characters
CLIENT_URL=http://localhost:5173
```

- `MONGO_URI`: Your MongoDB Atlas connection string or local URI (e.g. `mongodb://127.0.0.1:27017/job-tracker`).
- `JWT_SECRET`: A long, random string used to sign and verify JWT tokens. The server refuses to start if this is missing or left as the placeholder.
- `CLIENT_URL`: Allowed frontend origin(s) for CORS and Socket.io (comma-separated if you have more than one). Defaults to `http://localhost:5173`.
- `PORT`: Backend port (defaults to `5000`).

For local development, **you do not need a `client/.env` file** — Vite automatically proxies `/api` and `/socket.io` to `http://localhost:5000`. In production, see [client/.env.example](client/.env.example) and set `VITE_API_URL` on Vercel.

### 3. Run the app in development

Start both servers in separate terminals:

**Terminal 1 — Backend:**
```powershell
cd server
npm run dev
```
You should see `Connected to MongoDB` and `Server running on http://localhost:5000`.

**Terminal 2 — Frontend:**
```powershell
cd client
npm run dev
```
Open `http://localhost:5173` in your browser. Vite automatically proxies `/api` and `/socket.io` requests to `http://localhost:5000`.

### 4. Production build (frontend)

```powershell
cd client
npm run build
```
The compiled static site is generated in `client/dist/`.

## Deployment (Render + Vercel)

### Backend on Render (Web Service)
- **Root Directory**: `server`
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Environment Variables**:
  - `MONGO_URI` = `your_mongodb_atlas_connection_string`
  - `JWT_SECRET` = `your_long_random_secret_32_plus_chars`
  - `CLIENT_URL` = `https://your-vercel-app.vercel.app` (comma-separated if you have multiple frontend origins; trailing slashes are trimmed automatically)
  - `PORT` is set automatically by Render (the server reads `process.env.PORT`).

> Make sure your MongoDB Atlas **Network Access** allows connections from Render (e.g. `0.0.0.0/0` or Render's outbound IPs). The Express server enables `trust proxy` (`1`) so `express-rate-limit` reads the real client IP behind Render's proxy.

### Frontend on Vercel
- **Root Directory**: `client`
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**:
  - `VITE_API_URL` = `https://your-render-service.onrender.com` (used for both Axios REST calls and Socket.io; works with or without a trailing `/api`)

`client/vercel.json` includes an SPA rewrite rule so refreshing `/dashboard`, `/login`, or `/register` serves `index.html` instead of returning a 404.

After Vercel gives you your live URL, add it to `CLIENT_URL` on Render and redeploy/restart Render so CORS and Socket.io allow it.

## API Overview

### Auth (`/api/auth`, rate-limited)
- `POST /api/auth/register` — Create an account (`name`, `email`, `password`)
- `POST /api/auth/login` — Sign in and receive a JWT (`email`, `password`)
- `GET /api/auth/me` — Get the logged-in user *(Bearer token required)*

### Jobs (`/api/jobs`, all require Bearer token)
- `GET /api/jobs/stats` — Counts for `Applied`, `Interview`, `Offer`, `Rejected`, and `total`
- `GET /api/jobs` — List the logged-in user's jobs (supports optional `?status=Interview`)
- `POST /api/jobs` — Create a job application
- `GET /api/jobs/:id` — Get a single job owned by the user
- `PUT /api/jobs/:id` — Update a job owned by the user
- `DELETE /api/jobs/:id` — Delete a job owned by the user

### Health
- `GET /api/health` — Returns API and MongoDB connection status

### Real-Time Event (Socket.io)
- Clients connect with `{ auth: { token: "<jwt>" } }`.
- Server emits `jobs:updated` to room `user:<userId>` whenever a job is created, updated, or deleted:
  `{ action: "created" | "updated" | "deleted", job, jobId, stats, total }`.
