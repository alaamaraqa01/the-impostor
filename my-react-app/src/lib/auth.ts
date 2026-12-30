import type { User } from "@supabase/supabase-js";
import { sessionProblem } from "./errors";
import { supabase } from "./supabase";

let pendingSignIn: Promise<User> | null = null;

async function signIn(): Promise<User> {
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (data.session) return data.session.user;

  // An expired or deleted guest account cannot be renewed, so start a new one. A network
  // problem is different: the account may be fine, and a new one would lose the seat.
  if (sessionError && sessionProblem(sessionError) !== "stale") throw sessionError;

  const { data: created, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  if (!created.user) throw new Error("Could not sign in. Try again.");
  return created.user;
}

/** Calls made together share one sign-in, so a device never ends up with two accounts. */
export function authenticatePlayer(): Promise<User> {
  pendingSignIn ??= signIn().finally(() => {
    pendingSignIn = null;
  });
  return pendingSignIn;
}

/**
 * Signs in, then runs a request. If the server says the saved login is no longer valid,
 * it gets a new one and tries once more.
 */
export async function withPlayer<T>(
  request: () => PromiseLike<{ data: T; error: unknown }>
): Promise<{ user: User; data: T }> {
  let user = await authenticatePlayer();
  let result = await request();
  const problem = result.error ? sessionProblem(result.error) : null;

  if (problem === "stale") {
    await supabase.auth.signOut({ scope: "local" });
    user = await authenticatePlayer();
    result = await request();
  } else if (problem === "too-early") {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    result = await request();
  }

  if (result.error) throw result.error;
  return { user, data: result.data };
}
