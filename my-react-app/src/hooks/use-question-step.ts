import { useState } from "react";

const STEP_KEY = "impostor-question-step";

function readStep(round: string) {
  try {
    const stored = JSON.parse(sessionStorage.getItem(STEP_KEY) ?? "null") as { round?: string; step?: number } | null;
    return stored?.round === round && typeof stored.step === "number" ? stored.step : 0;
  } catch {
    return 0;
  }
}

/**
 * How many questions of this round are finished, when everybody shares one device. There is no other
 * device to tell, so it is kept in this tab, where a refresh finds it again.
 */
export default function useQuestionStep(round: string) {
  const [saved, setSaved] = useState(() => ({ round, step: readStep(round) }));
  const step = saved.round === round ? saved.step : readStep(round);

  const finishQuestion = () => {
    const next = { round, step: step + 1 };
    sessionStorage.setItem(STEP_KEY, JSON.stringify(next));
    setSaved(next);
  };
  return [step, finishQuestion] as const;
}
