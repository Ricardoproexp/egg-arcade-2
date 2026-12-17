import { createClient } from "npm:@supabase/supabase-js@2.57.4";
import { AccessToken, RoomServiceClient } from "npm:livekit-server-sdk@2.20.2";

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const livekitUrl = Deno.env.get("LIVEKIT_URL") ?? "";
const livekitApiKey = Deno.env.get("LIVEKIT_API_KEY") ?? "";
const livekitApiSecret = Deno.env.get("LIVEKIT_API_SECRET") ?? "";
const livekitApiUrl = livekitUrl.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:");
const livekitReady = Boolean(livekitApiUrl && livekitApiKey && livekitApiSecret);
const admin =
  supabaseUrl && supabaseServiceRoleKey
    ? createClient(supabaseUrl, supabaseServiceRoleKey, { auth: { persistSession: false } })
    : null;
const publicClient =
  supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } })
    : null;
const roomService = livekitReady
  ? new RoomServiceClient(livekitApiUrl, livekitApiKey, livekitApiSecret)
  : null;

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders });
}

async function getUser(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const jwt = authorization.toLowerCase().startsWith("bearer ")
    ? authorization.slice(7).trim()
    : "";
  if (!jwt || !publicClient) return null;
  const { data, error } = await publicClient.auth.getUser(jwt);
  return error ? null : data.user;
}

// Local Arcade accounts live on-device, so a random per-stream capability authorizes only start/end.
function makeControlToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function hashControlToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hasControlToken(streamId: string, token: unknown) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) || !admin) return false;
  const { data, error } = await admin
    .from("live_stream_controls")
    .select("stream_id")
    .eq("stream_id", streamId)
    .eq("token_hash", await hashControlToken(token))
    .maybeSingle();
  return !error && !!data;
}

