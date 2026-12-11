import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  matcher: [
    "/((?!(?:login|api/auth|api/jobs|api/agen|api/berkas|aset|minta)(?:/|$)|_next/static|_next/image|favicon.ico).*)",
  ],
};
