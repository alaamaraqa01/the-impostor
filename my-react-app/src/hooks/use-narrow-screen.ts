import { useSyncExternalStore } from "react";

// The same width as the phone rules in index.css.
const query = window.matchMedia("(max-width: 720px)");

function subscribe(onChange: () => void) {
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export default function useNarrowScreen() {
  return useSyncExternalStore(subscribe, () => query.matches);
}
