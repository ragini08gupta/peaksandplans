# Peaks & Plans — Setup Guide

## Open in VS Code & run locally

```bash
# 1. Open this folder in VS Code
code peaks-plans

# 2. Install dependencies
npm install

# 3. Copy env file and add your Supabase keys
cp .env.example .env
# Then open .env and fill in your values (see Step 2 below)

# 4. Start the dev server
npm run dev
# Opens at http://localhost:5173
```

---

## Step 1 — Create Supabase project

1. Go to **https://supabase.com** → sign up free
2. New project → name it `peaks-and-plans` → region: **South Asia (ap-south-1)**
3. Wait ~2 min for it to boot

---

## Step 2 — Add your keys to .env

In Supabase → **Settings → API**, copy:

```
VITE_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIs...
```

Paste into your `.env` file.

---

## Step 3 — Run the database schema

1. Supabase dashboard → **SQL Editor** → New query
2. Open `supabase_schema.sql` from this folder
3. Paste the entire contents → click **Run**

---

## Step 4 — Create storage buckets

Supabase → **Storage** → New bucket:
- `project-files` → Public: ✅
- `dpr-photos` → Public: ✅

---

## Step 5 — Run the app

```bash
npm run dev
```

Sign up with your email → you're the Principal Architect.

---

## Deploy to production (Vercel)

```bash
npm run build
# Then drag the dist/ folder to vercel.com
# Or: npx vercel deploy
```

Add your two env vars in Vercel → Settings → Environment Variables.

---

## Project structure

```
src/
├── components/
│   ├── auth/        AuthPage.jsx
│   ├── layout/      Sidebar.jsx, Topbar.jsx
│   ├── board/       Board.jsx (Kanban + task detail)
│   ├── gantt/       Timeline.jsx
│   ├── dpr/         DPR.jsx (offline-capable)
│   ├── files/       Files.jsx (version control)
│   ├── materials/   Materials.jsx (BOQ)
│   ├── team/        Team.jsx (permissions)
│   ├── dashboard/   Dashboard.jsx
│   └── ui/          index.jsx (Button, Card, Modal, etc.)
├── context/
│   ├── AuthContext.jsx
│   └── ProjectContext.jsx
├── hooks/
│   └── useSupabase.js   (all DB operations + realtime)
└── lib/
    └── supabase.js      (client init)
```
