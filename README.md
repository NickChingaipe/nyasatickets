# NyasaTickets

NyasaTickets is a modern event discovery and ticketing platform for Malawi. It helps customers find and book events across Lilongwe, Blantyre, Mzuzu, Salima, Zomba, Mangochi, and Lake Malawi, while providing organizer and administrator workflows.

## Features

- Discover upcoming events by search, category, city, date range, and price
- View event details, ticket tiers, venue information, and terms
- Save events and manage purchased tickets
- Complete checkout with Malawi payment options
- Sign in and manage a customer profile
- Create and manage events through the organizer portal
- Manage venues, ticket tiers, staff invitations, attendees, and analytics
- Moderate events and verify organizers through the admin portal
- Scan QR codes for ticket validation
- Supabase-backed authentication and data storage
- Organizer application and approval workflow

## Tech Stack

- React 19
- TypeScript
- Vite 8
- Tailwind CSS 4
- Supabase
- Lucide React
- Motion

## Prerequisites

- Node.js 20 or newer
- npm, Bun, or another compatible package manager
- A Supabase project
- Supabase CLI, if you want to manage the database locally

## Getting Started

1. Install dependencies:

   ```bash
   npm install
   ```

   Alternatively, with Bun:

   ```bash
   bun install
   ```

2. Create a `.env` file in the project root:

   ```env
   SUPABASE_URL=https://your-project.supabase.co
   PUBLISHABLE_KEY=your-supabase-publishable-key
   ```

   The application reads these values through Vite configuration. Do not use a secret service-role key in browser environment variables.

3. Start the development server:

   ```bash
   npm run dev
   ```

   The app is available at `http://localhost:3000`.

## Supabase Setup

The application expects the event, venue, organizer, category, ticket, order, profile, and role tables used by `src/lib/supabase.ts`.

To use Supabase CLI locally:

```bash
supabase start
supabase db push
```

The migration in `supabase/migrations/` creates the public `event-images` and private `organizer-documents` storage buckets and their upload/read policies.

After applying the application's schema and required categories, local demo data can be loaded from:

```bash
supabase db reset
psql <connection-string> -f supabase/seeds/local_dev_events.sql
```

The seed is for local development only. It uses synthetic organizer and venue records and must not be run against production.

### PayChangu Mobile Money

Checkout uses PayChangu Direct Charge for Airtel Money and TNM Mpamba. The PayChangu secret is used only by Supabase Edge Functions; never add it to `.env`, browser code, or source control.

After confirming the linked Supabase project, apply the payment settlement migration and deploy both functions:

```bash
supabase db push
supabase functions deploy paychangu-initiate
supabase functions deploy paychangu-status
```

Set the test secret out of band in Supabase:

```bash
supabase secrets set PAYCHANGU_SECRET_KEY=YOUR_TEST_SECRET
```

Replace `YOUR_TEST_SECRET` locally with the PayChangu test secret. Do not commit the value or share it in chat. The browser sends the payment ID, selected mobile operator, and customer contact details; the Edge Functions load the authoritative order amount from Supabase, initiate the prompt, verify the provider result, and settle inventory only after a successful amount/currency/reference check. Payment status is polled while My Tickets is open. Complete an end-to-end test with PayChangu test credentials and a test phone before using production credentials.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite on port 3000 |
| `npm run build` | Create a production build in `dist` |
| `npm run preview` | Preview the production build |
| `npm run lint` | Run the TypeScript type checker |
| `npm run test:roles` | Run role precedence unit tests |
| `npm run test:auth` | Run Supabase pgTAP auth and RLS integration tests |

## Project Structure

```text
src/
  App.tsx                 Application state and route-style view switching
  components/
    auth/                 Authentication UI
    checkout/             Ticket checkout flow
    events/               Event cards and details
    layout/               Desktop and mobile navigation
    organizer/            Organizer creation and management dialogs
  views/                  Customer, organizer, and admin views
  lib/supabase.ts         Supabase client and application data operations
  data/categories.ts      Event category definitions
  types/                  Shared TypeScript types
supabase/
  migrations/             Supabase migration scripts
  functions/              Server-side PayChangu initiation and verification
  seeds/                  Local development seed data
public/                   Static images and favicon
```

## Development Notes

- The app falls back to an unconfigured state when valid Supabase environment variables are missing.
- Event and venue values are mapped to the application's shared `EventItem` type in `src/App.tsx`.
- Storage files under the `event-images` bucket must use the public image formats configured by the migration.
- Browser requests use the publishable Supabase key; authorization and row-level access must be enforced by Supabase policies.

## Production Build

```bash
npm run build
npm run preview
```

Deploy the generated `dist` directory to a static hosting provider with environment variables configured at build time.
