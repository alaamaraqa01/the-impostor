import { useEffect, useState, useSyncExternalStore } from "react";
import { createMafiaStore } from "./store";

/** `signal` is anything that changes when the room does, such as the player list: the state is then read again. */
export default function useMafia(roomId: string, signal: unknown) {
  const [store] = useState(() => createMafiaStore(roomId));
  const snapshot = useSyncExternalStore(store.subscribe, store.get);

  useEffect(() => store.start(), [store]);
  useEffect(() => store.refresh(), [store, signal]);

  return { ...snapshot, actions: store.actions };
}
