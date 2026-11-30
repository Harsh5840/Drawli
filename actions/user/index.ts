import toast from "react-hot-toast";
import { postJson } from "../http";

export async function signin(input: { email: string; password: string }): Promise<boolean> {
  return (await postJson("/api/auth/signin", input)) !== null;
}

export async function signup(input: { name: string; email: string; password: string }): Promise<boolean> {
  const data = await postJson("/api/auth/signup", input);
  if (data) toast.success("Account created");
  return data !== null;
}

export async function signout(): Promise<boolean> {
  return (await postJson("/api/auth/signout", {})) !== null;
}

export async function getCurrentUser(): Promise<{ id: number; name: string; email: string } | null> {
  try {
    const response = await fetch("/api/auth/me");
    return response.ok ? (await response.json()).user : null;
  } catch {
    return null;
  }
}

export function initiateGoogleLogin() {
  window.location.href = "/api/auth/google";
}
