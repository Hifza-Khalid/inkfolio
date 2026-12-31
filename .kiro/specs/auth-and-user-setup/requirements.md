# Requirements Document

## Introduction

This document covers authentication and user setup for the AI Agentic Notebook application. The goal is to deliver Sign In and Sign Up pages powered by CloudHike Auth, supporting email/password and Google sign-in, with session tokens stored in HTTP-only cookies and new user data persisted in the application's Postgres `users` table on successful registration.

## Glossary

| Term | Definition |
|---|---|
| **System** | The AI Agentic Notebook Next.js application |
| **CloudHike Auth** | The CloudHike hosted authentication HTTP API |
| **session cookie** | An HTTP-only cookie named `session` holding the CloudHike bearer token |
| **users table** | The application-level Postgres table managed by Drizzle ORM |
| **OAuth callback** | The `/auth/callback` page that exchanges a URL-fragment token for a session cookie |

---

## Requirements

### Requirement 1: Sign Up with Email and Password

**User Story:** As a new visitor, I want to create an account with my name, email, and a password so that I can access the notebook application.

#### Acceptance Criteria

1.1 WHEN a visitor submits the sign-up form with a valid name, email, and password of at least 8 characters, THE System SHALL call `POST {AUTH_URL}/sign-up/email` with those credentials and redirect the user to `/dashboard` on success.

1.2 WHEN the sign-up form is submitted, THE System SHALL validate that all three fields are non-empty and that the password is at least 8 characters before sending the request to CloudHike Auth.

1.3 IF CloudHike Auth returns a 409 status code, THEN THE System SHALL display the message "An account with this email already exists" on the sign-up form without clearing the fields.

1.4 IF CloudHike Auth returns any non-200 status during sign-up, THEN THE System SHALL display the error message returned by CloudHike Auth to the user.

---

### Requirement 2: Sign In with Email and Password

**User Story:** As a registered user, I want to sign in with my email and password so that I can access my notebooks.

#### Acceptance Criteria

2.1 WHEN a user submits valid credentials on the sign-in form, THE System SHALL call `POST {AUTH_URL}/sign-in/email`, set a `session` cookie that is HTTP-only and `SameSite=Lax`, and redirect the user to `/dashboard`.

2.2 IF CloudHike Auth returns a 401 status during sign-in, THEN THE System SHALL display "Invalid email or password" on the sign-in form and SHALL NOT set any session cookie.

2.3 WHILE running in production, THE System SHALL set the `session` cookie with the `Secure` flag so it is only transmitted over HTTPS.

---

### Requirement 3: Google Authentication

**User Story:** As a user, I want to sign in or sign up with my Google account so that I don't need to manage a separate password.

#### Acceptance Criteria

3.1 WHEN a user clicks "Continue with Google", THE System SHALL navigate the browser to `{AUTH_URL}/social/google?to=<origin>/auth/callback`.

3.2 WHEN the OAuth provider redirects to `/auth/callback` with a token in the URL fragment, THE System SHALL read the token from the fragment, clear it from the URL immediately using `history.replaceState`, then POST the token to `POST /api/auth/session` to verify it and set the HTTP-only `session` cookie.

3.3 IF the OAuth callback URL fragment contains an `error` parameter instead of a `token`, THEN THE System SHALL display the error message with a link back to `/sign-in`.

3.4 WHEN a user completes Google sign-in for the first time, THE System SHALL upsert a record in the `users` table with the name and email returned by CloudHike Auth.

---

### Requirement 4: User Record Persistence

**User Story:** As a product owner, I want new user information saved in the database so that the application can reference user data for notebooks and other features.

#### Acceptance Criteria

4.1 WHEN a user completes sign-up via email/password or Google for the first time, THE System SHALL insert a row into the `users` table containing the CloudHike user ID, name, and email.

4.2 WHEN a user signs in via Google and already has a row in the `users` table, THE System SHALL update the name column if it has changed, keeping the same row identified by email.

4.3 THE System SHALL remove the `posts` table definition from the database schema, as it is not part of this application.

---

### Requirement 5: Session Management and Protected Routes

**User Story:** As a signed-in user, I want my session to persist across page loads, and I want to be redirected to sign-in if my session expires.

#### Acceptance Criteria

5.1 WHEN a user navigates to a protected route while holding a valid `session` cookie, THE System SHALL call `GET {AUTH_URL}/get-session` server-side and allow access if a user is returned.

5.2 WHEN a user navigates to a protected route without a `session` cookie, or when `get-session` returns null, THE System SHALL redirect the user to `/sign-in`.

5.3 WHEN a user clicks "Sign Out", THE System SHALL call `POST {AUTH_URL}/sign-out` with the bearer token, delete the `session` cookie, and redirect the user to `/sign-in`.

---

### Requirement 6: Auth Page Design Quality

**User Story:** As a user, I want the Sign In and Sign Up pages to look polished and modern so that I trust the application from the first interaction.

#### Acceptance Criteria

6.1 THE System SHALL render both auth pages using Shadcn UI components (Card, Input, Label, Button) on a dark background consistent with the existing application colour scheme.

6.2 THE System SHALL display appropriate loading state on the submit button while an authentication request is in flight.

6.3 THE System SHALL include a navigation link on the Sign In page to the Sign Up page, and vice versa.
