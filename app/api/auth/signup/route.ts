import { NextResponse } from "next/server";
import { errorResponse, readJson, startSession } from "@/lib/http";
import { createUser } from "@/lib/users";

export async function POST(request: Request) {
  try {
    const user = await createUser(await readJson(request));
    return startSession(request, NextResponse.json({ user }, { status: 201 }), user);
  } catch (error) {
    return errorResponse(error);
  }
}
