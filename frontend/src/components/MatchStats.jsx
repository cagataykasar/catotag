import React from "react";
import { filterMoments, hasSecondHalf, playerStats, tagStats } from "../lib/moments";
import { markerEdge } from "../lib/tags";
import { playerLabel } from "../lib/squad";
import { sectionTitleClass } from "./ui";

const numberCell = "py-1.5 pl-3 text-right font-display font-bold text-lg leading-tight";
const headCell = "pl-3 pb-1 text-right font-medium";

// Totals that build up while tagging: per tag (split by half and outcome once those exist) and per player
const MatchStats = ({ instances }) => {
  const tags = tagStats(instances);
  const players = playerStats(instances);
  const halves = hasSecondHalf(instances);
  const outcomes = instances.some((i) => i.outcome);
  const firstHalf = new Map(tagStats(filterMoments(instances, { half: 1 })).map((s) => [s.code, s.total]));

  return (
    <div className="pt-4 space-y-4">
      <div>
        <h3 className={sectionTitleClass}>Totals</h3>
        <table className="w-full mt-2 text-sm">
          <thead className="text-xs text-ink-400">
            <tr>
              <th className="pb-1 text-left font-medium">Tag</th>
              {halves && <th className={headCell}>1st</th>}
              {halves && <th className={headCell}>2nd</th>}
              {outcomes && <th className={headCell}>Good</th>}
              {outcomes && <th className={headCell}>Bad</th>}
              <th className={headCell}>All</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-700 border-y border-ink-700">
            {tags.map((s) => (
              <tr key={s.code}>
                <th scope="row" className="py-1.5 text-left font-display font-bold text-base uppercase leading-tight">
                  <span
                    className="inline-block w-2.5 h-2.5 mr-2 rounded-[1px]"
                    style={{ backgroundColor: s.color, boxShadow: markerEdge(s.color) }}
                    aria-hidden="true"
                  />
                  {s.code}
                </th>
                {halves && <td className={`${numberCell} text-ink-200`}>{firstHalf.get(s.code) || 0}</td>}
                {halves && <td className={`${numberCell} text-ink-200`}>{s.total - (firstHalf.get(s.code) || 0)}</td>}
                {outcomes && <td className={`${numberCell} text-good`}>{s.good || ""}</td>}
                {outcomes && <td className={`${numberCell} text-live`}>{s.bad || ""}</td>}
                <td className={numberCell}>{s.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {players.length > 0 && (
        <div>
          <h3 className={sectionTitleClass}>Players</h3>
          <ul className="mt-2 divide-y divide-ink-700 border-y border-ink-700">
            {players.map(({ player, total, codes, ballSec }) => (
              <li key={playerLabel(player)} className="py-1.5 flex items-baseline gap-2">
                <span className="w-8 shrink-0 font-display font-bold text-lg leading-tight">{player.number ?? ""}</span>
                <span className="flex-1 min-w-0">
                  <span className="block truncate text-sm font-semibold">{player.name}</span>
                  <span className="block text-xs text-ink-400">
                    {codes.map(([code, n]) => `${code} ${n}`).join(" · ")}
                    {ballSec > 0 && ` · ${ballSec}s on the ball`}
                  </span>
                </span>
                <span className="font-display font-bold text-lg leading-tight">{total}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default MatchStats;
