export function roomJoinUrl(roomCode: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("join", roomCode.trim().toUpperCase());
  url.hash = "";
  return url.toString();
}

export function readJoinCodeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("join")?.trim().toUpperCase() ?? "";
  return code.length === 6 ? code : "";
}

/** After joining, so that a later reload does not lead back to an old invitation. */
export function forgetJoinCode() {
  const url = new URL(window.location.href);
  url.searchParams.delete("join");
  window.history.replaceState(null, "", url);
}

/** The Clipboard API is missing on plain-http addresses, such as a phone on the same Wi-Fi. */
export async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = value;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand("copy");
    field.remove();
    return copied;
  }
}
