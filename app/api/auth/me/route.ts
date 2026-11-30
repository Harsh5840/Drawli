import { NextResponse } from "next/server";
import { currentUser, errorResponse } from "@/lib/http";

export async function GET() {
  try {
    return NextResponse.json({ user: await currentUser() });
  } catch (error) {
    return errorResponse(error);
  }
}
