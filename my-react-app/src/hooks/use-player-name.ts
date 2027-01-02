import { useState } from "react";
import { playerNameError } from "../lib/validation";

const NAME_KEY = "impostor-player-name";

/** The player's name, remembered on this device. The error only shows once they have left the field. */
export default function usePlayerName() {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? "");
  const [touched, setTouched] = useState(false);
  const problem = playerNameError(name);

  return {
    name,
    isValid: !problem,
    error: touched ? problem : null,
    touch: () => setTouched(true),
    change: (next: string) => {
      setName(next);
      localStorage.setItem(NAME_KEY, next);
    },
  };
}
