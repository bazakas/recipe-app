import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/AuthShell";
import { AppSignInConfirm } from "@/components/AppSignInConfirm";
import { getSession, requireUserId } from "@/lib/authz";
import { appSignInUrl, isChallenge, justSignedIn } from "@/lib/app-session";
import { queryParam } from "@/lib/library-search";

export const metadata: Metadata = { title: "Sign in to the app · Recipe Box" };

/**
 * The phone app opens this page to sign in through the website. People who are
 * signed out go through /login first (see `authorized` in auth.config.ts), then
 * straight back to the app.
 */
export default async function AppSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ challenge?: string | string[] }>;
}) {
  const challenge = queryParam((await searchParams).challenge);
  const userId = await requireUserId();
  const session = await getSession();

  if (!isChallenge(challenge)) {
    return (
      <AuthShell title="Something's missing" subtitle="This page only works from the app.">
        <p className="text-sm text-muted">
          Go back to Recipe Box on your phone and choose the sign-in button again.
        </p>
      </AuthShell>
    );
  }
  if (justSignedIn(session?.user?.signedInAt)) redirect(await appSignInUrl(userId, challenge));
  return (
    <AuthShell title="Sign in to the app" subtitle="Use this account on your phone?">
      <AppSignInConfirm challenge={challenge} email={session?.user?.email ?? ""} />
    </AuthShell>
  );
}
