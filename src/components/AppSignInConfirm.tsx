"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { approveAppSignIn } from "@/lib/actions";
import { authHref } from "@/lib/return-path";

export function AppSignInConfirm({ challenge, email }: { challenge: string; email: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function approve() {
    setPending(true);
    setError(null);
    const res = await approveAppSignIn(challenge);
    if (res.ok) window.location.assign(res.appUrl);
    else setError(res.error);
    setPending(false);
  }

  return (
    <div className="flex flex-col gap-3 text-center">
      <p className="break-words text-sm font-semibold">{email}</p>
      {error && <p className="text-sm text-hot">{error}</p>}
      <button
        type="button"
        onClick={approve}
        disabled={pending}
        className="rounded-lg bg-accent px-4 py-2.5 font-semibold text-accent-fg disabled:opacity-60"
      >
        {pending ? "Opening the app…" : "Continue"}
      </button>
      <button
        type="button"
        onClick={() =>
          signOut({ redirectTo: authHref("/login", `/app-sign-in?challenge=${challenge}`) })
        }
        className="text-sm text-muted hover:text-ink"
      >
        Use a different account
      </button>
    </div>
  );
}
