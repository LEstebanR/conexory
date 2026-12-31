# Conexory — Guide for AI agents

## Critical warning: Next.js 16

This app uses **Next.js 16.4.6** — a version with breaking changes relative to 15.x. Before writing any code related to routing, metadata, headers or caching, read the relevant guide in `node_modules/next/dist/docs/`. Do not assume the behavior of earlier versions.

Key changes already present in this project:
- `headers()`, `cookies()`, `params` and `searchParams` are **Promises** — always use `await`
- Turbopack is the default bundler in dev (`next dev` with no flags)

---

## What this project is

**Conexory** (`conexory.com`) is a SaaS for real estate agents in Colombia. It lets agents create property listings, get a unique link per property, and share it via WhatsApp with a rich preview (OG image). The agent doesn't need to know anything about technology — full flow in under 60 seconds.

**Target market:** independent real estate agents in Colombia.
**Business model:** Freemium — Free (3 properties), Pro ($49,900 COP/month, 50 properties) and Custom (by contact). Plan limit details in the "Plans and limits" section. **A working payment gateway is part of the MVP.**

---

## Full stack

| Layer | Technology | Version |
|---|---|---|
| Framework | Next.js (App Router) | 16.4.6 |
| UI | React | 19.2.4 |
| Language | TypeScript | 5 |
| Styling | Tailwind CSS | 4 |
| Components | Radix UI + Lucide React | — |
| Auth | better-auth | 1.7.30 |
| ORM | Prisma | 5 |
| Database | PostgreSQL (Neon serverless) | — |
| Storage | Vercel Blob | 2.4.0 |
| Blog | Markdown with gray-matter + marked | — |
| Notifications | Sonner (toasts) | 2.0.7 |
| Package manager | Bun | — |
| Deploy | Vercel | — |

---

## Project structure

```
app/
  page.tsx                          # Public landing (redirects to /dashboard if there's a session)
  layout.tsx                        # Root layout with global metadata
  globals.css                       # CSS variables, brand-* tokens, reset
  blog/
    page.tsx                        # Post listing
    [slug]/page.tsx                 # Individual post
  contacto/page.tsx
  cookies/page.tsx
  precios/page.tsx                  # Free and Pro plans
  privacy/page.tsx
  terms/page.tsx
  login/page.tsx
  register/page.tsx
  p/[slug]/page.tsx                 # Public property view (no login)
  dashboard/
    layout.tsx                      # Layout with sidebar
    page.tsx                        # Agent's property listing + stats
    properties/
      new/
        page.tsx                    # New property form (Client Component)
        actions.ts                  # Server Action: createProperty
        image-upload.tsx            # Upload to Vercel Blob
      [id]/
        page.tsx                    # Property detail in dashboard
        actions.ts                  # Server Action: deleteProperty, togglePublished
        edit/
          page.tsx
          edit-form.tsx
          actions.ts                # Server Action: updateProperty
        property-actions.tsx        # Action buttons (Client Component)
        share-panel.tsx             # WhatsApp share panel
  api/
    auth/[...all]/route.ts          # better-auth handler
    upload/route.ts                 # Vercel Blob handler
components/
  dashboard/sidebar.tsx
  features.tsx
  footer.tsx
  hero.tsx
  how-it-works.tsx
  image-upload.tsx                  # Reusable photo upload component
  legal-layout.tsx
  navbar.tsx
  property-carousel.tsx
  property-preview.tsx
  signup-cta.tsx
  stats.tsx
  ui/
    badge.tsx
    button.tsx
    input.tsx
lib/
  auth.ts                           # better-auth configuration (server)
  auth-client.ts                    # better-auth client (browser)
  blog.ts                           # Utilities to read Markdown posts
  prisma.ts                         # PrismaClient singleton
  utils.ts                          # cn() and helpers
content/blog/                       # Markdown posts (frontmatter: title, date, description, slug)
prisma/schema.prisma                # Database schema
```

---

## Database (Prisma schema)

### Main models

**`User`** — real estate agent
- `id`, `name`, `email` (unique), `emailVerified` (default false), `image?`
- Relation: `properties Property[]`

