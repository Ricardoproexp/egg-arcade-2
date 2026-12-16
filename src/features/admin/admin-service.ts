import { supabase } from "@/lib/supabase";
import { accountKey } from "@/features/arcade/account-storage";

export type AdminRole = "admin" | "moderator";

export type AdminUser = {
  id: string;
  email: string;
  created_at: string | null;
  last_sign_in_at: string | null;
  role: AdminRole | null;
  banned_at: string | null;
  ban_reason: string | null;
};

export type ModerationTargetKind = "post" | "group" | "live" | "user";
export type ModerationStatus = "open" | "resolved" | "dismissed";

export type ModerationReport = {
  id: string;
  reporter_id: string | null;
  target_kind: ModerationTargetKind;
  target_id: string;
  target_label: string | null;
  reason: string;
  details: string | null;
  status: ModerationStatus;
  created_at: string;
  resolved_at: string | null;
};

export type AdminLiveStream = {
  id: string;
  room_name: string;
  creator_name: string;
  title: string;
  game: string;
  source: "camera" | "screen";
  status: "starting" | "live" | "ended";
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
};

export type AppSetting = { key: string; value: unknown; updated_at: string | null };

export type LocalAccountBalance = {
  id: string;
  username: string;
  email: string;
  balance: number | null;
};

export const WALLET_STORAGE_BASE = "egg-account-coins-v1";
export const ACCOUNTS_STORAGE_KEY = "arcade-accounts-v2";

const NO_SERVICE = "O serviço de administração precisa do Supabase configurado neste site.";

export function adminErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "message" in error) {
    const message = String((error as { message?: unknown }).message ?? "").trim();
    if (message && !/^[a-z_]+\(|^new row|^permission denied|^JWT|^invalid/i.test(message))
      return message;
    if (/permission denied|row-level security/i.test(message))
      return "Sem permissão para esta operação.";
    if (/JWT|invalid/i.test(message)) return "A sessão expirou. Inicia sessão novamente.";
  }
  return "Não foi possível concluir a operação. Tenta novamente.";
}

function requireClient() {
  if (!supabase) throw new Error(NO_SERVICE);
  return supabase;
}

export async function checkAdminRole(userId: string): Promise<AdminRole | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("admin_role", { p_uid: userId });
  if (error) return null;
  return data === "admin" || data === "moderator" ? data : null;
}

export async function hasAnyAdmin(): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc("admin_bootstrap_status");
  if (error) return false;
  return data === true;
}

export async function bootstrapAdmin(): Promise<AdminRole> {
  const client = requireClient();
  const { data, error } = await client.rpc("admin_bootstrap");
  if (error) throw new Error(adminErrorMessage(error));
  return data === "admin" ? "admin" : "admin";
}

export async function listAdminUsers(): Promise<AdminUser[]> {
  const client = requireClient();
  const { data, error } = await client.rpc("admin_list_users");
  if (error) throw new Error(adminErrorMessage(error));
  const rows = Array.isArray(data) ? data : [];
  return rows.map((row) => {
    const r = row as Record<string, unknown>;
    const role =
      r["role"] === "admin" || r["role"] === "moderator" ? (r["role"] as AdminRole) : null;
    return {
      id: String(r["id"]),
      email: String(r["email"] ?? ""),
      created_at: typeof r["created_at"] === "string" ? r["created_at"] : null,
      last_sign_in_at: typeof r["last_sign_in_at"] === "string" ? r["last_sign_in_at"] : null,
      role,
      banned_at: typeof r["banned_at"] === "string" ? r["banned_at"] : null,
      ban_reason: typeof r["ban_reason"] === "string" ? r["ban_reason"] : null,
    };
  });
}

export async function setUserRole(userId: string, role: AdminRole | null): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc("admin_set_role", { p_user: userId, p_role: role });
  if (error) throw new Error(adminErrorMessage(error));
}

export async function setUserBan(userId: string, banned: boolean, reason = ""): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc("admin_set_ban", {
    p_user: userId,
    p_banned: banned,
    p_reason: reason.trim().slice(0, 300) || null,
  });
  if (error) throw new Error(adminErrorMessage(error));
}

