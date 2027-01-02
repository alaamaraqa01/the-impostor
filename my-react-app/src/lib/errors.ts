function getErrorMessage(err: unknown, fallback: string) {
  if (err instanceof Error && err.message) return err.message;

  if (
    typeof err === "object" &&
    err !== null &&
    "message" in err &&
    typeof err.message === "string" &&
    err.message
  ) {
    return err.message;
  }

  return fallback;
}

export function isMissingSchemaError(err: unknown) {
  const message = getErrorMessage(err, "");
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String(err.code)
      : "";

  return (
    code === "PGRST202" ||
    code === "42703" ||
    /schema cache/i.test(message) ||
    /does not exist/i.test(message) ||
    /could not find the function/i.test(message)
  );
}

function errorCode(err: unknown) {
  return typeof err === "object" && err !== null && "code" in err ? String(err.code) : "";
}

/**
 * "stale": the saved guest account expired or was deleted; signing in again fixes it.
 * "too-early": the database clock is slightly behind the login server; waiting fixes it.
 */
export function sessionProblem(err: unknown): "stale" | "too-early" | null {
  const message = getErrorMessage(err, "");
  const code = errorCode(err);

  if (/issued at future/i.test(message)) return "too-early";
  if (
    code === "PGRST301" ||
    code === "PGRST303" ||
    code === "refresh_token_not_found" ||
    code === "refresh_token_already_used" ||
    code === "session_not_found" ||
    code === "user_not_found" ||
    (code === "23503" && /host_id/i.test(message)) ||
    /invalid refresh token|jwt expired|not authenticated/i.test(message)
  ) {
    return "stale";
  }
  return null;
}

export function friendlyError(err: unknown, fallback: string) {
  const message = getErrorMessage(err, fallback);

  if (/failed to fetch|networkerror|load failed/i.test(message)) {
    return "Network error. Check your connection and try again.";
  }

  if (/rate limit/i.test(message)) {
    return "Too many new players joined from this network. Wait a few minutes, then try again.";
  }

  if (/anonymous sign-ins are disabled/i.test(message)) {
    return "Guest sign-in is switched off for this game. Ask the owner to enable it in Supabase.";
  }

  // A database constraint: the player cannot act on the raw text. The console keeps it.
  if (errorCode(err) === "23505" || errorCode(err) === "23503" || errorCode(err) === "23514") {
    return "The game database refused this action. Run supabase/setup.sql, as described in SUPABASE_SETUP.md.";
  }

  if (/discussion is already over/i.test(message)) {
    return "The discussion is already over.";
  }
  if (/already added time/i.test(message)) {
    return "You have already added time to this discussion.";
  }
  if (/vote has already closed|voting is not active/i.test(message)) {
    return "That vote has already closed.";
  }

  if (/jwt|invalid session|not authenticated|sign in/i.test(message)) {
    return "Your session expired. Refresh the page and try again.";
  }

  if (isMissingSchemaError(err) || isMissingSchemaError({ message })) {
    return "This action needs the latest database setup. Follow SUPABASE_SETUP.md in the project.";
  }

  if (/row-level security/i.test(message)) {
    return "You do not have permission to do that. Refresh the page and try again.";
  }

  if (/room not found or game already started/i.test(message)) {
    return "That room was not found, or the match has already started.";
  }

  if (/room is full/i.test(message)) {
    return "This room is full.";
  }

  if (/name is too short/i.test(message)) {
    return "Enter a name with at least 2 characters.";
  }

  if (/players_display_name_length|name is too long/i.test(message)) {
    return "Enter a name with 2 to 20 characters.";
  }

  if (/already at the table/i.test(message)) {
    return "Someone at this table already uses that name. Choose another.";
  }

  if (/everyone must be ready/i.test(message)) {
    return "Everyone must be ready before the match can start.";
  }

  if (/at least 3 players/i.test(message)) {
    return "At least 3 players are required to start.";
  }

  if (/only the host/i.test(message)) {
    return "Only the host can do that.";
  }

  if (/permission|notallowed|denied/i.test(message) && /mic|microphone|audio/i.test(message)) {
    return "Microphone permission was denied. Allow the microphone in the browser, then retry.";
  }

  if (/requested device not found|no microphone|notfounderror/i.test(message)) {
    return "No microphone was found. Connect a microphone, then retry.";
  }

  return message || fallback;
}
