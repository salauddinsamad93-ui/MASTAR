# MASTAR — MASTAR WEB SELLER & MASTAR Storefront

Full local setup combining **MASTAR WEB SELLER** (`mastar-web-seller`) and the **MASTAR Customer Storefront + Express/AI Server** (`mastar`), powered by a shared Supabase project (`svmmsqdthcalkuctnkbn`).

## Apps in this workspace
- **`mastar-web-seller/`** — Active MASTAR WEB SELLER Admin Panel (Vite + React 19 + TypeScript + Tailwind v4, default port `3000`)
- **`mastar/`** — Active MASTAR Customer Storefront & Express/Gemini AI Server (Vite + React 19 + TypeScript + Express, port `3001` via `.env`)
- **`supabase/migrations/0001_initial_schema.sql`** — Full idempotent SQL schema (16 tables, indexes, RLS policies, 3 storage buckets, Realtime publications, seed data)

## Local Setup

1. **Install dependencies** (use `--legacy-peer-deps` due to upstream `esbuild@0.25` vs `vite@8` optional peer constraint):
   ```powershell
   cd mastar-web-seller
   npm install --legacy-peer-deps

   cd ..\mastar
   npm install --legacy-peer-deps
   ```

2. **Configure environment variables** (copy `.env.example` to `.env` in each app and set your Supabase URL & publishable key; optionally set `GEMINI_API_KEY` for AI features).

3. **Database setup:** Run `supabase/migrations/0001_initial_schema.sql` in your Supabase SQL Editor.

4. **Run both apps locally:**
   - Seller Admin Panel (`http://localhost:3000`):
     ```powershell
     cd mastar-web-seller
     npm run dev
     ```
   - Customer Storefront + API Server (`http://localhost:3001`):
     ```powershell
     cd mastar
     npm run dev
     ```

5. **Production build:**
   ```powershell
   npm run build
   ```

## Deploy on Render (Blueprint)

This repository includes [render.yaml](render.yaml) to deploy both apps together:

- **`mastar-storefront`** (Node Web Service, `rootDir: mastar`) — serves the customer storefront and `/api/*` Express/AI API (health check: `/api/health`).
- **`mastar-web-seller`** (Static Site, `rootDir: mastar-web-seller`) — serves the seller admin panel and rewrites `/api/*` to `mastar-storefront` and `/*` to `/index.html`.

Steps:
1. Go to **Render Dashboard → New → Blueprint** and connect `https://github.com/watchknight/MASTAR`.
2. Fill in the prompted environment variables (Supabase URL/anon key, optional `SUPABASE_SERVICE_ROLE_KEY`, optional `GEMINI_API_KEY`, and `APP_URL` / `VITE_STOREFRONT_URL` set to your deployed `mastar-storefront` URL).
3. If Render gives `mastar-storefront` a different hostname (e.g. `mastar-storefront-xxxx.onrender.com`), update the `/api/*` rewrite destination in `render.yaml` (or under **Redirects/Rewrites** in Render).
4. **Persistence note:** On Render's free plan, local disk is ephemeral, so `.data/customer_auth.json` and `.data/guest_chat_threads.json` reset on redeploy/restart (`SESSION_SECRET` is auto-generated and persists via env var). For persistent customer auth files on a paid plan, attach a Render Disk and set `DATA_DIR` to the mount path (e.g. `/var/data`).
