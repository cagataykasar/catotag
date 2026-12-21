import React from "react";
import { formatTime, markerEdge } from "../lib/tags";

// Old saves have only the clip range. New saves keep the actual tap even when pre-roll was clamped.
export const tapSecond = (inst) => inst.tapAt ?? inst.start;
export const timeRange = (inst) => `${formatTime(inst.start * 1000)}–${formatTime(inst.end * 1000)}`;

const MatchRuler = ({ instances, elapsedMs }) => {
  const groups = new Map();
  const now = elapsedMs / 1000;
  let last = now;
  for (const inst of instances) {
    const group = inst.group || 1;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(inst);
    last = Math.max(last, tapSecond(inst));
  }

  const quarters = Math.max(6, Math.ceil(last / 900));
  const position = (seconds) => `${(seconds / (quarters * 900)) * 100}%`;
  // Thin out labels if the timer has been left running for hours.
  const step = Math.ceil(quarters / 10);
  const labels = Array.from({ length: Math.ceil(quarters / step) }, (_, i) => i * step);
  labels.push(quarters);

  return (
    <div aria-hidden="true" className="pl-8 pr-3 pt-1 pb-4 text-xs text-ink-400">
      <div className="relative space-y-1.5">
        <div className="relative h-5">
          {labels.map((q) => (
            <span key={q} className="absolute -translate-x-1/2" style={{ left: position(q * 900) }}>
              {q * 15}'
            </span>
          ))}
        </div>
        {[...groups.keys()]
          .sort((a, b) => a - b)
          .map((group) => (
            <div key={group} className="relative h-3.5 bg-ink-800">
              <span className="absolute -left-8 top-1/2 -translate-y-1/2 font-semibold">G{group}</span>
              {labels.map((q) => (
                <span key={q} className="absolute inset-y-0 w-px bg-ink-600/70" style={{ left: position(q * 900) }} />
              ))}
              {groups.get(group).map((inst) => {
                if (inst.continuous) {
                  const totalSec = quarters * 900;
                  const leftPct = (Math.max(0, Number(inst.start) || 0) / totalSec) * 100;
                  const spanPct = (Math.max(0, (Number(inst.end) || 0) - (Number(inst.start) || 0)) / totalSec) * 100;
                  return (
                    <span
                      key={inst.uid}
                      className="absolute inset-y-0 rounded-[1px]"
                      style={{
                        left: `${leftPct}%`,
                        width: `max(6px, ${spanPct}%)`,
                        backgroundColor: inst.color,
                        boxShadow: markerEdge(inst.color),
                      }}
                      title={`${inst.code} ${timeRange(inst)}`}
                    />
                  );
                }
                return (
                  <span
                    key={inst.uid}
                    className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-[1px]"
                    style={{
                      left: position(tapSecond(inst)),
                      backgroundColor: inst.color,
                      boxShadow: markerEdge(inst.color),
                    }}
                    title={`${inst.code} ${timeRange(inst)}`}
                  />
                );
              })}
            </div>
          ))}
        <span className="absolute top-4 -bottom-1 w-0.5 bg-accent-text" style={{ left: position(now) }} />
      </div>
    </div>
  );
};

export default MatchRuler;
