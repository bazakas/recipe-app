"use client";

import { Suspense, useEffect, useState } from "react";
import { getProviders, signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/AuthShell";
import { GoogleButton } from "@/components/GoogleButton";
import { authHref, returnPath } from "@/lib/return-path";

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

function LoginForm() {
  const params = useSearchParams();
  const returnTo = returnPath(params.get("callbackUrl"));
  // The phone app's Google button links here with ?provider=google.
  const [openingGoogle, setOpeningGoogle] = useState(params.get("provider") === "google");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!openingGoogle) return;
    let active = true;
    getProviders()
      .catch(() => null)
      .then((providers) => {
        if (!active) return;
        if (providers?.google) {
          // Always ask which account, rather than reuse the browser's last one.
          signIn("google", { redirectTo: returnTo }, { prompt: "select_account" });
        } else {
          setOpeningGoogle(false); // show the form instead
        }
      });
    return () => {
      active = false;
    };
  }, [openingGoogle, returnTo]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });
    setPending(false);
    if (res?.error) {
      setError("That email and password don't match. Try again.");
      return;
    }
    // A full page load, since the app's sign-in page redirects out of the browser.
    window.location.assign(returnTo);
  }

  if (openingGoogle) {
    return (
      <AuthShell title="Sign in with Google" subtitle="Taking you to Google…">
        <button
          type="button"
          onClick={() => setOpeningGoogle(false)}
          className="w-full text-sm text-muted hover:text-ink"
        >
          Sign in another way
        </button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to your recipe book.">
      <form onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label="Email">
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="auth-input"
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="auth-input"
          />
        </Field>
        {error && <p className="text-sm text-hot">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="mt-1 rounded-lg bg-accent px-4 py-2.5 font-semibold text-accent-fg disabled:opacity-60"
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <GoogleButton callbackUrl={returnTo} />
      <p className="mt-6 text-sm text-muted">
        New here?{" "}
        <Link href={authHref("/signup", returnTo)} className="font-semibold text-accent underline-offset-2 hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="label-caps">{label}</span>
      {children}
    </label>
  );
}
