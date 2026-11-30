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
3. Under **Network Access**, allow access from `0.0.0.0/0` (required for Vercel Serverless Functions' dynamic IPs, protected by your database username/password + TLS).
4. Copy the Node.js connection string and include `/cybershield` before `?retryWrites=true`:
   ```
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/cybershield?retryWrites=true&w=majority
   ```

### Part B — Deploy Both Frontend & Backend on Vercel (Single Free Project)

This repository is pre-configured for **same-origin full-stack Vercel deployment**:
- **Frontend (`dist/`):** Built with Vite and served at `/`
- **Backend (`/api/*`):** Express API served via the Vercel Serverless Function in [`api/index.js`](file:///D:/CyberShield/api/index.js)
- **Routing & Installs:** Configured in [`vercel.json`](file:///D:/CyberShield/vercel.json) so `/api/(.*)` routes to `/api/index.js` and all other routes serve `/index.html`.

1. Push your repository to GitHub (make sure `.env` files are excluded — `.gitignore` already protects them).
2. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
3. Keep the root project settings (Vercel reads [`vercel.json`](file:///D:/CyberShield/vercel.json) automatically):
   - **Root Directory:** `.` (project root)
   - **Install Command:** `npm install && npm install --prefix server --omit=dev`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add these **Environment Variables** in **Vercel -> Project Settings -> Environment Variables**:
   ```env
   NODE_ENV=production
   MONGODB_URI=<YOUR_MONGODB_ATLAS_URI>
   JWT_SECRET=<64-char-random-hex-secret>
   COOKIE_SECURE=true
   COOKIE_SAMESITE=lax
   TRUST_PROXY=1
   CLIENT_ORIGIN=https://<your-vercel-app>.vercel.app
   ```
   *(Leave `VITE_API_BASE_URL` unset so frontend calls `/api/...` on the same Vercel origin with `HttpOnly` cookies.)*
5. Click **Deploy**.
6. Once Vercel assigns your live URL (`https://your-app.vercel.app`), update `CLIENT_ORIGIN` to match it **exactly** (no trailing `/`) if you hadn't known it beforehand, then trigger a **Redeploy**.

### Part C — Verify Deployed App & GPS Requirements

1. Visit `https://your-app.vercel.app/api/health` and confirm `"status": "ok"` and `"database": "connected"`.
2. Visit `https://your-app.vercel.app` (Vercel provides HTTPS automatically — required by browsers for `navigator.geolocation`).
3. Test `/register` -> `/login` -> `/scanner`.
4. Confirm browser GPS permission prompt appears cleanly before executing scans and `/dashboard` displays your Scan History, Scan Location, and Fraud Reports.

---

## Troubleshooting

- **Login succeeds on Vercel but `/api/auth/me` immediately shows logged out:**
  - Verify `CLIENT_ORIGIN` on Vercel matches your exact `https://<your-app>.vercel.app` URL (no trailing slash).
  - Verify `COOKIE_SECURE=true` and `COOKIE_SAMESITE=lax` (same-origin) are set.
- **MongoDB Atlas connection timeout (`MongooseServerSelectionError`):**
  - Check **Network Access** in MongoDB Atlas allows `0.0.0.0/0` (for Vercel serverless IPs), and confirm special characters in your DB password are URL-encoded.
- **404 on `/api/*` or React Router page refresh in Vercel:**
  - Ensure [`vercel.json`](file:///D:/CyberShield/vercel.json) and [`api/index.js`](file:///D:/CyberShield/api/index.js) are committed to the repository.
- **Self-hosted Docker deployment:** See `docker-compose.yml`, `Dockerfile`, `nginx.conf`, and `ecosystem.config.cjs`.
