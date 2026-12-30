import { NextResponse } from "next/server";
import { sanitizeDbError } from "@/lib/db";
import { getHealth } from "@/lib/queries/overview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getHealth();
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const { message, code, reason, stage, detail } = sanitizeDbError(err);
    return NextResponse.json(
      {
        connected: false,
        error: message,
        code,
        ...(reason ? { reason } : {}),
        ...(stage ? { stage } : {}),
        ...(detail ? { detail } : {}),
      },
      { status: 503 }
    );
  }
}