**`Property`** — property listing
- `id`, `userId`, `title`, `slug` (unique), `type`, `price` (Decimal 15,2)
- `city`, `neighborhood?`, `area?` (Float), `bedrooms?`, `bathrooms?`, `parking?`
- `description?`, `images` (String[]), `shares` (Int default 0)
- `published` (Bool default true), `createdAt`, `updatedAt`

**Auth tables:** `Session`, `Account`, `Verification` (required by better-auth)

### Valid property types

`apartment` | `house` | `office` | `commercial` | `lot` | `warehouse`

### Prisma conventions

- Always use `prisma` from `lib/prisma.ts` (singleton with `globalThis`)
- Price is stored as `Decimal` — call `.toNumber()` for JS operations
- `onDelete: Cascade` on all `User` relations

### Migrations

The database is under **Prisma Migrations** control (with a baselined `0_init` migration). For any schema change, generate a migration (`bunx prisma migrate dev`) and commit it — **never use `prisma db push`**, it would break the history.

- Vercel builds with `scripts/vercel-build.sh` (`buildCommand` in `vercel.json`), which runs `prisma migrate deploy` **before** `next build`. The package `build` script is just `next build`: a local build never migrates.
  - **Production** always migrates (against the production database).
  - **Previews** migrate the dev database only when `prisma/migrations` changed since the branch's last deployment (`VERCEL_GIT_PREVIOUS_SHA`); with no previous SHA they migrate. This avoids every preview build running migrations concurrently against the shared dev database.
  - `CHECKPOINT_DISABLE=1` is set in the build to skip Prisma's telemetry call.
- That's why Vercel's *Preview/Development* environments point at a separate **dev database** (not production): so a preview deploy applies the migration to dev, never to prod. Only *Production* uses the real database. When touching `DATABASE_URL`/`DIRECT_URL` in Vercel, respect that scoping.
- **Never run migrations against the production database by hand.** They only run through a production deploy.

#### Expand/contract: every migration must be compatible with the code already in production

The migration is applied during the build, so for a while the **previous** deployment keeps serving traffic against the **new** schema (until the new one is promoted; forever if `next build` fails afterwards). A migration must therefore never break the code that's currently live:

1. **Expand** (PR 1): only additive changes — new tables, nullable columns or columns with a default, new indexes. Deploy the code that writes/reads the new shape.
2. **Contract** (later PR, once nothing live uses the old shape): drop or rename columns, add `NOT NULL`, remove tables.

A rename is never one step: add the new column → write to both / backfill → switch reads → drop the old column in a later deploy.

#### If a migration fails

- `prisma migrate deploy` fails → the build fails → the deployment is never promoted; the previous deployment keeps serving traffic. Prisma records the migration as failed in `_prisma_migrations` and **blocks every later deploy** until it's resolved. Don't assume the failed script was fully rolled back: check which of its statements were applied.
- Fix: read the build log, inspect the schema, then resolve the failed migration (`prisma migrate resolve --rolled-back <name>` if nothing remains applied, `--applied <name>` if it was completed by hand) and ship a corrected migration in a new PR. Against production, the owner does this deliberately — an agent never does.
- If `next build` fails **after** the migration succeeded, the schema is already migrated and the old code is serving on it — that's exactly the case expand/contract makes safe. Fix the build and redeploy.

#### Rollback

- Vercel **Instant Rollback** only swaps the code: it **doesn't revert the schema**. It's safe as long as the migration was expand-only (the old code ignores the new columns/tables).
- To revert a schema change, write a **new migration** that undoes it (roll forward). Never edit or delete a migration that's already applied, and never touch `_prisma_migrations` by hand.

---

## Authentication (better-auth)

- **Methods:** email/password + Google OAuth
- **Account linking enabled** — a user can have email and Google linked
- **Session:** expires in 7 days, refreshes if older than 1 day, cookie cached for 5 min
- **Get the session in a Server Component:**
  ```ts
  const session = await auth.api.getSession({ headers: await headers() })
  ```
- **Protect routes:** redirect to `/login` if there's no session, to `/dashboard` if there already is one
- `emailVerified` exists in the schema but **is not currently validated**
- **Email/password goes through Server Actions**, not client-side calls: `app/login/actions.ts` and `app/register/actions.ts` call `auth.api.signInEmail`/`signUpEmail`, validate with Zod, and map `APIError` (`better-auth/api`). The forms use `useActionState` + `<form action>` so submission works via progressive enhancement (Enter submits without depending on hydration). **Google OAuth is client-side** (`signIn.social`, redirect flow).
- **`nextCookies()` is the last plugin in `lib/auth.ts`** — it's what lets Server Actions write the session cookie via `next/headers`. Don't reorder or remove it.

