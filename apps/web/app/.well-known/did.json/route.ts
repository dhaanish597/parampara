/**
 * Next.js route proxying /.well-known/did.json from the backend API
 * (BUILD_PLAN 20.1 & 30.1, T-033).
 */

import { NextResponse } from "next/server";

export async function GET(): Promise<NextResponse> {
  const apiBase = process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8000";
  try {
    const resp = await fetch(`${apiBase.replace(/\/$/, "")}/.well-known/did.json`, {
      cache: "no-store",
    });
    if (!resp.ok) {
      return NextResponse.json({ error: "DID document unavailable" }, { status: 502 });
    }
    const body = (await resp.json()) as Record<string, unknown>;
    return NextResponse.json(body);
  } catch {
    return NextResponse.json({ error: "DID document unreachable" }, { status: 502 });
  }
}
