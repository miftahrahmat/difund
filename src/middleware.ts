import { auth } from "./auth";

export default auth((req) => {
  if (!req.auth) {
    const url = new URL("/login", req.nextUrl.origin);
    return Response.redirect(url);
  }
});

export const config = {
  matcher: [
    "/((?!(?:login|api/auth|api/jobs|minta)(?:/|$)|_next/static|_next/image|favicon.ico).*)",
  ],
};
