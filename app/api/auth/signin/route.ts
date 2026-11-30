import { NextResponse } from "next/server";
import { HttpError } from "@/lib/errors";
import { errorResponse, readJson, startSession } from "@/lib/http";
import { allow } from "@/lib/rate-limit";
import { authenticate, normalizeEmail } from "@/lib/users";

export async function POST(request: Request) {
  try {
    const body = await readJson(request);
    if (!allow(`signin:${normalizeEmail(body.email)}`)) {
      throw new HttpError(429, "Too many attempts. Try again in a minute");
    }
    const user = await authenticate(body);
    return startSession(request, NextResponse.json({ user }), user);
  } catch (error) {
    return errorResponse(error);
  }
}
