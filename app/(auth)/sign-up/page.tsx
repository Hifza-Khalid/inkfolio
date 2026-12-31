import type { Metadata } from "next";
import { SignUpForm } from "./sign-up-form";

export const metadata: Metadata = {
  title: "Sign Up – AI Notebook",
};

export default function SignUpPage() {
  const authUrl = process.env.AUTH_URL!;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const callbackUrl = `${appUrl}/auth/callback`;
  const googleHref = `${authUrl}/social/google?to=${encodeURIComponent(callbackUrl)}`;

  return <SignUpForm googleHref={googleHref} />;
}