---

## Patterns and conventions

### Server Actions

- Every write route has its `actions.ts` in the same folder as the page
- Actions are `async function`s exported with `"use server"`
- Currently **no Zod validation** — don't replicate this pattern in new code, all new code must validate with Zod

### Components

- **Server Components** by default — only use `"use client"` when strictly necessary (interactivity, hooks, browser events)
- The new/edit property form is a Client Component because of local state complexity
- Atomic UI components in `components/ui/` — prefer extending these before creating new ones
- Dropdowns always use `Select` from `components/ui/select.tsx` (`variant="field"` in forms, `"pill"` in filters), never a raw `<select>`

### Styling (Tailwind CSS 4) — monochrome design system (Uber)

The system is **monochrome white/black/grays**, inspired by Uber (see `DESIGN.md` at the root). **There's no second accent color**: black is the only conversion color.

- **Semantic tokens** (defined in `globals.css` via `@theme`): `ink` (#000, text and CTAs), `body` (#5e5e5e, secondary text), `mute` (#afafaf, placeholders/fine print), `canvas` (#fff), `canvas-soft` (#efefef, chips/soft surfaces), `canvas-softer` (#f3f3f3), `surface-pressed`, `hairline`/`hairline-strong` (borders), `elevated` (#282828, hover on black). Use them as `bg-ink`, `text-body`, `border-hairline`, etc.
- **`brand-50…950` is now a neutral gray ramp** anchored on black (`brand-950` = #000). It exists so legacy code degrades to grays; new code should prefer the semantic tokens.
- **Primary CTAs/actions are always black** (`bg-ink`; the `default` `Button` already is). Signature shape: **pill** (`rounded-full`) on every interactive element. Cards in `rounded-2xl`.
- **Do not introduce accent colors** (green, blue, etc.). WhatsApp green (`#25D366`) is only allowed in a real product context (contact button in the app/public view), **never in the landing/marketing pages** — there, WhatsApp buttons are black.
- Warning/limit states use the `warning-*` token (an amber scale in `@theme`) for the **surface/notice**, not for the button. Errors and destructive actions use the `danger-*` token (a red scale in `@theme`): `text-danger-600` for error text on white, `text-danger-700` on `bg-danger-50` notices (with `border-danger-200`), `border-danger-500` for invalid inputs, `bg-danger-600` for destructive buttons. Success states stay monochrome (ink). Don't hardcode `red-*`, `green-*`, `amber-*`, `blue-*`, `violet-*` or colors outside the palette.
- **Typography**: every `h1`–`h3` uses Bricolage Grotesque (`--font-display`, set as a base rule in `globals.css`); running text stays on `font-sans` (Inter). For a headline-styled element that isn't a heading, add `font-display`.
- **Marketing animations**: `animate-fade-up`/`animate-fade-in` (entrance); the `components/reveal.tsx` component applies fade-up on entering the viewport (respects `prefers-reduced-motion`). The landing's feature cards stack with `.deck`/`.deck-card` (CSS sticky + scroll-driven animations in `globals.css`); no ancestor can use `overflow-hidden`, only `overflow-clip`, or the stacking breaks.
- **Don't use `tailwind.config.js`** — Tailwind 4 config lives in the CSS via `@theme`
- Composition utility classes: use `cn()` from `lib/utils.ts` (clsx + tailwind-merge)

### Property images

- Uploaded to **Vercel Blob** via `POST /api/upload`
- `lib/property-photos.ts` validates, compresses and stores every photo (web upload and MCP). Don't duplicate that pipeline. sharp can't decode HEIC, so `lib/heic.ts` converts iPhone photos first
- ChatGPT attachments arrive through the MCP tool `upload_property_image`: ChatGPT fills in the file input listed in `_meta["openai/fileParams"]` with a temporary `download_url`. `lib/mcp/attached-image.ts` only downloads from ChatGPT's file host (SSRF guard).
- Claude attachments arrive through `attach_property_photo` (`lib/mcp/photo-tool.ts`), with MCP's experimental `io.modelcontextprotocol/files` extension: the first call answers a signed upload URL, Claude sends the file to `app/api/mcp/uploads/[token]`, and the second call adds it. Only the user ids in `MCP_FILE_UPLOAD_TEST_USERS` see it, because Claude only sends files to connectors published in its directory. Max 4.5 MB per photo (Vercel's request body limit)
- Stored as an array of URLs in `Property.images`; the first one is the cover. Add to it with `addPropertyPhoto()`, which is safe when several photos arrive at once
- Photo limit **per plan**: 10 (Free) / 20 (Pro). Lives in `lib/plans.ts` and is enforced server-side in the actions; the uploader (`components/image-upload.tsx`) receives `maxImages` as a prop.

### Plans and limits

- Three plans: **Free** (3 active properties, 10 photos/property), **Pro** (50 properties, 20 photos/property), **Custom** (teams/agencies, by contact, no limit).
- The only plan flag is `User.isPremium` (boolean), exposed in the session — server-side via `getSession`, client-side via `useSession` (auth-client uses `inferAdditionalFields` to type it). There's no flag for "Custom": it's managed by contact.
- Limits live in `lib/plans.ts` (`propertyLimit()` / `photoLimit()`) — **single source of truth**. Never hardcode the numbers (3/50, 10/20); derive them from there both in UI and enforcement.
- The Pro price is `PRO_PRICE_COP` / `PRO_PRICE_LABEL` in the same file. There's no plan object in Mercado Pago: each subscription stores the amount it was created with, so a price change only reaches new subscriptions unless the existing ones are updated there.
- Real enforcement happens in the server actions, gated on `isPremium`. Zod validation uses the **absolute ceiling** (Pro limit); the per-plan limit is applied by the action.

### Blog

- Posts in `content/blog/*.md` with frontmatter: `title`, `date`, `slug`, `description`
- Reading functions in `lib/blog.ts`
- Rendered with `marked` (HTML from Markdown)

### Comments

- **Avoid comments.** Prefer self-explanatory code (clear names, small functions). Only comment what the code can't express: the *why* behind a non-obvious decision, not the *what*.
- Code comments are **in English**, even though the UI and user-facing strings are in Spanish.

### URLs and domain

- The canonical public URL is resolved with `getAppUrl()` (`lib/urls.ts`): `APP_URL` → `VERCEL_PROJECT_PRODUCTION_URL` → `VERCEL_URL` → `localhost`. Use it for every absolute link (public link `/p/[slug]`, `metadataBase`/OG, sitemap, robots). **Never hardcode the URL or read `NEXT_PUBLIC_APP_URL`.**
- **Auth is different:** better-auth's `baseURL`/origin check needs the **current deploy's host**, not the canonical one — client-side `window.location.origin`, server-side `authBaseURL()` (`lib/oauth.ts`) derives it from `VERCEL_URL` on previews (+ `trustedOrigins` so they pass the origin check) and from `VERCEL_PROJECT_PRODUCTION_URL` in production, because the base is also the OAuth issuer and must not change between deploys. Don't use `getAppUrl()` for auth.
- URL env vars can come through **empty** (`""`) in some Vercel scopes; when deriving, treat `""` as absent (use `||`, not `??`).

---

## Environment variables

See `.env.example` for the full list. The critical ones:

| Variable | Use |
|---|---|
| `DATABASE_URL` | Pooled connection to Neon (for Prisma in edge/serverless) |
| `DIRECT_URL` | Direct connection to Neon (for migrations) |
| `BETTER_AUTH_SECRET` | Session signing |
| `BETTER_AUTH_URL` | Auth base and OAuth issuer (`lib/oauth.ts` → `authBaseURL()`). **Required locally** (`http://localhost:3000`): the OAuth provider plugin fails at init without a static URL. On Vercel it's optional: production derives it from `VERCEL_PROJECT_PRODUCTION_URL` (stable issuer), previews from `VERCEL_URL` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob (the SDK reads it on its own) |
| `MCP_FILE_UPLOAD_TEST_USERS` | Comma-separated user ids that see `attach_property_photo` before launch; empty means nobody |
| `POSTHOG_QUERY_KEY` / `POSTHOG_PROJECT_ID` | Read-only PostHog access (scope `query:read`) for the traffic and errors in `/admin`; if missing, those sections show no data |
| `GOOGLE_AI_API_KEY` | Google AI Studio (Gemini Flash, free tier) to improve the WhatsApp message with AI; if missing, the action returns a friendly error |

> The app's public URL is **not** configured via env var: it's derived at runtime with `getAppUrl()` from the variables Vercel injects (`VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL`). `APP_URL` is only used as an override for a custom domain.

---

## Test account (development)

To log in and test flows locally (browser, e2e, manual checks), use the dev test account whose credentials live in `.env` as `DEV_TEST_EMAIL` / `DEV_TEST_PASSWORD` (gitignored, copied into every worktree). Read them from there — **never write the actual values into tracked files**, this repo is public. It only exists in the dev database, never use it against production.

## Development commands

```bash
bun dev          # Start the dev server
bun run build    # next build (no migrations; on Vercel, scripts/vercel-build.sh migrates first)
bun lint         # ESLint
bunx prisma migrate dev   # New migration
bunx prisma studio        # Database GUI
```

If CI's `Test in random order` step fails, reproduce it locally with `bun run test --randomize --seed=<n>` (the seed is printed in the step's log).

