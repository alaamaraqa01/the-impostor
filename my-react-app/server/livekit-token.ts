import type { IncomingMessage, ServerResponse } from "node:http";
import { AccessToken } from "livekit-server-sdk";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function readBody(req: IncomingMessage) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(
  res: ServerResponse,
  status: number,
  payload: Record<string, unknown>
) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.end(JSON.stringify(payload));
}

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
  const { data: allowed, error: voiceError } = await supabase.rpc(
    "can_join_voice",
    { p_room_id: roomId }
  );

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

export async function handleLivekitToken(
  req: IncomingMessage,
  res: ServerResponse,
  env: Record<string, string>
) {
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.end();
    return;
  }

  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const livekitUrl = env.LIVEKIT_URL || env.VITE_LIVEKIT_URL;
  const apiKey = env.LIVEKIT_API_KEY;
  const apiSecret = env.LIVEKIT_API_SECRET;
  const supabaseUrl = env.VITE_SUPABASE_URL;
  const supabaseKey = env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!livekitUrl || !apiKey || !apiSecret) {
    sendJson(res, 503, { error: "Voice chat is not configured" });
    return;
  }

  if (!supabaseUrl || !supabaseKey) {
    sendJson(res, 503, { error: "Supabase is not configured" });
    return;
  }

  try {
    const authHeader = req.headers.authorization ?? "";
    const accessToken = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7)
      : "";
    const body = await readBody(req);
    const roomId = typeof body.roomId === "string" ? body.roomId.trim() : "";

    if (!accessToken) {
      sendJson(res, 401, { error: "Sign in before joining voice chat" });
      return;
    }

    if (!roomId || !UUID_PATTERN.test(roomId)) {
      sendJson(res, 400, { error: "A valid room is required to join voice" });
      return;
    }

    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userError } =
      await supabase.auth.getUser(accessToken);
    if (userError || !userData.user) {
      sendJson(res, 401, { error: "Invalid session" });
      return;
    }

    const allowed = await canJoinVoice(supabase, userData.user.id, roomId);
    if (!allowed) {
      sendJson(res, 403, { error: "You cannot join voice for this room" });
      return;
    }

    const { data: player } = await supabase
      .from("players")
      .select("display_name")
      .eq("room_id", roomId)
      .eq("user_id", userData.user.id)
      .maybeSingle();

    const token = new AccessToken(apiKey, apiSecret, {
      identity: userData.user.id,
      name: player?.display_name ?? "Player",
      ttl: "2h",
    });
    token.addGrant({
      roomJoin: true,
      room: `impostor-${roomId}`,
      canPublish: true,
      canSubscribe: true,
      canPublishData: false,
    });

    sendJson(res, 200, {
      token: await token.toJwt(),
      url: livekitUrl,
    });
  } catch (error) {
    sendJson(res, 500, {
      error:
        error instanceof Error
          ? error.message
          : "Could not create a voice token",
    });
  }
}
