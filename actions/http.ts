import toast from "react-hot-toast";

/** Posts JSON and shows the server's error message on failure. */
export async function postJson<T = Record<string, unknown>>(url: string, body: unknown): Promise<T | null> {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (response.ok) return data as T;
    toast.error((data as { error?: string }).error ?? "Request failed");
  } catch {
    toast.error("Cannot reach the server");
  }
  return null;
}
