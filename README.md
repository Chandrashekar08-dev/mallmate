# MallMate – Your Smart Mall Companion

Mobile-first installable web app (PWA) for indoor mall navigation, accessible cross-floor routing, smart parking memory, QR location scanning, and mall staff administration.

## Prerequisites

- Node.js 20+
- A Supabase project
- (Optional) Google Gemini API key for AI intent parsing in the assistant

## Environment Variables

Create `.env.local` for frontend development:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
VITE_APP_URL=https://your-deployed-url.example
```

Supabase Edge Function secrets (set via Supabase CLI / Dashboard, never in frontend code):

- `GEMINI_API_KEY` – Google Gemini API key
- `GEMINI_MODEL` – e.g. `gemini-2.0-flash`

## Database Setup & Migrations

Apply the SQL migrations in `supabase/migrations/` in order using the Supabase CLI or SQL Editor:

1. `supabase/migrations/0001_schema.sql`
2. `supabase/migrations/0002_security_and_rpcs.sql`
3. `supabase/migrations/0003_storage.sql`

## Seed the Demo Mall

Set `SUPABASE_SERVICE_ROLE_KEY` in your shell and run:

```bash
npm run seed:demo
```

This creates **Orchid Central Mall (Demo)** (`orchid-central-demo`), uploads the 5 SVG floor plans (`B2`, `B1`, `G`, `L1`, `L2`) to the `floor-maps` bucket, and populates 54 places, navigation nodes/edges, parking zones, and 19 QR codes.

## Create the First Super Admin

1. Sign up in the app (`/auth`) with your admin email.
2. In the Supabase SQL Editor, insert your `super_admin` role:

```sql
insert into public.user_roles (user_id, role, mall_id)
select id, 'super_admin', null
from auth.users
where email = 'your-admin@example.com';
```

## Deploy Edge Functions

```bash
supabase functions deploy assistant-query --project-ref <your-ref>
supabase functions deploy analytics-rollup --project-ref <your-ref>
supabase secrets set GEMINI_API_KEY=<key> GEMINI_MODEL=gemini-2.0-flash --project-ref <your-ref>
```

Schedule `analytics-rollup` daily in Supabase Dashboard → Edge Functions / Cron.

## Run Tests

```bash
npm run typecheck
npm test
npm run build
npx playwright test
```

## Deploy the Site

1. Build the production bundle: `npm run build` (`dist/`).
2. Deploy `dist/` to any HTTPS static host (Vercel, Netlify, Cloudflare Pages).
3. Configure SPA fallback so all routes rewrite to `/index.html` (required for `/m/:slug/...`, `/q/:code`, and `/admin`).

## Demo Script

1. Open `/malls` and select **Orchid Central Mall (Demo)**.
2. Tap **Search**, type `Stride`, open **Stride Footwear**, and tap **Directions** to see the cross-floor route.
3. Toggle **Accessible** mode to verify the route uses Lift 1/2/3 instead of escalators/stairs.
4. Go to **Save my parking**, choose `B2`, `Zone C`, slot `124`, and save.
5. Open **Demo QR tools** (`/demo/qr`) and click **Simulate scan** on **North Exit** to trigger the Exit Reminder sheet.
6. Tap **Take me to my car**, view **Find My Car**, get directions back, and tap **I've found my car**.
