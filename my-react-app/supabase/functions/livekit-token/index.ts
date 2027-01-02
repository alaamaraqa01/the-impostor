import { AccessToken } from "npm:livekit-server-sdk@2";
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isMissingFunction(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  return (
    error.code === "PGRST202" ||
    /schema cache/i.test(error.message ?? "") ||
    /could not find the function/i.test(error.message ?? "")
  );
}

async function canJoinVoice(
  supabase: SupabaseClient,
  userId: string,
  roomId: string
) {
  const { data: allowed, error: voiceError } = await supabase.rpc("can_join_voice", {
    p_room_id: roomId,
  });

  if (!voiceError) return allowed === true;
  if (!isMissingFunction(voiceError)) {
    throw new Error(voiceError.message);
  }

  const { data: player, error: playerError } = await supabase
    .from("players")
    .select("user_id")
    .eq("room_id", roomId)
    .eq("user_id", userId)
    .maybeSingle();

  if (playerError) throw new Error(playerError.message);
  if (player) return true;

  const { data: room, error: roomError } = await supabase
    .from("rooms")
    .select("host_id, game_mode")
    .eq("id", roomId)
    .maybeSingle();

  if (roomError?.message?.includes("game_mode")) {
    const fallbackRoom = await supabase
      .from("rooms")
      .select("host_id")
      .eq("id", roomId)
      .maybeSingle();
    if (fallbackRoom.error) throw new Error(fallbackRoom.error.message);
    return fallbackRoom.data?.host_id === userId;
  }

  if (roomError) throw new Error(roomError.message);
  if (!room) return false;
  if (room.game_mode && room.game_mode !== "online") return false;
  return room.host_id === userId;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(payload: Record<string, unknown>, status = 200) {
  return Response.json(payload, { status, headers: CORS_HEADERS });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  const livekitUrl = Deno.env.get("LIVEKIT_URL");
  const apiKey = Deno.env.get("LIVEKIT_API_KEY");
  const apiSecret = Deno.env.get("LIVEKIT_API_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  // The public key the app already uses. Projects with the new API keys may have no working legacy key.
  const supabaseAnon = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY");

  if (!livekitUrl || !apiKey || !apiSecret || !supabaseUrl || !supabaseAnon) {
    return json({ error: "Voice chat is not configured" }, 503);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const body = await req.json().catch(() => ({}));
  const roomId = typeof body.roomId === "string" ? body.roomId.trim() : "";

  if (!accessToken) {
    return json({ error: "Sign in before joining voice chat" }, 401);
  }
  if (!roomId || !UUID_PATTERN.test(roomId)) {
    return json({ error: "A valid room is required to join voice" }, 400);
  }

  const supabase = createClient(supabaseUrl, supabaseAnon, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(accessToken);
  if (userError || !userData.user) {
    return json({ error: "Invalid session" }, 401);
  }

  try {
    const allowed = await canJoinVoice(supabase, userData.user.id, roomId);
    if (!allowed) {
      return json({ error: "You cannot join voice for this room" }, 403);
    }
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "You cannot join voice for this room" }, 403);
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: userData.user.id,
    ttl: "2h",
  });
  token.addGrant({
    roomJoin: true,
    room: `impostor-${roomId}`,
    canPublish: true,
    canSubscribe: true,
    canPublishData: false,
  });

  return json({
    token: await token.toJwt(),
    url: livekitUrl,
  });
});