export async function listModerationReports(
  status: ModerationStatus | "all" = "open",
): Promise<ModerationReport[]> {
  const client = requireClient();
  let query = client
    .from("moderation_reports")
    .select(
      "id,reporter_id,target_kind,target_id,target_label,reason,details,status,created_at,resolved_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (status !== "all") query = query.eq("status", status);
  const { data, error } = await query;
  if (error) throw new Error(adminErrorMessage(error));
  return (Array.isArray(data) ? data : []) as ModerationReport[];
}

export async function submitModerationReport(report: {
  targetKind: ModerationTargetKind;
  targetId: string;
  targetLabel?: string;
  reason: string;
  details?: string;
  reporterId?: string | null;
}): Promise<boolean> {
  if (!supabase) return false;
  const payload: Record<string, unknown> = {
    target_kind: report.targetKind,
    target_id: report.targetId.slice(0, 128),
    target_label: (report.targetLabel ?? "").trim().slice(0, 240) || null,
    reason: report.reason.trim().slice(0, 120),
    details: (report.details ?? "").trim().slice(0, 1000) || null,
  };
  if (report.reporterId) payload["reporter_id"] = report.reporterId;
  const { error } = await supabase.from("moderation_reports").insert(payload);
  return !error;
}

export async function resolveModerationReport(
  id: string,
  status: "resolved" | "dismissed",
): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc("admin_resolve_report", { p_id: id, p_status: status });
  if (error) throw new Error(adminErrorMessage(error));
}

export async function deleteModerationReport(id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc("admin_delete_report", { p_id: id });
  if (error) throw new Error(adminErrorMessage(error));
}

export async function listAllLiveStreams(): Promise<AdminLiveStream[]> {
  const client = requireClient();
  const { data, error } = await client
    .from("live_streams")
    .select("id,room_name,creator_name,title,game,source,status,created_at,started_at,ended_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw new Error(adminErrorMessage(error));
  return (Array.isArray(data) ? data : []) as AdminLiveStream[];
}

export async function endLiveStreamAsAdmin(id: string): Promise<boolean> {
  const client = requireClient();
  const { data, error } = await client.rpc("admin_end_live_stream", { p_stream_id: id });
  if (error) throw new Error(adminErrorMessage(error));
  return data === true;
}

export async function deleteLiveStreamAsAdmin(id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc("admin_delete_live_stream", { p_stream_id: id });
  if (error) throw new Error(adminErrorMessage(error));
}

export async function loadAppSettings(): Promise<Record<string, unknown>> {
  if (!supabase) return {};
  const { data, error } = await supabase.from("app_settings").select("key,value");
  if (error) return {};
  const settings: Record<string, unknown> = {};
  for (const row of (Array.isArray(data) ? data : []) as AppSetting[]) {
    if (row && typeof row.key === "string") settings[row.key] = row.value;
  }
  return settings;
}

export async function saveAppSetting(key: string, value: unknown): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc("admin_set_setting", { p_key: key, p_value: value });
  if (error) throw new Error(adminErrorMessage(error));
}

export function readLocalCoinBalance(): number {
  try {
    const raw = localStorage.getItem(accountKey(WALLET_STORAGE_BASE));
    const value = Number(JSON.parse(raw ?? "0"));
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function writeLocalCoinBalance(coins: number): boolean {
  if (!Number.isSafeInteger(coins) || coins < 0 || coins > 10_000_000) return false;
  try {
    localStorage.setItem(accountKey(WALLET_STORAGE_BASE), JSON.stringify(coins));
    return true;
  } catch {
    return false;
  }
}

/** Writes the local balance of any local account stored in this browser. */
export function writeLocalAccountBalance(accountId: string, coins: number): boolean {
  if (!Number.isSafeInteger(coins) || coins < 0 || coins > 10_000_000) return false;
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(accountId)) return false;
  try {
    localStorage.setItem(`${WALLET_STORAGE_BASE}:account:${accountId}`, JSON.stringify(coins));
    return true;
  } catch {
    return false;
  }
}

export function listLocalAccountBalances(): LocalAccountBalance[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    const accounts: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(accounts)) return [];
    const rows: LocalAccountBalance[] = [];
    for (const account of accounts) {
      if (!account || typeof account !== "object") continue;
      const a = account as Record<string, unknown>;
      if (typeof a["id"] !== "string" || typeof a["username"] !== "string") continue;
      let balance: number | null = null;
      try {
        const stored = localStorage.getItem(`${WALLET_STORAGE_BASE}:account:${a["id"]}`);
        if (stored !== null) {
          const parsed = Number(JSON.parse(stored));
          balance = Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
        }
      } catch {
        balance = null;
      }
      rows.push({
        id: a["id"],
        username: a["username"],
        email: typeof a["email"] === "string" ? a["email"] : "",
        balance,
      });
    }
    return rows;
  } catch {
    return [];
  }
}
