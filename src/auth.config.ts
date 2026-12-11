import type { NextAuthConfig } from "next-auth";
import Google from "next-auth/providers/google";

const SCOPE =
  "openid email profile https://www.googleapis.com/auth/spreadsheets https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/drive.file";

// Konfigurasi aman-Edge: tanpa fs/crypto/env. Dipakai middleware.
export const authConfig = {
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
    authorized({ auth, request }) {
      if (auth?.user) return true;
      // API tanpa sesi: balas 401 JSON, bukan redirect ke /login (halaman HTML)
      // yang membuat fetch di klien gagal membaca respons.
      if (request.nextUrl.pathname.startsWith("/api/")) {
        return Response.json({ error: "Belum login" }, { status: 401 });
      }
      return false;
    },
  },
} satisfies NextAuthConfig;
