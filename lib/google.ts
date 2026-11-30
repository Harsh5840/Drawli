export const STATE_COOKIE = "drawli_oauth_state";

export function googleConfig(request: Request) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const base = process.env.APP_URL ?? new URL(request.url).origin;
  return {
    enabled: Boolean(clientId && clientSecret),
    clientId: clientId ?? "",
    clientSecret: clientSecret ?? "",
    base,
    redirectUri: `${base}/api/auth/google/callback`,
  };
}
