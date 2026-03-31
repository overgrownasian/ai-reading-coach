import { NextResponse } from "next/server";
import { createSession } from "@/lib/session-store";

export async function POST(request) {
  const body = await request.json();
  const childName = body.childName?.trim();
  const passageId = body.passageId?.trim();

  if (!childName || !passageId) {
    return NextResponse.json(
      { error: "childName and passageId are required." },
      { status: 400 }
    );
  }

  const { session, passage } = createSession({
    childName,
    passageId,
    mode: "live_read_aloud",
  });

  return NextResponse.json({
    sessionId: session.id,
    childName: session.childName,
    passage,
    startedAt: session.createdAt,
  });
}
