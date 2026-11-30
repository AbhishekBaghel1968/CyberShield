# CyberShield — AI-Assisted Digital Fraud Detection & Risk Analysis Platform

CyberShield is a full-stack web security application designed to help users evaluate suspicious URLs, SMS/WhatsApp messages, emails, UPI payment requests, and deceptive screenshots using explainable security heuristics, authenticated per-scan GPS verification, and separate user-reported fraud incident logging.

---

## Architecture & Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router v7, Axios, Lucide Icons, Leaflet, Recharts
- **Backend:** Node.js (Express.js), `express-validator`, `helmet`, `cors`, `cookie-parser`, `express-rate-limit`, `bcrypt`, `jsonwebtoken` (HttpOnly JWT cookies)
- **Database:** MongoDB + Mongoose (`users`, `scans`, `scan_locations`, `fraud_incidents` collections)
- **Location Governance:**
  - **Scan Location (`scan_locations`):** Requires explicit fresh browser GPS capture (`maximumAge: 0`) before every scan; never tracks in the background and never uses Geo-IP to bypass denied GPS.
  - **Reported Fraud Location (`fraud_incidents`):** Strictly separated optional manual location submitted in fraud incident reports, always labeled *"Reported by user — not independently verified"*.

---

## Prerequisites

- **Node.js** `>= 18.0.0` (Node 20/22 LTS recommended) & **npm**
- **MongoDB** (either a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster or local MongoDB Community Server)

---

## 1. Local Development Setup & Run Guide (Frontend + Backend)

### Step 1 — Install Dependencies

Install both root (frontend) and `server/` (backend) dependencies:

```bash
npm install
npm install --prefix server
```

### Step 2 — Configure MongoDB

