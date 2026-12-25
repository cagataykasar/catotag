import { formatTime } from "./tags";
import { playerLabel } from "./squad";

// A tagged moment ("instance") may carry, on top of its code and clip range:
//   players: [{ id, number, name }] assigned by hand; older saves have a single `player` instead
//   starred: a key moment
//   outcome: "good" | "bad" | "both"
//   period:  2 when it was tagged in the second half
//   touches: [{ player, start, end }] who had the ball when, in match seconds (continuous tags)
// All of them are optional; matches saved by older versions have none of them.

// Old saves have only the clip range. New saves keep the actual tap even when pre-roll was clamped.
export const tapSecond = (inst) => inst.tapAt ?? inst.start;
export const matchMinute = (inst) => Math.floor(tapSecond(inst) / 60) + 1;

// While a continuous tag records, every player tap is kept as { player, at }, with player null
// when the ball left them for nobody. A spell lasts until the next tap or the stop. Stretches without any length are left out: a tap
// corrected while the clock stood still, or one overtaken by a clock correction.
export const closeTouches = (taps = [], stopAt) => {
  const round = (sec) => parseFloat(sec.toFixed(3));
  return taps
    .map(({ player, at }, i) => ({ player, start: round(at), end: round(Math.min(stopAt, taps[i + 1]?.at ?? stopAt)) }))
    .filter((t) => t.player && t.end > t.start);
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

// Labels hold plain text, so editing software can only jump to a clip. The moments themselves only
// name their players; this adds a clip per spell on the ball. Its code is the player, as written in
// the squad, so everything a player did on the ball in the match shares one timeline row.
export const withPlayerClips = (instances) => {
  const rows = new Map();
  for (const { touches = [], period } of instances) {
    for (const { player, start, end } of touches) {
      const code = playerLabel(player);
      if (!rows.has(code)) rows.set(code, []);
      rows.get(code).push({ code, keepCase: true, player, start, end, ...(period === 2 && { period }) });
    }
  }
  const clips = [...rows.values()].flatMap((row) => {
    const merged = [];
    for (const clip of row.sort((a, b) => a.start - b.start)) {
      const previous = merged[merged.length - 1];
      // Two tags recording at once hold the same spell
      if (previous && clip.start < previous.end) previous.end = Math.max(previous.end, clip.end);
      else merged.push(clip);
    }
    return merged;
  });
  return [...instances, ...clips];
};

// Assigned by hand, as opposed to tapped while the ball was moving
export const addedPlayers = (inst) => [inst.player, ...(inst.players || [])].filter(Boolean);

// Everyone involved in a moment, each player once
export const momentPlayers = (inst) => {
  const players = new Map();
  for (const p of [...addedPlayers(inst), ...(inst.touches || []).map((t) => t.player)]) {
    const key = playerLabel(p);
    if (key && !players.has(key)) players.set(key, p);
  }
  return players;
};

export const hasTouches = (instances) => instances.some((i) => i.touches?.length > 0);

// The code is what counts and exports go by; the event label repeats it
export const renameMoment = (inst, name) => {
  const code = name.toUpperCase();
  return { ...inst, code, tagName: name, label: { group: "Event", text: code } };
};

export const isGood = (inst) => inst?.outcome === "good" || inst?.outcome === "both";
export const isBad = (inst) => inst?.outcome === "bad" || inst?.outcome === "both";
export const outcomeOf = (good, bad) => (good && bad ? "both" : good ? "good" : bad ? "bad" : null);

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
  // As LiveTag Pro writes its own Heart, Smile and Frown marks
  if (inst.starred) labels.push({ group: "Label", text: "Heart" });
  if (isGood(inst)) labels.push({ group: "Label", text: "Smile" });
  if (isBad(inst)) labels.push({ group: "Label", text: "Frown" });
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
    if (isGood(inst)) s.good += 1;
    if (isBad(inst)) s.bad += 1;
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
      lines.push([`★ ${matchMinute(i)}' ${i.code}`, ...momentPlayers(i).keys()].join(", "));
    }
  }
  return lines.join("\n");
};
