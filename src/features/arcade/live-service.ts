import { supabase } from "@/lib/supabase";

export type LiveStreamRecord = {
  id: string;
  room_name: string;
  creator_name: string;
  title: string;
  game: string;
  source: "camera" | "screen";
  started_at: string | null;
};

export async function listLiveStreams(): Promise<LiveStreamRecord[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("live_streams")
    .select("id,room_name,creator_name,title,game,source,started_at")
    .eq("status", "live")
    .order("started_at", { ascending: false })
    .limit(50);
  if (error) {
    console.warn("Could not load live streams:", error.message);
    return [];
  }
  return (data ?? []) as LiveStreamRecord[];
}

export async function requestLiveViewerToken(streamId: string) {
  if (!supabase) throw new Error("O serviço de lives ainda não está configurado.");
  const { data, error } = await supabase.functions.invoke("live-session", {
    body: { action: "viewer", streamId },
  });
  if (error) throw new Error("Não foi possível entrar nesta transmissão.");
  if (!data?.serverUrl || !data?.token)
    throw new Error(data?.error || "Resposta inválida do serviço de lives.");
  return data as { serverUrl: string; roomName: string; token: string };
}
