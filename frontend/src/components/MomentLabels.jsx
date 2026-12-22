import React from "react";
import { MinusIcon, PlusIcon, StarIcon } from "./Icons";

// Quick moment qualifiers: star (key moment) and mutually exclusive good/bad outcome toggles.
const MomentLabels = ({ moment, onChange, size = "strip" }) => {
  const starred = Boolean(moment?.starred);
  const outcome = moment?.outcome || null;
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
        aria-pressed={outcome === "good"}
        title="Good"
        onClick={() => onChange({ outcome: outcome === "good" ? null : "good" })}
        className={`${base} ${
          outcome === "good"
            ? `text-good bg-good/15${isRow ? " border-good/60" : ""}`
            : idle
        }`}
      >
        <PlusIcon className="w-[18px] h-[18px]" />
      </button>
      <button
        type="button"
        aria-label="Bad"
        aria-pressed={outcome === "bad"}
        title="Bad"
        onClick={() => onChange({ outcome: outcome === "bad" ? null : "bad" })}
        className={`${base} ${
          outcome === "bad"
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