1. Create a free cluster on [MongoDB Atlas](https://www.mongodb.com/atlas) (M0 Free Tier) or run MongoDB locally on `mongodb://127.0.0.1:27017/cybershield`.
2. Copy your connection string (`MONGODB_URI`):
   - **Local example:** `mongodb://127.0.0.1:27017/cybershield`
   - **Atlas example:** `mongodb+srv://<username>:<password>@<cluster>.mongodb.net/cybershield?retryWrites=true&w=majority`
3. Collections and indexes are automatically created by Mongoose when the server connects—no manual SQL migration is required.

### Step 3 — Configure Environment Variables

1. **Frontend `.env` (project root):**
   ```bash
   cp .env.example .env
   ```
   Verify `D:\CyberShield\.env`:
   ```env
   VITE_API_BASE_URL=http://localhost:5000
   ```

2. **Backend `server/.env`:**
   ```bash
   cp server/.env.example server/.env
   ```
   Generate a secure 64-character hex `JWT_SECRET`:
   ```bash
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```
   Edit `D:\CyberShield\server\.env` and paste your `MONGODB_URI` and `JWT_SECRET`:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/cybershield?retryWrites=true&w=majority
   CLIENT_ORIGIN=http://localhost:5173
   COOKIE_SECURE=false
   COOKIE_SAMESITE=lax
   JWT_SECRET=<paste_generated_hex_secret_here>
   ```

3. **Test Isolation `server/.env.test`:**
   Automated backend tests run against an isolated `mongodb-memory-server` database (`cybershield_test`) by default (or `MONGODB_TEST_URI` if specified) and **never** connect to your `cybershield` database.

### Step 4 — Run Both Frontend & Backend

#### Option A: Single Command (Recommended)
Starts both the Express backend (`http://localhost:5000`) and Vite frontend (`http://localhost:5173`), checks health, and avoids port conflicts:

```bash
npm run start:all
```

#### Option B: Separate Terminals
- **Terminal 1 (Backend API):**
  ```bash
  npm run server
  # Or with auto-reload during development:
  npm run dev --prefix server
  ```
- **Terminal 2 (Frontend Vite Dev Server):**
  ```bash
  npm run dev
  ```

Open **`http://localhost:5173`** in your browser.
Check backend health at **`http://localhost:5000/api/health`**.

### Step 5 — Creating an Admin Account (Optional)

1. Register a normal account in the UI at `/register`.
2. Promote that user in MongoDB (`mongosh` or MongoDB Atlas Data Explorer):
   ```js
   db.users.updateOne({ email: "you@example.com" }, { $set: { role: "admin" } })
   ```
   *(Or configure a temporary `ADMIN_BOOTSTRAP_SECRET` in `server/.env` and call `POST /api/auth/admin-bootstrap`, then remove the secret afterward.)*
3. Sign in at `/login` to access `/admin`.

---

## 2. Running Tests & Production Build Locally

- **Frontend unit tests (Vitest):**
  ```bash
  npm test
  ```
- **Backend integration & security tests (isolated `cybershield_test` via `mongodb-memory-server`):**
  ```bash
  npm test --prefix server
  ```
- **Frontend production bundle build (`dist/`):**
  ```bash
  npm run build
  ```
- **Preview built frontend locally:**
  ```bash
  npm run preview
  ```

---

## 3. Free Deployment Guide — Vercel + Free Backend & MongoDB Atlas

> **Architecture Note:** Vercel's free Hobby tier hosts static SPAs and short-lived serverless functions—the cleanest 100% free full-stack deployment is:
> 1. **Database (Free Managed MongoDB):** [MongoDB Atlas](https://www.mongodb.com/atlas) M0 Free Cluster (512 MB, TLS included)
> 2. **Backend (`server/` Express API — Free Tier):** [Render](https://render.com/) (Free Web Service) or [Koyeb](https://www.koyeb.com/) Free Nano
> 3. **Frontend (`/` React + Vite — Free Tier):** **Vercel** Hobby

### Part A — Create Free MongoDB Atlas Database

1. Sign up at [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a **Free M0** cluster.
2. Under **Database Access**, create a database user with read/write privileges.
3. Under **Network Access**, allow access from your backend host (or `0.0.0.0/0` when using dynamic-IP free tiers like Render/Koyeb, protected by strong username/password + TLS).
4. Copy the Node.js connection string and include `/cybershield` before `?retryWrites=true`:
   ```
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/cybershield?retryWrites=true&w=majority
   ```

### Part B — Deploy the Backend (`server/`) for Free (Render / Koyeb)

1. Push your repository to GitHub (make sure `.env` files are excluded — `.gitignore` already protects them).
2. Create a new **Web Service** on [Render](https://render.com/) (or Koyeb) connected to your GitHub repo:
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
3. Add these **Environment Variables** in your backend dashboard:
   ```env
   NODE_ENV=production
   PORT=5000
   MONGODB_URI=<YOUR_MONGODB_ATLAS_URI>
   TRUST_PROXY=1
   COOKIE_SECURE=true
   COOKIE_SAMESITE=none
   CLIENT_ORIGIN=https://<your-vercel-app>.vercel.app
   JWT_SECRET=<64-char-random-hex-secret>
   ```
4. Deploy and confirm `https://<your-backend>.onrender.com/api/health` returns `"status": "ok"` and `"database": "connected"`.

> **Cookie & CORS Choice (Direct vs. Proxy Rewrite):**
> - If calling `https://<your-backend>.onrender.com` directly from Vercel (`VITE_API_BASE_URL=https://<your-backend>.onrender.com`), they are **cross-site domains**, so you **must** set `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true` on the backend.
> - To keep `COOKIE_SAMESITE=strict` (stronger privacy in Safari/strict browsers), proxy `/api/(.*)` through `vercel.json` (see Part C).

### Part C — Deploy the Frontend on Vercel (Free Hobby Plan)

This repo already includes [`vercel.json`](file:///D:/CyberShield/vercel.json) so direct page reloads on React Router paths (`/scanner`, `/dashboard`, `/admin`, `/login`, `/privacy-policy`, `/terms`) do not return `404`.

1. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
2. Configure the Vercel Build Settings:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `.` (project root)
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Set **Environment Variables** in Vercel Project Settings:
   - **Standard Cross-Origin Setup:**
     ```env
     VITE_API_BASE_URL=https://<your-backend>.onrender.com
     ```
   - *(Alternative Same-Origin Proxy Setup — avoids third-party cookie blocking):* Leave `VITE_API_BASE_URL` unset/empty, set `COOKIE_SAMESITE=strict` on Render, and update `vercel.json` before deploying:
     ```json
     {
       "rewrites": [
         { "source": "/api/(.*)", "destination": "https://<your-backend>.onrender.com/api/$1" },
         { "source": "/(.*)", "destination": "/index.html" }
       ]
     }
     ```
4. Click **Deploy**.
5. Once Vercel assigns your live domain (`https://your-app.vercel.app`), ensure `CLIENT_ORIGIN=https://your-app.vercel.app` matches **exactly** (no trailing `/`) on your backend environment variables and redeploy/restart the backend if needed.

### Part D — Verify Deployed App & GPS Requirements

1. Visit `https://your-app.vercel.app` (Vercel provides HTTPS automatically — required by browsers for `navigator.geolocation`).
2. Test `/register` -> `/login` -> `/scanner`.
3. Confirm browser GPS permission prompt appears cleanly before executing scans and `/dashboard` displays your Scan History, Scan Location, and Fraud Reports.

---

## Troubleshooting

- **Login succeeds on Vercel but `/api/auth/me` immediately shows logged out:**
  - Verify `CLIENT_ORIGIN` on backend matches your exact Vercel URL (`https://...`, no trailing slash).
  - Verify `COOKIE_SAMESITE=none` and `COOKIE_SECURE=true` are set if frontend & backend are on different domains (or switch to the `vercel.json` `/api/*` proxy setup with `COOKIE_SAMESITE=strict`).
- **MongoDB Atlas connection timeout (`MongooseServerSelectionError`):**
  - Check **Network Access** in MongoDB Atlas allows your backend IP (or `0.0.0.0/0`), and confirm special characters in your DB password are URL-encoded.
- **Render free tier cold starts:** Free instances sleep after 15 minutes of inactivity; the first request can take 20–50 seconds while waking up.
- **404 on page refresh in Vercel:** Ensure `vercel.json` is committed in the project root.
- **Self-hosted Docker deployment:** See `docker-compose.yml`, `Dockerfile`, `nginx.conf`, and `ecosystem.config.cjs`.
