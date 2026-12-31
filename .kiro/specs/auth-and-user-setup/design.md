# Design Document: Authentication & User Setup

## Overview

This feature adds Sign In and Sign Up pages to the AI Agentic Notebook application, backed by CloudHike Auth. It supports email/password and Google authentication, stores session tokens in HTTP-only cookies (server-set, never exposed to page scripts), and persists new user records in the application's own `users` table on successful registration. The existing `posts` table schema is removed, as it is not part of this application.

**Key decisions:**

- CloudHike Auth is a plain HTTP API — no SDK library to install. All calls are made from server-side route handlers using `fetch`.
- Tokens are stored in an HTTP-only, `SameSite=Lax` cookie named `session` set by the Next.js server, not by client JS.
- Google sign-in uses CloudHike's shared OAuth app via a browser navigation to `{AUTH_URL}/social/google?to=<callback>`. The token is returned in the URL fragment on the callback page and exchanged for the cookie via a server route.
- New users are upserted into the application's Drizzle-managed `users` table after every successful sign-up or social sign-in.
- Session validation on protected pages reads the cookie from the server and calls `GET {AUTH_URL}/get-session`.

---

## Glossary

| Term | Definition |
|---|---|
| **CloudHike Auth** | CloudHike's hosted HTTP authentication API, accessed at `AUTH_URL` |
| **AUTH_URL** | Base URL of the CloudHike auth API; safe to use in browser-side code |
| **AUTH_PUBLISHABLE_KEY** | Sent as `x-api-key` on every request; identifies the project; safe in browser code |
| **AUTH_SECRET_KEY** | Unlocks admin endpoints; server-only; never sent to the browser |
| **session cookie** | HTTP-only cookie named `session` holding the CloudHike token |
| **users table** | Application-level Postgres table managed by Drizzle ORM holding `id`, `name`, `email`, `createdAt` |
| **OAuth callback page** | `/auth/callback` — a client component that reads the token from the URL fragment and exchanges it for an HTTP-only cookie |

---

## Architecture

```mermaid
flowchart TD
    Browser -->|form submit| NextServer["Next.js Route Handlers\n(app/api/auth/*)"]
    Browser -->|GET navigation| CloudHikeAuth["CloudHike Auth API\n(AUTH_URL)"]
    CloudHikeAuth -->|redirect with #token| OAuthCallback["/auth/callback (client)"]
    OAuthCallback -->|POST token| NextServer
    NextServer -->|fetch POST /sign-up/email\nfetch POST /sign-in/email\nfetch GET /get-session\nfetch POST /sign-out| CloudHikeAuth
    NextServer -->|Set-Cookie: session| Browser
    NextServer -->|INSERT/UPSERT users| Postgres[(Postgres\nusers table)]
    ProtectedPage -->|read cookie, call get-session| NextServer
```

**Request flow for email sign-up:**
1. Browser submits the sign-up form → `POST /api/auth/sign-up`.
2. Route handler calls `POST {AUTH_URL}/sign-up/email` with `{ name, email, password }` and `x-api-key`.
3. On success, inserts/upserts the user into the `users` table via Drizzle.
4. Responds to the browser with a redirect to `/dashboard` (no cookie set yet — CloudHike handles its own session on sign-in).

**Request flow for Google sign-in:**
1. User clicks "Continue with Google" — browser navigates to `{AUTH_URL}/social/google?to=<origin>/auth/callback`.
2. CloudHike redirects the browser back to `/auth/callback#token=<tok>`.
3. Client JS reads the fragment, clears it from the URL, then POSTs `{ token }` to `POST /api/auth/session`.
4. Route handler calls `GET {AUTH_URL}/get-session` to verify the token, upserts the user in `users`, then sets the HTTP-only `session` cookie and redirects to `/dashboard`.

---

## Components and Interfaces

### `lib/auth.ts` — CloudHike API helpers (server-only)

```ts
// All calls run server-side only.
export async function signUp(name: string, email: string, password: string): Promise<{ token: string; user: CloudHikeUser }>
export async function signIn(email: string, password: string): Promise<{ token: string; user: CloudHikeUser }>
export async function getSession(token: string): Promise<{ user: CloudHikeUser } | null>
export async function signOut(token: string): Promise<void>

type CloudHikeUser = { id: string; name?: string; email: string }
```

