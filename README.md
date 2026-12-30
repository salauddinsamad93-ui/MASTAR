# MASTAR — MASTAR WEB SELLER & MASTAR Storefront

Full local setup combining **MASTAR WEB SELLER** (`vexiso-seller`) and the **MASTAR Customer Storefront + Express/AI Server** (`Sellora_v1`), powered by a shared Supabase project (`svmmsqdthcalkuctnkbn`).

## Apps in this workspace
- **`vexiso-seller/`** — Active MASTAR WEB SELLER Admin Panel (Vite + React 19 + TypeScript + Tailwind v4, default port `3000`)
- **`Sellora_v1/`** — Active MASTAR Customer Storefront & Express/Gemini AI Server (Vite + React 19 + TypeScript + Express, port `3001` via `.env`)
- **`supabase/migrations/0001_initial_schema.sql`** — Full idempotent SQL schema (16 tables, indexes, RLS policies, 3 storage buckets, Realtime publications, seed data)

## Local Setup

1. **Install dependencies** (use `--legacy-peer-deps` due to upstream `esbuild@0.25` vs `vite@8` optional peer constraint):
   ```powershell
   cd vexiso-seller
   npm install --legacy-peer-deps

   cd ..\Sellora_v1
   npm install --legacy-peer-deps
   ```

2. **Configure environment variables** (copy `.env.example` to `.env` in each app and set your Supabase URL & publishable key; optionally set `GEMINI_API_KEY` for AI features).

3. **Database setup:** Run `supabase/migrations/0001_initial_schema.sql` in your Supabase SQL Editor.

4. **Run both apps locally:**
   - Seller Admin Panel (`http://localhost:3000`):
     ```powershell
     cd vexiso-seller
     npm run dev
     ```
   - Customer Storefront + API Server (`http://localhost:3001`):
     ```powershell
     cd Sellora_v1
     npm run dev
     ```

5. **Production build:**
   ```powershell
   npm run build
   ```
