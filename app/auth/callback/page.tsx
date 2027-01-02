"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const hash = window.location.hash;
    // Clear the fragment immediately so the token never sits in the URL bar
    history.replaceState(null, "", window.location.pathname);

    const params = new URLSearchParams(hash.slice(1));
    const token = params.get("token");
    const errorMsg = params.get("error");

    if (errorMsg) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- URL fragment is only readable on the client
      setError(decodeURIComponent(errorMsg));
      return;
    }

    if (!token) {
      setError("No token was returned. Please try signing in again.");
      return;
    }

    // Exchange the token for an HTTP-only session cookie via our server route
    fetch("/api/auth/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          setError(data.message ?? "Authentication failed. Please try again.");
          return;
        }
        router.replace("/dashboard");
      })
      .catch(() => {
        setError("Could not connect to the server. Please try again.");
      });
  }, [router]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#09090b] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center space-y-4">
          <div className="text-4xl">⚠️</div>
          <h1 className="text-white text-xl font-bold">Sign-in failed</h1>
          <p className="text-zinc-400 text-sm">{error}</p>
          <Link
            href="/sign-in"
            className="inline-block mt-2 text-sky-400 hover:text-sky-300 text-sm font-medium underline underline-offset-4"
          >
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090b] flex items-center justify-center">
      <div className="text-center space-y-3">
        <div className="w-10 h-10 mx-auto border-2 border-sky-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-zinc-400 text-sm">Completing sign-in…</p>
      </div>
    </div>
  );
}
