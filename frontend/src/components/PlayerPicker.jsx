import React, { useEffect, useMemo, useState } from "react";
import { playerKeyText, playerLabel, sortPlayers } from "../lib/squad";
import { markerEdge } from "../lib/tags";

const isSamePlayer = (assigned, candidate) => {
  if (!assigned || !candidate) return false;
  if (assigned.id && candidate.id) return assigned.id === candidate.id;
  return assigned.number === candidate.number && assigned.name === candidate.name;
};

// Disambiguate shared surnames (e.g. "L. Hernández" vs "T. Hernández") while keeping keys compact.
const buildKeyLabels = (players) => {
  const base = players.map((p) => ({ p, ...playerKeyText(p) }));
  const surnameCounts = new Map();
  for (const item of base) {
    const key = item.small.toLowerCase();
    if (key) surnameCounts.set(key, (surnameCounts.get(key) || 0) + 1);
  }

  const initialLabels = base.map((item) => {
    const key = item.small.toLowerCase();
    if (!key || (surnameCounts.get(key) || 0) <= 1) return item.small;
    const words = (item.p.name || "").split(" ").filter(Boolean);
    return words.length > 1 ? `${words[0][0]}. ${item.small}` : item.small;
  });

  const initialCounts = new Map();
  for (const label of initialLabels) {
    const key = label.toLowerCase();
    if (key) initialCounts.set(key, (initialCounts.get(key) || 0) + 1);
  }

  const map = new Map();
  base.forEach((item, idx) => {
    const candidate = initialLabels[idx];
    const small =
      candidate && (initialCounts.get(candidate.toLowerCase()) || 0) > 1
        ? item.p.name || candidate
        : candidate;
    map.set(item.p.id, { big: item.big, small });
  });
  return map;
};

// Non-modal player assignment panel: docked above the mobile tab bar, in-column on desktop.
// With `heldSec` it follows the ball instead: it stays open, and the marked player shows the seconds held.
const PlayerPicker = ({ moment, minute, squad = [], onPick, onSkip, skipLabel = "Skip", heldSec = null }) => {
  const [showBench, setShowBench] = useState(false);

  // Always reset to pitch view when targeting a different moment
  useEffect(() => {
    setShowBench(false);
  }, [moment?.uid]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onSkip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onSkip]);

  const { pitchPlayers, benchPlayers, allSorted } = useMemo(() => {
    const sorted = sortPlayers(squad);
    return {
      pitchPlayers: sorted.filter((p) => p.onPitch),
      benchPlayers: sorted.filter((p) => !p.onPitch),
      allSorted: sorted,
    };
  }, [squad]);

  // `players` marks several at once, for moments that take more than one
  const isAssigned = (p) => (moment?.players || [moment?.player]).some((assigned) => isSamePlayer(assigned, p));
  const hasPitch = pitchPlayers.length > 0;
  const hasToggle = hasPitch && benchPlayers.length > 0;
  const visiblePlayers = !hasPitch ? allSorted : showBench ? benchPlayers : pitchPlayers;
  const keyLabels = useMemo(() => buildKeyLabels(allSorted), [allSorted]);
  const assignedOnBench = hasToggle && benchPlayers.some(isAssigned);

  if (allSorted.length === 0) return null;

  return (
    <div
      role="region"
      aria-label={`Assign player for ${moment?.code || "moment"}`}
      className="player-picker fixed inset-x-0 z-20 bottom-[calc(65px+env(safe-area-inset-bottom))] md:bottom-0 md:pb-[env(safe-area-inset-bottom)] lg:sticky lg:inset-x-auto lg:top-[204px] lg:pb-0 lg:mb-4 bg-ink-900 border-t-2 border-accent-text lg:border lg:border-accent-text lg:rounded shadow-[0_-8px_24px_rgb(0_0_0/0.45)] lg:shadow-none motion-safe:animate-picker-in lg:motion-safe:animate-picker-in-desktop"
    >
      <div className="player-picker-head h-11 px-3 flex items-center gap-1.5 border-b border-ink-700">
        {moment?.color && (
          <span
            className="w-2.5 h-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: moment.color, boxShadow: markerEdge(moment.color) }}
          />
        )}
        <span className="flex-1 min-w-0 font-display font-bold text-base uppercase truncate">
          {moment?.code}
          {Number.isFinite(minute) && (
            <span className="text-ink-400 font-semibold tabular-nums"> · {minute}'</span>
          )}
        </span>
        {hasToggle && (
          <button
            type="button"
            onClick={() => setShowBench((v) => !v)}
            aria-pressed={showBench}
            className={`relative shrink-0 h-11 px-2.5 rounded font-display font-bold text-xs min-[360px]:text-sm uppercase tracking-wider transition ${
              showBench
                ? "text-accent-text bg-accent/15"
                : "text-ink-200 hover:bg-ink-800"
            }`}
          >
            {showBench ? `Pitch (${pitchPlayers.length})` : `Bench (${benchPlayers.length})`}
            {!showBench && assignedOnBench && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-accent-text absolute top-2 right-1"
                aria-hidden="true"
              />
            )}
          </button>
        )}
        <button
          type="button"
          onClick={onSkip}
          className="shrink-0 h-11 px-2.5 -mr-1.5 rounded font-display font-bold text-xs min-[360px]:text-sm uppercase tracking-wider text-ink-400 hover:text-fg hover:bg-ink-800"
        >
          {skipLabel}
        </button>
      </div>

      <div className="player-picker-keys grid grid-cols-4 gap-1.5 p-2.5 max-h-[188px] lg:max-h-[280px] overflow-y-auto overscroll-contain">
        {visiblePlayers.map((player) => {
          const { big, small } = keyLabels.get(player.id) || playerKeyText(player);
          const assigned = isAssigned(player);
          const fullLabel = playerLabel(player);
          return (
            <button
              key={player.id}
              type="button"
              onClick={() => onPick(player)}
              aria-pressed={assigned}
              aria-label={fullLabel}
              title={fullLabel}
              className={`relative min-w-0 h-[52px] px-1.5 rounded border touch-manipulation select-none flex flex-col items-center justify-center transition ${
                assigned
                  ? "bg-accent text-on-accent border-accent"
                  : "bg-ink-800 border-ink-700 text-fg hover:bg-ink-700 active:bg-accent active:text-on-accent"
              }`}
            >
              {assigned && heldSec !== null && (
                <span className="absolute top-1 right-1 text-[11px] leading-none font-semibold tabular-nums" aria-hidden="true">
                  {heldSec}s
                </span>
              )}
              <span className="max-w-full truncate font-display font-bold text-[22px] leading-none tabular-nums">
                {big}
              </span>
              {small && (
                <span
                  className={`max-w-full truncate text-[11px] leading-tight mt-0.5 ${
                    assigned ? "text-on-accent font-semibold" : "text-ink-400"
                  }`}
                >
                  {small}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default PlayerPicker;
