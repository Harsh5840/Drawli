import { NextResponse } from "next/server";
import { HttpError } from "@/lib/errors";
import { currentUser, errorResponse, readJson } from "@/lib/http";
import { createRoom } from "@/lib/rooms";

export async function POST(request: Request) {
  try {
    const user = await currentUser();
    if (!user) throw new HttpError(401, "Please sign in first");
    const { name } = await readJson(request);
    return NextResponse.json({ room: await createRoom(user.id, name) }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
