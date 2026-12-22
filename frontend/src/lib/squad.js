import { fold } from "./archive";

// The analyst's squad, entered before the match. Tags that ask for a player offer these players.
// Array of { id, number, name, onPitch }; number is null when unknown.

export const SQUAD_KEY = "catotag.squad";
export const MAX_PLAYERS = 60;
export const MAX_PLAYER_NAME = 40;
export const PITCH_SIZE = 11;

const newPlayerId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const cleanName = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, MAX_PLAYER_NAME) : "");

export const cleanNumber = (v) => {
  const n = String(v ?? "").trim() === "" ? NaN : Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 999 ? n : null;
};

export const normalizeSquad = (list) => {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list
    .map((p) => {
      if (!p || typeof p !== "object") return null;
      const number = cleanNumber(p.number);
      const name = cleanName(p.name);
      if (number === null && !name) return null;
      const id = typeof p.id === "string" && p.id && !seen.has(p.id) ? p.id : newPlayerId();
      seen.add(id);
      return { id, number, name, onPitch: Boolean(p.onPitch) };
    })
    .filter(Boolean)
    .slice(0, MAX_PLAYERS);
};

const NUMBER_FIRST = /^#?\s*(\d{1,3})(?:\s*[.):\-–,;]+\s*|\s+|$)(.*)$/;
const NUMBER_LAST = /^(.*\p{L}.*?)[\s,;(#\-–]+(\d{1,3})\)?$/u;

const parsePlayer = (raw) => {
  const line = raw.replace(/^[\s•*·\-–]+/, "").trim();
  if (!line || line.endsWith(":")) return null;
  const first = line.match(NUMBER_FIRST);
  if (first) return { number: cleanNumber(first[1]), name: cleanName(first[2]) };
  const last = line.match(NUMBER_LAST);
  if (last) return { number: cleanNumber(last[2]), name: cleanName(last[1]) };
  return /\p{L}/u.test(line) ? { number: null, name: cleanName(line) } : null;
};

// Accepts a pasted team sheet: "10 Arda Güler", "10. Arda", "#10 Arda", "Arda Güler 10", one per
// line, or several on one line separated by commas when each part has its own number.
export const parseSquadText = (text) =>
  (text || "")
    .split(/\r?\n/)
    .flatMap((line) => {
      const parts = line.split(/[,;]/);
      const eachIsPlayer = parts.length > 1 && parts.every((p) => /\d/.test(p) && /\p{L}/u.test(p));
      return eachIsPlayer ? parts : [line];
    })
    .map(parsePlayer)
    .filter(Boolean);

// Adds parsed players to the squad. A known number, or the name of a player still without one,
// updates that player. New players fill the pitch up to eleven, then go to the bench.
export const mergeSquad = (squad, parsed) => {
  const players = [...squad];
  const updatedIds = new Set();
  let added = 0;
  for (const p of parsed) {
    const byNumber = p.number === null ? -1 : players.findIndex((x) => x.number === p.number);
    const index =
      byNumber !== -1
        ? byNumber
        : players.findIndex(
            (x) => p.name && fold(x.name) === fold(p.name) && (x.number === null || p.number === null)
          );
    if (index !== -1) {
      const known = players[index];
      const next = { ...known, number: p.number ?? known.number, name: p.name || known.name };
      if (next.number !== known.number || next.name !== known.name) {
        players[index] = next;
        updatedIds.add(known.id);
      }
    } else if (players.length < MAX_PLAYERS) {
      const onPitch = players.filter((x) => x.onPitch).length < PITCH_SIZE;
      players.push({ id: newPlayerId(), number: p.number, name: p.name, onPitch });
      added += 1;
    }
  }
  return { players, added, updated: updatedIds.size };
};

export const sortPlayers = (list) =>
  [...list].sort((a, b) => (a.number ?? 1000) - (b.number ?? 1000) || (a.name || "").localeCompare(b.name || ""));

export const playerLabel = (p) => (p ? [p.number, p.name].filter((v) => v !== null && v !== undefined && v !== "").join(" ") : "");

// Two-line key: the shirt number (or initials) large, the last name small
export const playerKeyText = (p) => {
  const words = (p.name || "").split(" ").filter(Boolean);
  const initials = words.map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  return { big: p.number === null ? initials : String(p.number), small: words[words.length - 1] || "" };
};

export const shortPlayerLabel = (p) => playerLabel({ ...p, name: playerKeyText(p).small });
