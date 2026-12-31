"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

interface SignUpFormProps {
  googleHref: string;
}

export function SignUpForm({ googleHref }: SignUpFormProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/sign-up", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.message ?? "Could not create account. Please try again.");
        return;
      }

      // Sign the user in immediately after sign-up
      const signInRes = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (signInRes.ok) {
        router.push("/dashboard");
        router.refresh();
      } else {
        // Account created but auto-sign-in failed — send to sign-in page
        router.push("/sign-in?registered=1");
      }
    } catch {
      setError("Could not connect to the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md bg-zinc-900 border-zinc-800 text-white shadow-2xl">
      <CardHeader className="space-y-1 pb-4">
        <CardTitle className="text-2xl font-bold text-white">
          Create an account
        </CardTitle>
        <CardDescription className="text-zinc-400">
          Start taking AI-powered notes today
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Google */}
        <a
          href={googleHref}
          className="flex items-center justify-center gap-3 w-full rounded-md border border-zinc-700 bg-zinc-800 text-white text-sm font-medium py-2.5 px-4 transition-colors hover:bg-zinc-700"
        >
          <GoogleIcon />
          Continue with Google
        </a>

        <div className="flex items-center gap-3">
          <Separator className="flex-1 bg-zinc-800" />
          <span className="text-zinc-500 text-xs">or</span>
          <Separator className="flex-1 bg-zinc-800" />
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error && (
            <div className="rounded-md bg-red-950 border border-red-800 text-red-300 text-sm px-3 py-2">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-zinc-300 text-sm">
              Full name
            </Label>
            <Input
              id="name"
              type="text"
              autoComplete="name"
              placeholder="Ada Lovelace"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="bg-zinc-800 border-zinc-700 text-white placeholder:text-zinc-500 focus-visible:ring-sky-500"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email" className="text-zinc-300 text-sm">
              Email
            </Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="bg-zinc-800 border-zinc-700 text-white placeholder:text-zinc-500 focus-visible:ring-sky-500"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password" className="text-zinc-300 text-sm">
              Password
              <span className="text-zinc-600 font-normal ml-1">(min 8 characters)</span>
            </Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="bg-zinc-800 border-zinc-700 text-white placeholder:text-zinc-500 focus-visible:ring-sky-500"
            />
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-sky-500 hover:bg-sky-400 text-white font-semibold"
          >
            {loading ? "Creating account…" : "Create account"}
          </Button>
        </form>
      </CardContent>

      <CardFooter className="justify-center pt-0 pb-5">
        <p className="text-sm text-zinc-500">
          Already have an account?{" "}
          <Link
            href="/sign-in"
            className="text-sky-400 hover:text-sky-300 font-medium underline underline-offset-4"
          >
            Sign in
          </Link>
        </p>
      </CardFooter>
    </Card>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" fill="none">
      <path
        d="M47.532 24.552c0-1.636-.146-3.2-.418-4.698H24v8.882h13.164c-.568 2.978-2.274 5.498-4.846 7.19v5.976h7.846c4.59-4.228 7.368-10.456 7.368-17.35z"
        fill="#4285F4"
      />
      <path
        d="M24 48c6.588 0 12.118-2.182 16.158-5.908l-7.846-5.976c-2.178 1.456-4.964 2.318-8.312 2.318-6.396 0-11.816-4.32-13.754-10.126H2.14v6.172C6.168 42.666 14.498 48 24 48z"
        fill="#34A853"
      />
      <path
        d="M10.246 28.308A14.892 14.892 0 0 1 9.432 24c0-1.496.258-2.95.714-4.308V13.52H2.14A23.98 23.98 0 0 0 0 24c0 3.868.926 7.526 2.14 10.48l8.106-6.172z"
        fill="#FBBC05"
      />
      <path
        d="M24 9.566c3.606 0 6.838 1.238 9.384 3.672l7.03-7.03C36.108 2.182 30.578 0 24 0 14.498 0 6.168 5.334 2.14 13.52l8.106 6.172C12.184 13.886 17.604 9.566 24 9.566z"
        fill="#EA4335"
      />
    </svg>
  );
}
