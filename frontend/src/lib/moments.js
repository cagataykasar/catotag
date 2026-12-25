import { formatTime } from "./tags";
import { playerLabel } from "./squad";

// A tagged moment ("instance") may carry, on top of its code and clip range:
//   player:  { id, number, name } copied from the squad when it was assigned
//   starred: a key moment
//   outcome: "good" | "bad"
//   period:  2 when it was tagged in the second half
// All of them are optional; matches saved by older versions have none of them.

// Old saves have only the clip range. New saves keep the actual tap even when pre-roll was clamped.
export const tapSecond = (inst) => inst.tapAt ?? inst.start;
export const matchMinute = (inst) => Math.floor(tapSecond(inst) / 60) + 1;

export const hasSecondHalf = (instances) => instances.some((i) => i.period === 2);
export const periodLabel = (period) => (period === 2 ? "2nd half" : "1st half");

// Which moments an export or a summary covers
export const filterMoments = (instances, { half = 0, starredOnly = false } = {}) =>
  instances.filter((i) => (!half || (i.period || 1) === half) && (!starredOnly || i.starred));

// Extra labels of a moment, as exported to the XML after the event label. The half is left out
// by default: a match without a marked second half would otherwise read "1st half" throughout.
export const momentLabels = (inst, withHalf = false) => {
  const labels = [];
  const player = playerLabel(inst.player);
  if (player) labels.push({ group: "Player", text: player });
  if (inst.starred) labels.push({ group: "Highlight", text: "Starred" });
  if (inst.outcome) labels.push({ group: "Outcome", text: inst.outcome === "good" ? "Good" : "Bad" });
  if (withHalf) labels.push({ group: "Half", text: periodLabel(inst.period) });
  return labels;
};

export const labelsChanged = (a, b) => JSON.stringify(momentLabels(a)) !== JSON.stringify(momentLabels(b));

export const countByCode = (instances) => {
  const counts = new Map();
  for (const { code } of instances) counts.set(code, (counts.get(code) || 0) + 1);
  return counts;
};

export const tagStats = (instances) => {
  const stats = new Map();
  for (const inst of instances) {
    if (!stats.has(inst.code)) {
      stats.set(inst.code, { code: inst.code, color: inst.color, total: 0, good: 0, bad: 0, starred: 0 });
    }
    const s = stats.get(inst.code);
    s.total += 1;
    if (inst.outcome === "good") s.good += 1;
    if (inst.outcome === "bad") s.bad += 1;
    if (inst.starred) s.starred += 1;
  }
  return [...stats.values()];
};

// Grouped by the exported label, so a player keeps one row even if the squad was re-entered
export const playerStats = (instances) => {
  const stats = new Map();
  for (const inst of instances) {
    const key = playerLabel(inst.player);
    if (!key) continue;
    if (!stats.has(key)) stats.set(key, { player: inst.player, total: 0, codes: new Map() });
    const s = stats.get(key);
    s.total += 1;
    s.codes.set(inst.code, (s.codes.get(inst.code) || 0) + 1);
  }
  return [...stats.values()].map((s) => ({ ...s, codes: [...s.codes] })).sort((a, b) => b.total - a.total);
};

// Plain-text half-time message for a chat
export const matchSummary = ({ instances, teamA, teamB, elapsedMs, half = 0, starredOnly = false }) => {
  const [a, b] = [(teamA || "").trim(), (teamB || "").trim()];
  const lines = [`${a || b ? `${a || "Home"} vs ${b || "Away"}` : "Match"} · ${
    half ? periodLabel(half) : formatTime(elapsedMs)
  }${starredOnly ? " · key moments only" : ""}`, ""];
  for (const { code, total, good, bad } of tagStats(instances)) {
    const split = [good && `${good} good`, bad && `${bad} bad`].filter(Boolean).join(", ");
    lines.push(`${code} ${total}${split ? ` (${split})` : ""}`);
  }
  const players = playerStats(instances);
  if (players.length) {
    lines.push("", "Players");
    for (const { player, codes } of players) {
      lines.push(`${playerLabel(player)}: ${codes.map(([code, n]) => `${code} ${n}`).join(", ")}`);
    }
  }
  const starred = instances.filter((i) => i.starred).sort((x, y) => tapSecond(x) - tapSecond(y));
  if (starred.length) {
    lines.push("", "Key moments");
    for (const i of starred) {
      const player = playerLabel(i.player);
      lines.push(`★ ${matchMinute(i)}' ${i.code}${player ? `, ${player}` : ""}`);
    }
  }
  return lines.join("\n");
};
