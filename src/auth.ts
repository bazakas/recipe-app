import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { authConfig } from "@/auth.config";
import { claimAccountForGoogle } from "@/lib/account-linking";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const providers: NextAuthConfig["providers"] = [
  Credentials({
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    authorize: async (credentials) => {
      const parsed = credentialsSchema.safeParse(credentials);
      if (!parsed.success) return null;

      const user = await prisma.user.findUnique({
        where: { email: parsed.data.email.toLowerCase() },
      });
      if (!user || !user.passwordHash) return null;

      const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
      if (!ok) return null;

      return { id: user.id, email: user.email, name: user.name };
    },
  }),
];

// Only enable Google when its credentials are configured, so the app runs
// without them in development.
export const googleEnabled = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);
if (googleEnabled) {
  providers.push(Google({ allowDangerousEmailAccountLinking: true }));
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      // On first Google sign-in, create or take over the app user.
      if (account?.provider === "google") {
        const email = user.email?.toLowerCase();
        if (!email || profile?.email_verified !== true) return false;
        await claimAccountForGoogle(email, user.name);
      }
      return true;
    },
    async jwt({ token, user, account, trigger, session }) {
      // On fresh sign-in (or any token missing our id), resolve our DB user and
      // hydrate the profile (id/name/picture) onto the token.
      const freshSignIn = Boolean(user) || (!token.id && Boolean(token.email));
      if (freshSignIn) {
        const email = (user?.email ?? token.email)?.toLowerCase();
        if (email) {
          const dbUser = await prisma.user.findUnique({
            where: { email },
            select: { id: true, name: true, image: true, sessionVersion: true },
          });
          if (dbUser) {
            token.id = dbUser.id;
            token.name = dbUser.name;
            token.picture = dbUser.image ?? null;
            token.sessionVersion = dbUser.sessionVersion;
          }
        }
      } else if (token.id) {
        // End sessions that were signed out everywhere, or whose user is gone.
        const dbUser = await prisma.user.findUnique({
          where: { id: token.id as string },
          select: { sessionVersion: true, image: true },
        });
        if (!dbUser || dbUser.sessionVersion !== (token.sessionVersion ?? 0)) return null;
        // Replacing an uploaded picture deletes the old one, so other devices
        // need the new address.
        token.picture = dbUser.image;
      }
      // Client-side session.update({ name, image }) after a profile change.
      if (trigger === "update" && session) {
        const s = session as { name?: string | null; image?: string | null };
        if ("name" in s) token.name = s.name ?? null;
        if ("image" in s) token.picture = s.image ?? null;
      }
      return token;
    },
  },
});