Every function sends `x-api-key: AUTH_PUBLISHABLE_KEY`. Errors from CloudHike (`{ message }` + status code) are rethrown with the original status.

### `lib/current-user.ts` — session reader (server-only)

```ts
// Reads the "session" cookie and calls getSession. Returns the user or null.
export async function currentUser(): Promise<CloudHikeUser | null>
```

Imported only in Server Components and route handlers (never in client code).

### Route Handlers under `app/api/auth/`

| File | Method | Purpose |
|---|---|---|
| `sign-up/route.ts` | POST | Calls `signUp`, upserts `users`, redirects to `/dashboard` |
| `sign-in/route.ts` | POST | Calls `signIn`, sets `session` cookie, redirects to `/dashboard` |
| `sign-out/route.ts` | POST | Calls `signOut`, deletes `session` cookie, redirects to `/sign-in` |
| `session/route.ts` | POST | Verifies a token from OAuth callback, upserts `users`, sets `session` cookie |

The `session` cookie is set with `HttpOnly`, `Path=/`, `SameSite=Lax`, and `Secure` in production.

### Pages

| Route | Type | Description |
|---|---|---|
| `/sign-in` | Server Component (form is a Client Component) | Email/password sign-in form + "Continue with Google" button |
| `/sign-up` | Server Component (form is a Client Component) | Name/email/password sign-up form + "Continue with Google" button |
| `/auth/callback` | Client Component | Reads `#token` from fragment, POSTs to `/api/auth/session`, redirects |
| `/dashboard` | Server Component | Protected landing page; redirects to `/sign-in` when no session |

### UI Components

Both auth pages use **Shadcn UI** components already installed in the project: `Card`, `CardHeader`, `CardContent`, `Input`, `Label`, `Button`, `Separator`. A shared `AuthCard` layout component wraps the form in a centred, visually polished card matching the app's dark colour scheme.

---

## Data Models

### `db/schema.ts` (updated)

```ts
// Keeps only the users table. The posts table is removed.
export const users = pgTable("users", {
  id:        text("id").primaryKey(),             // CloudHike user ID (UUID)
  name:      text("name"),
  email:     text("email").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type User    = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
```

The `id` column changes from `serial` to `text` to match the UUID that CloudHike returns. The `posts` table and its types are deleted.

### Upsert on sign-up / social callback

```ts
await db.insert(users)
  .values({ id: chUser.id, name: chUser.name ?? null, email: chUser.email })
  .onConflictDoUpdate({ target: users.email, set: { name: chUser.name ?? null } });
```

---

## Error Handling

| Scenario | Behaviour |
|---|---|
| Wrong email or password | 401 from CloudHike → form shows "Invalid email or password" |
| Password too short (< 8 chars) | Client-side validation before submit |
| Email already registered | 409 from CloudHike → form shows "An account with this email already exists" |
| OAuth callback fragment missing token | `/auth/callback` shows an error message with a link back to `/sign-in` |
| `get-session` returns null (expired) | `currentUser()` returns null → protected page redirects to `/sign-in` |
| DB upsert fails | 500 → generic error message; CloudHike token is still valid |

---

## Testing Strategy

Because auth involves network calls to CloudHike and cookie handling, the best coverage comes from:

1. **Integration tests** (Playwright or similar) for the full sign-up → sign-in → protected page → sign-out flow.
2. **Unit tests** for `lib/auth.ts` helpers using `fetch` mocks (e.g. `vitest` + `msw`).
3. **Manual smoke test** for Google sign-in (OAuth flows are hard to automate without a real browser session).

Property-based testing is not applicable here: the behaviour is side-effectful and depends on external service responses rather than computable pure functions.

---

## Correctness Properties

### Property 1: Session cookie is never accessible to page scripts

For every successful sign-in or OAuth callback, the `Set-Cookie` header on the response MUST carry `HttpOnly`. Client JS must have no path to read the token.

**Validates: Requirements 2.1, 2.3**

### Property 2: Upsert idempotence — a user record is created exactly once per email

For any sequence of sign-up or social sign-in calls with the same email, the `users` table contains exactly one row for that email after all calls complete.

**Validates: Requirements 4.1**

### Property 3: Failed authentication never sets a session cookie

For every request to `POST /api/auth/sign-in` or `POST /api/auth/session` that returns a non-2xx status from CloudHike, the response MUST NOT include a `Set-Cookie: session` header.

**Validates: Requirements 2.1, 2.2**
