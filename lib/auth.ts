import "server-only";

const AUTH_URL = process.env.AUTH_URL!;
const AUTH_PUBLISHABLE_KEY = process.env.AUTH_PUBLISHABLE_KEY!;

const baseHeaders = {
  "content-type": "application/json",
  "x-api-key": AUTH_PUBLISHABLE_KEY,
};

export interface CloudHikeUser {
  id: string;
  name?: string | null;
  email: string;
}

export interface AuthResponse {
  token: string;
  user: CloudHikeUser;
}

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = "AuthError";
  }
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = "Authentication error";
    try {
      const body = await res.json();
      message = body.message ?? message;
    } catch {
      // ignore parse errors
    }
    throw new AuthError(message, res.status);
  }
  return res.json() as Promise<T>;
}

export async function signUp(
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> {
  const res = await fetch(`${AUTH_URL}/sign-up/email`, {
    method: "POST",
    headers: baseHeaders,
    body: JSON.stringify({ name, email, password }),
  });
  return handleResponse<AuthResponse>(res);
}

export async function signIn(
  email: string,
  password: string
): Promise<AuthResponse> {
  const res = await fetch(`${AUTH_URL}/sign-in/email`, {
    method: "POST",
    headers: baseHeaders,
    body: JSON.stringify({ email, password }),
  });
  return handleResponse<AuthResponse>(res);
}

export async function getSession(
  token: string
): Promise<{ user: CloudHikeUser } | null> {
  const res = await fetch(`${AUTH_URL}/get-session`, {
    headers: {
      ...baseHeaders,
      authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data || !data.user) return null;
  return data as { user: CloudHikeUser };
}

export async function signOut(token: string): Promise<void> {
  await fetch(`${AUTH_URL}/sign-out`, {
    method: "POST",
    headers: {
      ...baseHeaders,
      authorization: `Bearer ${token}`,
    },
  });
}
