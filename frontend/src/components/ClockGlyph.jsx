import React from "react";
import { PauseIcon, PlayIcon } from "./Icons";

// Transient pause/play plate flashed over the tag grid without blocking taps.
// Sticky bounds keep the plate inside the viewport when a custom grid is taller than the screen.
const ClockGlyph = ({ kind = "pause" }) => {
  const isPause = kind === "pause";

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-10 pointer-events-none flex items-center justify-center"
    >
      <div
        className={`sticky top-[152px] md:top-[212px] bottom-[max(96px,28dvh)] w-40 h-40 rounded border-4 bg-ink-950/95 flex flex-col items-center justify-center gap-1 motion-safe:animate-state-glyph motion-reduce:animate-state-glyph-reduced ${
          isPause ? "border-paused text-paused" : "border-accent-text text-accent-text"
        }`}
      >
        {isPause ? <PauseIcon className="w-20 h-20" /> : <PlayIcon className="w-20 h-20" />}
        <span className="font-display font-bold text-2xl uppercase tracking-[0.06em] leading-none">
          {isPause ? "Paused" : "Live"}
        </span>
      </div>
    </div>
  );
};

export default ClockGlyph;
