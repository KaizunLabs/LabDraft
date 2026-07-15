import { NextRequest, NextResponse } from "next/server";

// SESSION_ID regenerates per dev restart — evicts chunks cached with immutable headers in dev mode
const SESSION_ID = Date.now().toString(36);

export function middleware(request: NextRequest) {
  if (process.env.NODE_ENV !== "development") return NextResponse.next();
  if (request.cookies.get("__dev_sess")?.value === SESSION_ID) return NextResponse.next();

  const response = NextResponse.next();
  response.headers.set("Clear-Site-Data", '"cache"');
  response.cookies.set("__dev_sess", SESSION_ID, { path: "/", httpOnly: true, sameSite: "strict" });
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|_next/webpack-hmr|api).*)"],
};
