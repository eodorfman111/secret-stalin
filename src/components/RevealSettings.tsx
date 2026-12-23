import type { RevealMode } from "@/lib/game/types";

const OPTIONS: { id: RevealMode; title: string; detail: string }[] = [
  {
    id: "narrator",
    title: "Virtual Narrator",
    detail: "After everyone checks their card, a timed night script runs. One phone can speak it aloud.",
  },
  {
    id: "in_person",
    title: "No Narrator (In Person)",
    detail: "Players close their eyes and run the night themselves. Teammate names stay off the cards.",
  },
  {
    id: "screen",
    title: "Reveal on Screen",
    detail: "No closing eyes. Fascists see their teammates on the role card, then play begins.",
  },
];

export function RevealSettings({
  mode,
  disabled,
  onChange,
}: {
  mode: RevealMode;
  disabled?: boolean;
  onChange?: (mode: RevealMode) => void;
}) {
  return (
    <fieldset className="reveal-settings" disabled={disabled}>
      <legend>Reveal your cards</legend>
      {OPTIONS.map((option) => (
        <label key={option.id} className={mode === option.id ? "on" : ""}>
          <input
            type="radio"
            name="reveal-mode"
            checked={mode === option.id}
            disabled={disabled || !onChange}
            onChange={() => onChange?.(option.id)}
          />
          <span>
            <b>{option.title}</b>
            <small>{option.detail}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
