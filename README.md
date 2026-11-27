# Smart Expense Tracker

## Overview
A single‑user progressive web app that works **online and offline**. Data is stored locally in IndexedDB and synchronized with MongoDB Atlas when a network connection is available.

## Prerequisites
- Node.js (v20+ recommended)
- npm (comes with Node)
- MongoDB Atlas cluster (free tier works)

## Setup
1. **Clone / copy the project** to a folder.
2. In `backend/` run:
   ```bash
   npm install        # installs runtime deps (express, mongoose, etc.)
   ```
   *`nodemon` is optional for development.*
3. **Create a `.env` file** from the example:
   ```bash
   cp .env.example .env
   ```
   Fill in `MONGODB_URI` with your Atlas connection string and optionally change `PORT`.
4. Start the backend:
   ```bash
   npm start   # runs `node server.js`
   ```
   The API will be available at `http://localhost:<PORT>/api/expenses`.
5. Open `index.html` in a browser. The app registers a service worker, stores data in IndexedDB, and works offline.

## Project Structure
```
root/
├─ index.html           # PWA entry point
├─ style.css            # Global styles (blue‑white theme)
├─ script.js            # Front‑end logic (offline DB, sync, UI)
├─ sw.js                # Service worker for caching
├─ offline-db.js        # IndexedDB helper
├─ manifest.webmanifest # PWA manifest
├─ fonts/               # Local font files (Inter, Plus Jakarta Sans)
├─ vendor/              # Local third‑party libs (Chart.js)
├─ icons/               # SVG/PNG icons used by the UI
└─ backend/
   ├─ server.js        # Express entry point
   ├─ models/
   │   ├─ db.js        # MongoDB connection helper
   │   └─ Expense.js   # Mongoose schema (client‑generated UUID _id)
   └─ routes/
       └─ expenseRoutes.js  # CRUD + sync endpoints
```

## Development Notes
- Expenses get a **client‑side UUID** (`_id`) generated in the front‑end. This prevents duplicate records when syncing.
- All core features (add, edit, delete, search, filters, budget, charts) operate on IndexedDB first; the sync routine pushes pending changes to `/api/expenses/sync` when `navigator.onLine` becomes true.
- The service worker precaches all static assets (HTML, CSS, JS, fonts, Chart.js) for full offline capability.
- No CDN is used – fonts, Chart.js, and icons are stored locally.

## Scripts
- `npm start` – Run the server (`node server.js`).
- `npm run dev` – Run with nodemon (requires it installed globally or as a dev dependency).

## License
MIT
