import type { Metadata } from "next";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = {
  title: "Sign In – AI Notebook",
};

export default function SignInPage() {
  const authUrl = process.env.AUTH_URL!;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const callbackUrl = `${appUrl}/auth/callback`;
  const googleHref = `${authUrl}/social/google?to=${encodeURIComponent(callbackUrl)}`;

  return <SignInForm googleHref={googleHref} />;
}