---

## Work tracking: Linear + GitHub Issues

The project lives with **two tracking systems**: Linear (older issues, historically managed there) and **GitHub Issues** (new issues created by Luis, since Linear's free plan hit its cap). Pending Linear issues keep living there — they aren't migrated retroactively. Every new issue Luis manages goes to GitHub; his partner can keep using Linear if that's more comfortable for him. To create a well-formed GitHub issue, use the `/create-gh-issue` skill (template in `.github/ISSUE_TEMPLATE/tarea.md`).

## Git conventions

### Branch names

The format depends on where the issue driving the change lives:

```
{type}/LES-{number}-{short-description}     # issue lives in Linear
{type}/{short-description}                  # issue lives in GitHub (no number)
```

| Part | Valid values |
|---|---|
| `type` | `feat` · `fix` · `refactor` · `chore` · `docs` |
| `LES-{number}` | Linear issue ID, only if the issue lives there |
| `short-description` | kebab-case, max 5 words, in English |

**Correct examples:**
```
feat/LES-149-plan-pro-subscriptions
fix/LES-155-zod-validation-actions
chore/migrate-mercadopago
refactor/listing-type-field
```

The `.github/workflows/branch-name.yml` workflow validates this format on every PR and fails if it isn't met. Agent branches (`cursor/{short-description}`, `claude/{short-description}`) and Dependabot branches (`dependabot/...`) are also accepted.

### Pull Requests

**Title:** `{type}: short description in imperative mood` (add `(LES-{number})` only if the issue is in Linear)

```
feat(LES-149): add Pro plan subscription flow with Wompi
chore: migrate recurring billing to Mercado Pago
```

**Description:** use the template in `.github/pull_request_template.md`. Always include:
- What the PR does (1-3 sentences)
- Related issue — Linear link (`Closes:`) or `Closes #{number}` if the issue is on GitHub (auto-closes it on merge)
- Steps to test it
- Changelog entry, if agents will notice the change: on merge, `.github/workflows/usechangelog.yml` sends it to UseChangelog as a draft that Luis publishes. Write it with the `changelog-entry` skill; leave `Title:` empty for internal changes
- Build, types and migrations checklist

---

## What NOT to do

- Don't use `tailwind.config.js` — config goes in `globals.css`
- Don't create Server Actions without validating input (use Zod)
- Don't forget `await` on `headers()`, `cookies()` and `params`/`searchParams` (they're Promises in Next.js 16)
- Don't hardcode `"En venta"` ("For sale") — properties can be for rent or for sale/rent
- Don't expose `userId` on public routes — the public view `/p/[slug]` must not leak agent data
- Don't read `NEXT_PUBLIC_APP_URL` or hardcode the app's URL — use `getAppUrl()` from `lib/urls.ts`
- Don't write comments unless they clarify something non-obvious; when needed, in English
- Don't invoke the built-in `/code-review` skill (it spawns 5 subagents and is expensive) — every code review in this repo, of a diff, branch or PR, goes through `/review-conexory`
