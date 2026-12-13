import { type NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const authorizationId = request.nextUrl.searchParams.get("authorization_id");
  if (process.env.KAIZUN_SSO_ENABLED !== "true" ||
    !authorizationId || !/^[A-Za-z0-9_-]{10,200}$/.test(authorizationId)) {
    return new NextResponse(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  const stagingOrigin = process.env.NODE_ENV === "development" ? process.env.KAIZUN_SSO_STUDIO_ORIGIN : undefined;
  const destination = new URL("/auth/authorize/", stagingOrigin || "https://kaizunlabs.co.in");
  destination.searchParams.set("authorization_id", authorizationId);
  return NextResponse.redirect(destination, {
    status: 303,
    headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
  });
}
