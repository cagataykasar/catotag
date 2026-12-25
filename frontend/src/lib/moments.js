import { formatTime } from "./tags";
import { playerLabel } from "./squad";

// A tagged moment ("instance") may carry, on top of its code and clip range:
//   player:  { id, number, name } copied from the squad when it was assigned
//   starred: a key moment
//   outcome: "good" | "bad"
//   period:  2 when it was tagged in the second half
//   touches: [{ player, start, end }] who had the ball when, in match seconds (continuous tags)
// All of them are optional; matches saved by older versions have none of them.

// Old saves have only the clip range. New saves keep the actual tap even when pre-roll was clamped.
export const tapSecond = (inst) => inst.tapAt ?? inst.start;
export const matchMinute = (inst) => Math.floor(tapSecond(inst) / 60) + 1;

// While a continuous tag records, every player tap is kept as { player, at }. The ball stays with
// that player until the next tap or the stop. Stretches without any length are left out: a tap
// corrected while the clock stood still, or one overtaken by a clock correction.
export const closeTouches = (taps = [], stopAt) => {
  const round = (sec) => parseFloat(sec.toFixed(3));
  return taps
    .map(({ player, at }, i) => ({ player, start: round(at), end: round(Math.min(stopAt, taps[i + 1]?.at ?? stopAt)) }))
    .filter((t) => t.end > t.start);
};

export const shiftTouches = (touches, deltaSec) =>
  touches
    .map((t) => ({
      ...t,
      start: parseFloat(Math.max(0, t.start + deltaSec).toFixed(3)),
      end: parseFloat((t.end + deltaSec).toFixed(3)),
    }))
    .filter((t) => t.end > t.start);

export const touchSeconds = (touch) => Math.max(1, Math.round(touch.end - touch.start));

// Labels hold plain text, so editing software can only jump to a clip. This adds one clip per spell
// on the ball, all under one code per tag ("BUILD-UP ON BALL") so they share a single timeline row.
export const withBallClips = (instances) =>
  instances.flatMap((inst) => [
    inst,
    ...(inst.touches || []).map(({ player, start, end }) => ({
      code: `${inst.code} ON BALL`,
      player,
      start,
      end,
      ...(inst.period === 2 && { period: 2 }),
    })),
  ]);

// Everyone involved in a moment, each player once
const momentPlayers = (inst) => {
  const players = new Map();
  for (const p of [inst.player, ...(inst.touches || []).map((t) => t.player)]) {
    const key = playerLabel(p);
    if (key && !players.has(key)) players.set(key, p);
  }
  return players;
};

export const hasSecondHalf = (instances) => instances.some((i) => i.period === 2);
export const periodLabel = (period) => (period === 2 ? "2nd half" : "1st half");

// Which moments an export or a summary covers
export const filterMoments = (instances, { half = 0, starredOnly = false } = {}) =>
  instances.filter((i) => (!half || (i.period || 1) === half) && (!starredOnly || i.starred));

// Extra labels of a moment, as exported to the XML after the event label. The half is left out
// by default: a match without a marked second half would otherwise read "1st half" throughout.
export const momentLabels = (inst, withHalf = false) => {
  const labels = [];
  for (const player of momentPlayers(inst).keys()) labels.push({ group: "Player", text: player });
  if (inst.starred) labels.push({ group: "Highlight", text: "Starred" });
  if (inst.outcome) labels.push({ group: "Outcome", text: inst.outcome === "good" ? "Good" : "Bad" });
  if (withHalf) labels.push({ group: "Half", text: periodLabel(inst.period) });
  // Editing software may keep only the last label of a group, so every spell gets its own numbered
  // group; the leading zero keeps ten or more spells in order where groups are sorted by name.
  const touches = inst.touches || [];
  const digits = String(touches.length).length;
  for (const [i, t] of touches.entries()) {
    const group = `On ball ${String(i + 1).padStart(digits, "0")}`;
    labels.push({ group, text: `${playerLabel(t.player)} ${formatTime(t.start * 1000)}-${formatTime(t.end * 1000)}` });
  }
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
    for (const [key, player] of momentPlayers(inst)) {
      if (!stats.has(key)) stats.set(key, { player, total: 0, ballSec: 0, codes: new Map() });
      const s = stats.get(key);
      s.total += 1;
      s.codes.set(inst.code, (s.codes.get(inst.code) || 0) + 1);
    }
    for (const t of inst.touches || []) {
      const s = stats.get(playerLabel(t.player));
      if (s) s.ballSec += t.end - t.start;
    }
  }
  return [...stats.values()]
    .map((s) => ({ ...s, ballSec: Math.round(s.ballSec), codes: [...s.codes] }))
    .sort((a, b) => b.total - a.total);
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
    for (const { player, codes, ballSec } of players) {
      const ball = ballSec ? ` (${ballSec}s on the ball)` : "";
      lines.push(`${playerLabel(player)}: ${codes.map(([code, n]) => `${code} ${n}`).join(", ")}${ball}`);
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
