import React from "react";
import { isBad, isGood, outcomeOf } from "../lib/moments";
import { MinusIcon, PlusIcon, StarIcon } from "./Icons";

// Quick moment qualifiers: star (key moment) and good/bad outcome, in any combination.
const MomentLabels = ({ moment, onChange, size = "strip" }) => {
  const starred = Boolean(moment?.starred);
  const good = isGood(moment);
  const bad = isBad(moment);
  const isRow = size === "row";

  const base =
    "w-11 h-11 shrink-0 grid place-items-center rounded touch-manipulation transition" +
    (isRow ? " border" : "");
  const idle = isRow
    ? "border-ink-600 text-ink-400 hover:text-fg hover:bg-ink-800"
    : "text-ink-400 hover:text-fg hover:bg-ink-800";

  return (
    <div className={`inline-flex items-center shrink-0 ${isRow ? "gap-1" : ""}`}>
      <button
        type="button"
        aria-label="Key moment"
        aria-pressed={starred}
        title="Key moment"
        onClick={() => onChange({ starred: !starred })}
        className={`${base} ${
          starred
            ? `text-accent-text bg-accent/15${isRow ? " border-accent-text/60" : ""}`
            : idle
        }`}
      >
        <StarIcon filled={starred} className="w-[18px] h-[18px]" />
      </button>
      <button
        type="button"
        aria-label="Good"
        aria-pressed={good}
        title="Good"
        onClick={() => onChange({ outcome: outcomeOf(!good, bad) })}
        className={`${base} ${
          good
            ? `text-good bg-good/15${isRow ? " border-good/60" : ""}`
            : idle
        }`}
      >
        <PlusIcon className="w-[18px] h-[18px]" />
      </button>
      <button
        type="button"
        aria-label="Bad"
        aria-pressed={bad}
        title="Bad"
        onClick={() => onChange({ outcome: outcomeOf(good, !bad) })}
        className={`${base} ${
          bad
            ? `text-live bg-live/15${isRow ? " border-live/60" : ""}`
            : idle
        }`}
      >
        <MinusIcon className="w-[18px] h-[18px]" />
      </button>
    </div>
  );
};

export default MomentLabels;
