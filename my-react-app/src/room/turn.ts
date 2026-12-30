import type { RoundQuestion } from "../types/game";

/**
 * The order of the questions: whoever has just answered asks next. The pairs are random in Round 1, and the
 * seed (the start time, the same on every device) picks who begins.
 */
export function questionOrder(questions: RoundQuestion[], seed: number): RoundQuestion[] {
  const waiting = [...questions];
  const ordered: RoundQuestion[] = [];
  let next = waiting.length > 0 ? Math.abs(Math.trunc(seed)) % waiting.length : 0;
  while (waiting.length > 0) {
    const [question] = waiting.splice(next, 1);
    ordered.push(question);
    next = Math.max(0, waiting.findIndex((item) => item.askerId === question.targetId));
  }
  return ordered;
}

/**
 * Whose question it is during a discussion. The time is split evenly between the pairs, in the order the
 * server lists them, so every device works out the same turn from the shared clock.
 */
export function currentTurn(questions: RoundQuestion[], elapsedSeconds: number, totalSeconds: number) {
  if (questions.length === 0 || totalSeconds <= 0) return null;
  const share = totalSeconds / questions.length;
  const elapsed = Math.min(Math.max(elapsedSeconds, 0), totalSeconds);
  const index = Math.min(Math.floor(elapsed / share), questions.length - 1);
  return {
    ...questions[index],
    number: index + 1,
    secondsLeft: Math.ceil((index + 1) * share - elapsed),
  };
}
