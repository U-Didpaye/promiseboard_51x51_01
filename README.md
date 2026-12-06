# PromiseBoard

**Every repair. One clear update.**  
51X51 Challenge — Project 01 | Built by Ujwal Didpaye

PromiseBoard is a multi-tenant-capable repair-management platform for **laptop**, **desktop**, and **mobile phone** repair shops. It connects **Shop Owners**, **Technicians**, and **Customers** in one structured workflow built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, and **Supabase** (PostgreSQL, Auth, Storage, and Row Level Security).

---

## Key Features

- **Owner Workspace (`/owner/*`)**:
  - Shop registration (`/register-shop`) with automatic Owner role binding.
  - Real-time operational overview (active repairs, awaiting approval, waiting for parts, overdue/at-risk repairs, technician workload).
  - Collision-safe repair intake (`/owner/repairs/new`) generating unique `PB-26001`-style job IDs and cryptographically unpredictable tracking links.
  - Technician invitations (`/owner/technicians`) with 48-hour one-time invite tokens and specialization tracking (`laptop`, `desktop`, `mobile`, `multiple`).
  - Versioned quotation review & publication in **INR (`₹`)**, transfer management with Owner override, Recharts analytics, customer directory, and shop settings.
- **Technician Workspace (`/technician/*`)**:
  - Strictly scoped to assigned repairs (enforced by both server queries and Supabase RLS).
  - Separate **Internal Bench Notes** vs. **Customer-Visible Updates**.
  - Private attachment uploads (intake photos, progress photos, diagnostic PDFs).
  - Estimate proposals and technician-to-technician transfer requests (assignment never changes until accepted by recipient or overridden by Owner).
- **Mobile-First Customer Tracking (`/track/[token]`)**:
  - No customer account required.
  - Protected by unique tracking link + registered mobile number + **6-digit random access PIN** (hashed with SHA-256, constant-time comparison, rate limiting, failed-attempt lockout, and HMAC-signed HttpOnly session cookies).
  - Chronological customer-visible timeline and versioned quotation approval/rejection/clarification.
- **15-Day Post-Closure Retention & Cleanup (`/api/cron/retention`)**:
  - Countdown begins **only** when a repair reaches `Delivered` or `Cancelled`.
  - Active repairs are never deleted automatically.
  - Scheduled cleanup revokes tracking tokens & verification sessions, deletes associated files from Supabase Storage (`repair-attachments`), and anonymizes customer-identifiable records.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, React 19, TypeScript strict mode)
- **Styling & UI**: Tailwind CSS v4 (emerald-green design system), Lucide React, Recharts, Sonner
- **Validation**: React Hook Form + Zod
- **Backend & Data**: Supabase PostgreSQL, Supabase Auth (`@supabase/ssr`), Supabase Storage, Row Level Security (RLS)
- **Testing**: Vitest

---

## Setup & Environment Variables

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure `.env.local`**:
   Copy `.env.example` to `.env.local` and provide your credentials:
   ```bash
   cp .env.example .env.local
   ```
   Required variables:
   - `NEXT_PUBLIC_APP_URL` — e.g. `http://localhost:3000` (or your Vercel URL)
   - `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon/publishable key
   - `SUPABASE_SERVICE_ROLE_KEY` — Server-side only (never expose to client)
   - `CUSTOMER_SESSION_SECRET` — Random 32+ char secret for signing customer verification session cookies
   - `CRON_SECRET` — Secret protecting `GET` / `POST /api/cron/retention`

   Optional external delivery provider (marked as **Unconfigured** in UI until set):
   - `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM_ADDRESS`

3. **Run Database Migrations**:
   Execute the SQL files in order in your Supabase SQL Editor or via Supabase CLI:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_storage.sql`
   - `supabase/migrations/0003_harden_repair_jobs_rls.sql`
   - `supabase/migrations/0004_customer_access_pin.sql`
   - `supabase/migrations/0005_grant_schema_privileges.sql`

4. **Optional Demo Seed Data**:
   After registering your first shop via `/register-shop`, you may run `supabase/seed_demo.sql` in the Supabase SQL Editor to populate clearly marked demo repairs (`is_demo = true`).

5. **Run Development Server & Checks**:
   ```bash
   npm run dev
   npm test
   npm run typecheck
   npm run lint
   npm run build
   ```

---

## Deployment (Vercel)

1. Push this repository to GitHub and import it into Vercel.
2. Add all environment variables from `.env.example` to Vercel Project Settings.
3. `vercel.json` configures a daily cron job (`0 2 * * *` UTC) targeting `/api/cron/retention`. Ensure `CRON_SECRET` is set in Vercel.

## Retention & Provider Limitations

- **Database Backups**: Automated Supabase point-in-time/daily backups retain historical snapshots according to your Supabase plan's backup window.
- **Email Delivery**: When `EMAIL_PROVIDER` is not configured, PromiseBoard records email delivery attempts as `unconfigured` and never fakes successful delivery.
- **Customer Access PIN**: Access uses a unique tracking link + registered mobile number + 6-digit access PIN shared separately by the shop (it does not claim automated SMS phone ownership verification).
- **Rate Limiting Scope**: The HTTP endpoint rate limiter (`src/lib/security/rate-limit.ts`) uses process-local memory and is not shared globally across distributed Vercel serverless instances or cold starts. Customer PIN brute-force protection is additionally enforced in PostgreSQL via `tracking_tokens.pin_failed_attempts` and `pin_locked_until`. For distributed multi-region IP rate limiting in production, pair with a shared store such as Upstash Redis.
