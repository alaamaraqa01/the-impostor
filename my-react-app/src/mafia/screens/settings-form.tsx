import { Minus, Plus } from "lucide-react";
import { roleArt } from "../art/cast";
import Portrait from "../art/portrait";
import { balancedRoles, MAX_MAFIA_PLAYERS, MIN_MAFIA_PLAYERS, ROLES, settingsProblem, totalRoles } from "../rules";
import type { MafiaTextKey, Say } from "../text";
import type { MafiaSettings, Role } from "../types";

interface FormProps {
  say: Say;
  value: MafiaSettings;
  /** Players already in the room. */
  seated?: number;
  onChange: (next: MafiaSettings) => void;
}

const COUNTS: Record<Role, { key: "mafia_count" | "doctor_count" | "investigator_count" | "citizen_count"; min: number; max: number; face: string }> = {
  mafia: { key: "mafia_count", min: 1, max: 9, face: "mask" },
  doctor: { key: "doctor_count", min: 0, max: 5, face: "crown" },
  investigator: { key: "investigator_count", min: 0, max: 5, face: "mask" },
  citizen: { key: "citizen_count", min: 0, max: 19, face: "compass" },
};

const TIMERS = [
  ["discussion", "discussion_seconds", 30, 600, 30],
  ["voting", "voting_seconds", 15, 180, 15],
  ["night", "night_seconds", 10, 90, 5],
  ["revote", "revote_seconds", 10, 120, 10],
] as const;

const SWITCHES = [
  ["revealRole", "reveal_role", "revealRoleHint"],
  ["doctorSelf", "doctor_self", null],
  ["doctorRepeat", "doctor_repeat", null],
] as const;

export default function SettingsForm({ say, value, seated = 0, onChange }: FormProps) {
  const total = totalRoles(value);
  const problem = settingsProblem(value, seated);
  const change = (patch: Partial<MafiaSettings>) => onChange({ ...value, ...patch });

  return (
    <div className="m-form">
      <section>
        <div className="m-form-row is-total">
          <div>
            <h3>{say("total")}</h3>
            <p>{say("suggested")}</p>
          </div>
          <Counter
            label={say("total")} text={String(total)} value={total} min={Math.max(MIN_MAFIA_PLAYERS, seated)} max={MAX_MAFIA_PLAYERS}
            onChange={(players) => change(balancedRoles(players))}
          />
        </div>
        <div className="m-role-counts">
          {ROLES.map((role) => {
            const { key, min, max, face } = COUNTS[role];
            return (
              <div key={role} className={`m-role-count is-${role}`}>
                <Portrait art={roleArt(role, face)} />
                <div>
                  <h3>{say(`roles_${role}`)}</h3>
                  <Counter label={say(`roles_${role}`)} text={String(value[key])} value={value[key]} min={min} max={max} onChange={(next) => change({ [key]: next })} />
                </div>
              </div>
            );
          })}
        </div>
        {problem && <p role="alert" className="m-problem">{say(problem)}</p>}
      </section>

      <section>
        <h2>{say("timers")}</h2>
        <div className="m-form-pairs">
          {TIMERS.map(([label, key, min, max, step]) => (
            <div key={key} className="m-form-row">
              <h3>{say(label)}</h3>
              <Counter label={say(label)} text={say("seconds", { count: value[key] })} value={value[key]} min={min} max={max} step={step} onChange={(next) => change({ [key]: next })} />
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2>{say("rules")}</h2>
        {SWITCHES.map(([label, key, hint]) => (
          <button key={key} type="button" role="switch" aria-checked={value[key]} className="m-form-row m-switch" onClick={() => change({ [key]: !value[key] })}>
            <span><strong>{say(label)}</strong>{hint && <small>{say(hint)}</small>}</span>
            <i aria-hidden="true" />
          </button>
        ))}
        <div className="m-form-row" role="group" aria-label={say("tieRule")}>
          <span><strong>{say("tieRule")}</strong><small>{say("tieHint")}</small></span>
          <span className="m-segments">
            {([["random", "tieRandom"], ["nobody", "tieNobody"]] satisfies [MafiaSettings["tie_rule"], MafiaTextKey][]).map(([rule, label]) => (
              <button key={rule} type="button" aria-pressed={value.tie_rule === rule} onClick={() => change({ tie_rule: rule })}>{say(label)}</button>
            ))}
          </span>
        </div>
      </section>
    </div>
  );
}

interface CounterProps { label: string; text: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void }

function Counter({ label, text, value, min, max, step = 1, onChange }: CounterProps) {
  return (
    <span className="m-counter" role="group" aria-label={label}>
      <button type="button" aria-label={`${label} −${step}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}><Minus size={17} /></button>
      <output>{text}</output>
      <button type="button" aria-label={`${label} +${step}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}><Plus size={17} /></button>
    </span>
  );
}
