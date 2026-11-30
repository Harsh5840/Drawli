"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCurrentUser } from "@/actions/user";

export default function AuthCallback() {
  const router = useRouter();
  const [status, setStatus] = useState("Processing login...");

  useEffect(() => {
    void getCurrentUser().then((user) => {
      setStatus(user ? "Login successful! Redirecting..." : "Login failed. Please try again.");
      router.push(user ? "/draw" : "/signin");
    });
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="bg-zinc-950 border border-zinc-800 rounded p-10 text-white text-center">
        <div className="animate-pulse">{status}</div>
      </div>
    </div>
  );
}
