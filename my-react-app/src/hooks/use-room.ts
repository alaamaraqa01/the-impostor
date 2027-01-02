import { useEffect, useState, useSyncExternalStore } from "react";
import { createLobbyActions } from "../room/lobby-actions";
import { createMatchActions } from "../room/match-actions";
import { createRoomStore } from "../room/store";
import { changeActor, connectRoom, syncClock } from "../room/sync";

function createRoom() {
  const store = createRoomStore();
  return {
    store,
    actions: {
      ...createLobbyActions(store),
      ...createMatchActions(store),
      setActorUserId: (id: string | null) => changeActor(store, id),
      clearError: () => store.set({ error: null }),
    },
  };
}

/** The room this device is in: its state, plus every action a player can take. */
export default function useRoom() {
  const [{ store, actions }] = useState(createRoom);
  const state = useSyncExternalStore(store.subscribe, store.get);
  const { roomId } = state;

  useEffect(() => {
    if (!roomId) {
      void actions.restoreRoom();
      return;
    }
    void syncClock(store);
    return connectRoom(store, roomId);
  }, [actions, roomId, store]);

  return { ...state, ...actions };
}

export type Room = ReturnType<typeof useRoom>;
