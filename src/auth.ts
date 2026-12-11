import NextAuth from "next-auth";
import { authConfig } from "./auth.config";
import { getEnv } from "./lib/env";
import { isOwner } from "./lib/auth/isOwner";
import { saveRefreshToken } from "./lib/google/tokenStore";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user }) {
      return isOwner(user.email, getEnv().OWNER_EMAIL);
    },
    async jwt({ token, account }) {
      if (account?.refresh_token) {
        await saveRefreshToken(account.refresh_token);
      }
      return token;
    },
  },
});
