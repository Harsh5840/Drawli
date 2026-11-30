import { NextResponse } from "next/server";
import { HttpError } from "@/lib/errors";
import { errorResponse } from "@/lib/http";
import { findRoom } from "@/lib/rooms";

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const room = await findRoom((await params).slug);
    if (!room) throw new HttpError(404, "Room not found");
    return NextResponse.json({ room });
  } catch (error) {
    return errorResponse(error);
  }
}
