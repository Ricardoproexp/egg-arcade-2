export const ACCOUNT_SESSION = "arcade-account-session-v2";
export function accountKey(base: string) {
  try {
    const raw = sessionStorage.getItem(ACCOUNT_SESSION);
    const session = raw ? JSON.parse(raw) : null;
    return typeof session?.id === "string" && session.id ? `${base}:account:${session.id}` : base;
  } catch {
    return base;
  }
}
