import React from "react";
import { touchSeconds } from "../lib/moments";
import { playerLabel } from "../lib/squad";
import { markerEdge } from "../lib/tags";
import { timeRange } from "./MatchRuler";

// Who had the ball when within one continuous moment. The bars share the time scale of the clip.
const BallTouches = ({ moment }) => {
  const start = Number(moment.start);
  const length = Math.max(1, Number(moment.end) - start);
  const percent = (sec) => `${(sec / length) * 100}%`;

  return (
    <ol aria-label={`Ball possession in ${moment.code}`} className="basis-full min-w-0 pb-1.5 space-y-1.5">
      {moment.touches.map((t, i) => (
        <li key={i}>
          <div className="flex items-baseline gap-2 text-sm">
            <span className="flex-1 min-w-0 truncate font-semibold">{playerLabel(t.player)}</span>
            <span className="text-xs text-ink-400 tabular-nums">{timeRange(t)}</span>
            <span className="w-9 text-right font-display font-bold tabular-nums">{touchSeconds(t)}s</span>
          </div>
          <div className="relative h-1.5 mt-0.5 bg-ink-800 overflow-hidden" aria-hidden="true">
            <span
              className="absolute inset-y-0 min-w-[3px]"
              style={{
                left: percent(t.start - start),
                width: percent(t.end - t.start),
                backgroundColor: moment.color,
                boxShadow: markerEdge(moment.color),
              }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
};

export default BallTouches;
