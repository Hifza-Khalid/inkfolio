# Implementation Plan

## Overview

Implement CloudHike-based authentication (email/password + Google) with HTTP-only cookie sessions, Drizzle-managed user persistence, and polished Sign In / Sign Up pages using Shadcn UI components.

---

## Tasks

- [x] 1. Update the database schema
  - [x] 1.1 Replace the `id` column type in the `users` table from `serial` to `text` to match CloudHike's UUID format
  - [x] 1.2 Remove the `posts` table definition and its exported types (`Post`, `NewPost`) from `db/schema.ts`
  - [x] 1.3 Run `npm run db:push` to apply the schema changes to the CloudHike Postgres database
  _Requirements: 4.1, 4.3_

- [x] 2. Build the CloudHike Auth helpers
  - [x] 2.1 Create `lib/auth.ts` as a server-only module exporting `signUp`, `signIn`, `getSession`, and `signOut` functions that call CloudHike Auth endpoints with the `x-api-key: AUTH_PUBLISHABLE_KEY` header
  - [x] 2.2 Implement error propagation: re-throw CloudHike error responses as typed errors that include the HTTP status code and `message` string
  - [x] 2.3 Create `lib/current-user.ts` as a server-only module that reads the `session` cookie and calls `getSession`, returning the user or `null`
  _Requirements: 2.1, 3.2, 5.1_

- [x] 3. Build the API route handlers
  - [x] 3.1 Create `app/api/auth/sign-up/route.ts`: call `signUp`, upsert the user into the `users` table via Drizzle, redirect to `/dashboard`; do NOT set a session cookie here
  - [x] 3.2 Create `app/api/auth/sign-in/route.ts`: call `signIn`, set the `session` HTTP-only cookie (`SameSite=Lax`, `Secure` in production, `Path=/`), redirect to `/dashboard`; return 401 without cookie on failure
  - [x] 3.3 Create `app/api/auth/sign-out/route.ts`: call `signOut` with the bearer token from the cookie, delete the `session` cookie, redirect to `/sign-in`
  - [x] 3.4 Create `app/api/auth/session/route.ts`: verify the token from the request body via `getSession`, upsert the user in `users`, set the `session` cookie, return 200; return 401 without cookie when verification fails
  _Requirements: 1.1, 2.1, 2.2, 2.3, 3.2, 3.4, 4.1, 4.2, 5.3_

- [x] 4. Build the Sign In page
  - [x] 4.1 Create `app/(auth)/sign-in/page.tsx` as a Server Component containing the page layout and a "Continue with Google" link that navigates to `{AUTH_URL}/social/google?to=<origin>/auth/callback` (href built server-side)
  - [x] 4.2 Create `app/(auth)/sign-in/sign-in-form.tsx` as a Client Component using Shadcn `Card`, `Input`, `Label`, and `Button`; manage form state, show loading on the button during submission, display server error messages returned from the route handler
  - [x] 4.3 Add a navigation link at the bottom of the sign-in form to `/sign-up`
  _Requirements: 2.1, 2.2, 3.1, 6.1, 6.2, 6.3_

- [x] 5. Build the Sign Up page
  - [x] 5.1 Create `app/(auth)/sign-up/page.tsx` as a Server Component containing the page layout and a "Continue with Google" link
  - [x] 5.2 Create `app/(auth)/sign-up/sign-up-form.tsx` as a Client Component; include name, email, and password fields; validate password ≥ 8 characters client-side before submission; show loading state; display server error messages
  - [x] 5.3 Add a navigation link at the bottom of the sign-up form to `/sign-in`
  _Requirements: 1.1, 1.2, 1.3, 1.4, 6.1, 6.2, 6.3_

- [x] 6. Build the OAuth callback page
  - [x] 6.1 Create `app/auth/callback/page.tsx` as a Client Component; on mount, read `token` and `error` from `location.hash`, then call `history.replaceState` to clear the fragment
  - [x] 6.2 If `token` is present, POST it to `/api/auth/session`; on success redirect to `/dashboard`; on failure show an error
  - [x] 6.3 If `error` is present, render the error message with a "Back to sign in" link
  _Requirements: 3.2, 3.3_

- [x] 7. Build the shared auth layout and styling
  - [x] 7.1 Create `app/(auth)/layout.tsx` as a centred layout that places auth cards in the vertical and horizontal centre of the viewport on a dark background matching the application's existing colour scheme
  - [x] 7.2 Add an app logo/name in the header area of the auth layout
  _Requirements: 6.1_

- [x] 8. Protect the dashboard route
  - [x] 8.1 Create `app/dashboard/page.tsx` as a Server Component; call `currentUser()` and redirect to `/sign-in` when the return value is null
  - [x] 8.2 Display the user's name and email, and a Sign Out button that submits to `POST /api/auth/sign-out`
  _Requirements: 5.1, 5.2, 5.3_

- [ ] 9. Integration smoke test
  - [ ] 9.1 Manually verify the full email sign-up → dashboard redirect flow in the browser
  - [ ] 9.2 Manually verify the email sign-in → dashboard → sign-out → redirect to sign-in flow
  - [ ] 9.3 Manually verify the Google sign-in → OAuth callback → dashboard flow
  - [ ] 9.4 Confirm in the CloudHike dashboard that the user appears in the Auth users list
  - [ ] 9.5 Confirm in the database that a row exists in the `users` table for the registered user
  _Requirements: 1.1, 2.1, 3.2, 4.1, 5.3_

---

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["1.3"] },
    { "id": 2, "tasks": ["2.1", "2.2", "2.3"] },
    { "id": 3, "tasks": ["3.1", "3.2", "3.3", "3.4"] },
    { "id": 4, "tasks": ["4.1", "4.2", "4.3", "5.1", "5.2", "5.3", "6.1", "6.2", "6.3", "7.1", "7.2"] },
    { "id": 5, "tasks": ["8.1", "8.2"] },
    { "id": 6, "tasks": ["9.1", "9.2", "9.3", "9.4", "9.5"] }
  ]
}
```

## Notes

- Google sign-in uses CloudHike's shared OAuth app — no Google Cloud Console setup is required unless you later want your own OAuth app on the consent screen. When switching, update the provider credential source on the CloudHike Auth page and add the callback URL `{AUTH_URL}/callback/google`.
- The `session` cookie must only be set in server-side route handlers, never in client-side code, to prevent token leakage to page scripts.
- `AUTH_SECRET_KEY` is for admin endpoints only. It must never be imported in any file that runs in the browser bundle.
- After running `db:push`, confirm the schema migration succeeds before proceeding to task 2.
- Add `http://localhost:3000` to the "Sites users can return to" list on the CloudHike Auth page before testing Google sign-in locally. Add the production domain before deploying.
