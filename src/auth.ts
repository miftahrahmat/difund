import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { getEnv } from "./lib/env";
import { isOwner } from "./lib/auth/isOwner";
import { saveRefreshToken } from "./lib/google/tokenStore";

const SCOPE =
  "openid email profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      authorization: {
        params: { access_type: "offline", prompt: "consent", scope: SCOPE },
      },
    }),
  ],
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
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