async function makeToken(room: string, identity: string, name: string, canPublish: boolean) {
  if (!livekitApiKey || !livekitApiSecret) throw new Error("LiveKit credentials are missing.");
  const accessToken = new AccessToken(livekitApiKey, livekitApiSecret, {
    identity,
    name,
    ttl: "1h",
  });
  accessToken.addGrant({
    roomJoin: true,
    room,
    canPublish,
    canPublishData: canPublish,
    canSubscribe: true,
  });
  return await accessToken.toJwt();
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const url = new URL(request.url);

  if (request.method === "GET" && url.searchParams.get("action") === "list") {
    if (!publicClient) return json(503, { error: "Supabase ainda não está configurado." });
    const { data, error } = await publicClient
      .from("live_streams")
      .select("id,room_name,creator_name,title,game,source,started_at")
      .eq("status", "live")
      .order("started_at", { ascending: false })
      .limit(50);
    if (error) return json(500, { error: "Não foi possível carregar as transmissões." });
    return json(200, { streams: data ?? [] });
  }

  if (request.method !== "POST") return json(405, { error: "Método não permitido." });
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "Pedido inválido." });
  }
  const action = String(body.action ?? "");

  if (action === "viewer") {
    if (!admin || !roomService || !livekitReady)
      return json(503, { error: "A transmissão ainda não está configurada." });
    const streamId = String(body.streamId ?? "");
    const { data: stream, error } = await admin
      .from("live_streams")
      .select("id,room_name,host_identity,creator_name,title,game,source,status")
      .eq("id", streamId)
      .eq("status", "live")
      .maybeSingle();
    if (error || !stream)
      return json(404, { error: "Esta transmissão já terminou ou não existe." });
    try {
      const participants = await roomService.listParticipants(stream.room_name);
      if (!participants.some((participant) => participant.identity === stream.host_identity)) {
        await admin
          .from("live_streams")
          .update({ status: "ended", ended_at: new Date().toISOString() })
          .eq("id", stream.id);
        await admin.from("live_stream_controls").delete().eq("stream_id", stream.id);
        return json(404, { error: "Esta transmissão já terminou." });
      }
      const identity = `viewer-${crypto.randomUUID()}`;
      const token = await makeToken(stream.room_name, identity, "Espectador", false);
      return json(200, { serverUrl: livekitUrl, roomName: stream.room_name, token });
    } catch (error) {
      console.error("viewer token failed", error);
      return json(502, { error: "Não foi possível entrar na transmissão." });
    }
  }

  const user = await getUser(request);
  if (!admin || !roomService || !livekitReady)
    return json(503, { error: "O serviço LiveKit ainda não está configurado." });

  if (action === "start") {
    const creatorName = String(body.creatorName ?? "")
      .trim()
      .slice(0, 48);
    const title = String(body.title ?? "")
      .trim()
      .slice(0, 100);
    const game = String(body.game ?? "")
      .trim()
      .slice(0, 48);
    const source = body.source === "screen" ? "screen" : "camera";
    if (!creatorName || !title || !game)
      return json(400, { error: "Indica o nome do criador, o título e o jogo." });
    if (user) {
      const { count: activeCount, error: activeLookupError } = await admin
        .from("live_streams")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .in("status", ["starting", "live"]);
      if (activeLookupError)
        return json(500, { error: "Não foi possível verificar as tuas transmissões ativas." });
      if ((activeCount ?? 0) > 0) return json(409, { error: "Já tens uma transmissão ativa." });
    }

    const id = crypto.randomUUID();
    const roomName = `egg-${id}`;
    const hostIdentity = `host-${user?.id ?? "local"}-${id}`;
    const controlToken = makeControlToken();
    try {
      await roomService.createRoom({
        name: roomName,
        emptyTimeout: 60,
        maxParticipants: 251,
        metadata: JSON.stringify({ app: "egg-arcade", streamId: id }),
      });
      const { error: insertError } = await admin.from("live_streams").insert({
        id,
        room_name: roomName,
        host_identity: hostIdentity,
        owner_id: user?.id ?? null,
        creator_name: creatorName,
        title,
        game,
        source,
        status: "starting",
      });
      if (insertError) throw insertError;
      const { error: controlError } = await admin.from("live_stream_controls").insert({
        stream_id: id,
        token_hash: await hashControlToken(controlToken),
      });
      if (controlError) throw controlError;
      const token = await makeToken(roomName, hostIdentity, creatorName, true);
      return json(201, { streamId: id, roomName, serverUrl: livekitUrl, token, controlToken });
    } catch (error) {
      console.error("start live failed", error);
      await admin.from("live_streams").delete().eq("id", id);
      try {
        await roomService.deleteRoom(roomName);
      } catch {
        /* room may not exist */
      }
      return json(502, { error: "Não foi possível criar a transmissão." });
    }
  }

  if (action === "started") {
    const streamId = String(body.streamId ?? "");
    if (!user && !(await hasControlToken(streamId, body.controlToken)))
      return json(401, { error: "Não foi possível validar o controlo desta transmissão." });
    let streamQuery = admin
      .from("live_streams")
      .select("id,room_name,host_identity,owner_id,status")
      .eq("id", streamId)
      .eq("status", "starting");
    streamQuery = user ? streamQuery.eq("owner_id", user.id) : streamQuery.is("owner_id", null);
    const { data: stream, error } = await streamQuery.maybeSingle();
    if (error || !stream)
      return json(404, { error: "Não foi encontrada uma transmissão tua a iniciar." });
    try {
      const participants = await roomService.listParticipants(stream.room_name);
      if (!participants.some((participant) => participant.identity === stream.host_identity)) {
        return json(409, { error: "A ligação ao vídeo ainda não está ativa." });
      }
      const now = new Date().toISOString();
      const { error: updateError } = await admin
        .from("live_streams")
        .update({ status: "live", started_at: now })
        .eq("id", stream.id);
      if (updateError) throw updateError;
      return json(200, { ok: true, startedAt: now });
    } catch (error) {
      console.error("mark live started failed", error);
      return json(502, { error: "Não foi possível publicar a transmissão no feed." });
    }
  }

  if (action === "end") {
    const streamId = String(body.streamId ?? "");
    if (!user && !(await hasControlToken(streamId, body.controlToken)))
      return json(401, { error: "Não foi possível validar o controlo desta transmissão." });
    let streamQuery = admin
      .from("live_streams")
      .select("id,room_name,owner_id")
      .eq("id", streamId)
      .in("status", ["starting", "live"]);
    streamQuery = user ? streamQuery.eq("owner_id", user.id) : streamQuery.is("owner_id", null);
    const { data: stream, error } = await streamQuery.maybeSingle();
    if (error || !stream)
      return json(404, { error: "Não foi encontrada uma transmissão tua ativa." });
    await admin
      .from("live_streams")
      .update({ status: "ended", ended_at: new Date().toISOString() })
      .eq("id", stream.id);
    await admin.from("live_stream_controls").delete().eq("stream_id", stream.id);
    try {
      await roomService.deleteRoom(stream.room_name);
    } catch (error) {
      console.warn("room cleanup failed", error);
    }
    return json(200, { ok: true });
  }

  return json(400, { error: "Ação desconhecida." });
});
