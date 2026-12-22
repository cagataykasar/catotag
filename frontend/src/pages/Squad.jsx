import React, { useEffect, useMemo, useRef, useState } from "react";
import useStoredState from "../lib/useStoredState";
import {
  MAX_PLAYERS,
  MAX_PLAYER_NAME,
  PITCH_SIZE,
  SQUAD_KEY,
  cleanNumber,
  mergeSquad,
  normalizeSquad,
  parseSquadText,
  playerLabel,
  sortPlayers,
} from "../lib/squad";
import { Card, PageTitle, buttonClass, inputClass } from "../components/ui";
import { ShirtIcon, XIcon } from "../components/Icons";

const PASTE_EXAMPLE = "1 Uğurcan Çakır\n2 Zeki Çelik\n3 Merih Demiral";
const SAVE_ERROR = "Could not save: device storage is full or unavailable.";
const FULL_ERROR = `The squad is full (${MAX_PLAYERS} players).`;

const digits = (v) => v.replace(/\D/g, "").slice(0, 3);
const tidyName = (v) => v.replace(/\s+/g, " ").trim();
const playerCount = (n) => `${n} ${n === 1 ? "player" : "players"}`;

// Name and number are edited in place. The draft is committed when focus leaves the two fields
// (or on Enter), so moving from the number to the name never saves a half-typed player.
const PlayerRow = ({ player, sharedNumber, onCommit, onMove, onDelete }) => {
  const [draft, setDraft] = useState(null);
  const number = draft?.number ?? String(player.number ?? "");
  const name = draft?.name ?? player.name;
  const label = playerLabel(player);
  const edit = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const commit = () => {
    if (!draft) return;
    const next = {
      number: draft.number === undefined ? player.number : cleanNumber(draft.number),
      name: draft.name === undefined ? player.name : tidyName(draft.name),
    };
    // A player needs a number or a name; with neither, the edit is dropped
    if ((next.number === null && !next.name) || onCommit(player.id, next)) setDraft(null);
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing) commit();
    if (e.key === "Escape") setDraft(null);
  };

  return (
    <li className="py-1.5 flex items-center gap-1.5 sm:gap-3">
      <div
        className="flex-1 min-w-0 flex items-center gap-1.5 sm:gap-3"
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && commit()}
      >
        <div className="w-11 min-[390px]:w-12 shrink-0">
          <input
            value={number}
            onChange={(e) => edit({ number: digits(e.target.value) })}
            onKeyDown={onKeyDown}
            inputMode="numeric"
            aria-label={`Shirt number of ${label}${sharedNumber ? " (shared with another player)" : ""}`}
            placeholder="#"
            className={`${inputClass} !px-1 text-center font-display font-bold text-xl tabular-nums ${
              sharedNumber ? "!border-paused !text-paused" : ""
            }`}
          />
        </div>
        <input
          value={name}
          onChange={(e) => edit({ name: e.target.value })}
          onKeyDown={onKeyDown}
          maxLength={MAX_PLAYER_NAME}
          aria-label={`Name of ${label}`}
          placeholder="Name"
          className={`${inputClass} min-w-0 !px-2`}
        />
      </div>
      <button
        type="button"
        onClick={() => onMove(player.id)}
        aria-label={player.onPitch ? `To bench: ${label}` : `To pitch: ${label}`}
        className="w-14 min-[390px]:w-[72px] sm:w-24 h-11 shrink-0 rounded border border-ink-600 text-xs leading-tight font-display font-bold uppercase tracking-[0.06em] text-ink-200 hover:bg-ink-800 transition"
      >
        {player.onPitch ? "To bench" : "To pitch"}
      </button>
      <button
        type="button"
        onClick={() => onDelete(player.id)}
        aria-label={`Delete ${label}`}
        className="w-11 h-11 -mr-1.5 shrink-0 grid place-items-center rounded text-ink-400 hover:text-live hover:bg-live/10 transition"
      >
        <XIcon className="w-4 h-4" />
      </button>
    </li>
  );
};

const Squad = ({ visible = true, onGoToTags }) => {
  const [squad, setSquad] = useStoredState(SQUAD_KEY, [], normalizeSquad);

  const [pasteText, setPasteText] = useState("");
  const [report, setReport] = useState("");
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState(null); // { where: "paste" | "add" | "list", text }
  const [deleted, setDeleted] = useState(null);
  const [sortPass, setSortPass] = useState(0);
  const numberRef = useRef(null);

  const parsed = useMemo(() => parseSquadText(pasteText), [pasteText]);

  // Rows keep their place while numbers are being edited, so focus and tap targets do not jump.
  // They are sorted again when players come or go, after an import and when the tab is left.
  const idList = squad.map((p) => p.id).join();
  const order = useMemo(
    () => sortPlayers(squad).map((p) => p.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idList, sortPass]
  );
  useEffect(() => {
    if (!visible) setSortPass((n) => n + 1);
  }, [visible]);

  const byId = new Map(squad.map((p) => [p.id, p]));
  const players = order.map((id) => byId.get(id)).filter(Boolean);
  const onPitch = players.filter((p) => p.onPitch);
  const bench = players.filter((p) => !p.onPitch);

  const numbers = squad.map((p) => p.number).filter((n) => n !== null);
  const shared = [...new Set(numbers.filter((n, i) => numbers.indexOf(n) !== i))].sort((a, b) => a - b);
  const warnings = [
    onPitch.length > PITCH_SIZE && `${onPitch.length} on the pitch, more than ${PITCH_SIZE}.`,
    shared.length > 0 && `Shared number: ${shared.join(", ")}.`,
  ].filter(Boolean);

  const save = (update, where) => {
    if (!setSquad((prev) => normalizeSquad(update(prev)))) {
      setError({ where, text: SAVE_ERROR });
      return false;
    }
    setError(null);
    return true;
  };

  const importPasted = () => {
    if (!parsed.length) return;
    let result;
    const ok = save((prev) => {
      result = mergeSquad(prev, parsed);
      return result.players;
    }, "paste");
    if (!ok) return;
    const { added, updated } = result;
    const skipped = result.players.length >= MAX_PLAYERS && parsed.length > added + updated;
    const counts = added || updated ? `${added} added, ${updated} updated.` : "Nothing to change.";
    setReport(skipped ? `${counts} ${FULL_ERROR}` : counts);
    if (!skipped) setPasteText("");
    setSortPass((n) => n + 1);
  };

  const addOne = (e) => {
    e.preventDefault();
    const player = { number: cleanNumber(number), name: tidyName(name) };
    if (player.number === null && !player.name) return;
    if (squad.length >= MAX_PLAYERS) {
      setError({ where: "add", text: FULL_ERROR });
      return;
    }
    const ok = save(
      (prev) => [...prev, { ...player, onPitch: prev.filter((p) => p.onPitch).length < PITCH_SIZE }],
      "add"
    );
    if (!ok) return;
    setNumber("");
    setName("");
    numberRef.current?.focus();
  };

  const commitPlayer = (id, patch) => save((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)), "list");

  const movePlayer = (id) => save((prev) => prev.map((p) => (p.id === id ? { ...p, onPitch: !p.onPitch } : p)), "list");

  const removePlayer = (id) => {
    const player = squad.find((p) => p.id === id);
    if (player && save((prev) => prev.filter((p) => p.id !== id), "list")) setDeleted(player);
  };

  const undoRemove = () => {
    if (!deleted) return;
    if (squad.length >= MAX_PLAYERS) {
      setError({ where: "list", text: FULL_ERROR });
      return;
    }
    if (save((prev) => [...prev, deleted], "list")) setDeleted(null);
  };

  const clearSquad = () => {
    if (!window.confirm(`Remove all ${playerCount(squad.length)} from your squad?`)) return;
    if (save(() => [], "list")) {
      setDeleted(null);
      setReport("");
    }
  };

  const errorLine = (where) =>
    error?.where === where && (
      <p role="alert" className="text-sm text-live">
        {error.text}
      </p>
    );

  const list = (items) => (
    <ul className="divide-y divide-ink-700 border-y border-ink-700">
      {items.map((p) => (
        <PlayerRow
          key={p.id}
          player={p}
          sharedNumber={p.number !== null && shared.includes(p.number)}
          onCommit={commitPlayer}
          onMove={movePlayer}
          onDelete={removePlayer}
        />
      ))}
    </ul>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <div className="space-y-3">
        <div className="flex items-baseline justify-between gap-3">
          <PageTitle>Squad</PageTitle>
          {squad.length > 0 && <span className="text-sm text-ink-400 tabular-nums">{playerCount(squad.length)}</span>}
        </div>
        <div className="flex items-center gap-3">
          <p className="flex-1 text-sm text-ink-400">
            Only tags with “Ask player” turned on ask for a player during the match.
          </p>
          <button type="button" onClick={onGoToTags} className={`${buttonClass.secondary} shrink-0`}>
            Open Tags
          </button>
        </div>
      </div>

      <Card title="Paste your squad" description="One player per line: number and name.">
        <textarea
          value={pasteText}
          onChange={(e) => {
            setPasteText(e.target.value);
            setReport("");
            setError(null);
          }}
          placeholder={PASTE_EXAMPLE}
          aria-label="Paste your squad"
          rows={5}
          className={`${inputClass} !h-36 py-2 leading-6 resize-none`}
        />
        <div className="flex items-center justify-between gap-3">
          <p role="status" className="flex-1 min-w-0 text-sm text-ink-200 tabular-nums">
            {report || (pasteText.trim() ? `${playerCount(parsed.length)} found` : "")}
          </p>
          <button
            type="button"
            onClick={importPasted}
            disabled={!parsed.length}
            className={`${buttonClass.primary} shrink-0 !h-11`}
          >
            Add players
          </button>
        </div>
        {errorLine("paste")}
      </Card>

      <Card title="Add one player">
        <form onSubmit={addOne} className="flex gap-2">
          <div className="w-14 shrink-0">
            <input
              ref={numberRef}
              value={number}
              onChange={(e) => setNumber(digits(e.target.value))}
              inputMode="numeric"
              placeholder="#"
              aria-label="Shirt number"
              className={`${inputClass} !px-1 text-center tabular-nums`}
            />
          </div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={MAX_PLAYER_NAME}
            placeholder="Name"
            aria-label="Player name"
            className={`${inputClass} min-w-0`}
          />
          <button type="submit" disabled={!number && !name.trim()} className={`${buttonClass.secondary} shrink-0`}>
            Add
          </button>
        </form>
        {errorLine("add")}
      </Card>

      {squad.length === 0 ? (
        <div className="rounded border border-dashed border-ink-600 px-6 py-12 text-center">
          <ShirtIcon className="w-8 h-8 mx-auto text-ink-400" />
          <p className="font-display font-bold text-2xl uppercase tracking-[0.04em] mt-3">No players yet</p>
          <p className="text-ink-400 mt-1">Paste your team sheet or add players one by one.</p>
        </div>
      ) : (
        <>
          <Card
            title={`On the pitch (${onPitch.length})`}
            description={
              warnings.length ? (
                <span role="status" className="text-paused">
                  {warnings.join(" ")}
                </span>
              ) : (
                "Offered first after a tag."
              )
            }
          >
            {onPitch.length ? list(onPitch) : <p className="text-sm text-ink-400">Nobody on the pitch.</p>}
          </Card>

          <Card title={`Bench (${bench.length})`}>
            {bench.length ? list(bench) : <p className="text-sm text-ink-400">The bench is empty.</p>}
          </Card>

          <button
            type="button"
            onClick={clearSquad}
            className="h-11 px-4 rounded text-sm font-semibold text-ink-400 hover:text-live hover:bg-live/10 transition"
          >
            Clear squad
          </button>
        </>
      )}

      {/* Floating so that rows never shift under the finger; the spacer keeps the page end reachable */}
      {(deleted || error?.where === "list") && (
        <>
          <div className="h-16" aria-hidden="true" />
          <div className="fixed inset-x-4 toast-offset z-40 mx-auto max-w-md space-y-2">
            {errorLine("list") && (
              <div className="rounded border border-live bg-ink-900 px-3 py-2">{errorLine("list")}</div>
            )}
            {deleted && (
              <div
                role="status"
                className="flex items-center justify-between gap-3 rounded border border-ink-600 bg-ink-900 px-3 py-1.5 text-sm shadow-lg"
              >
                <span className="truncate">
                  Deleted <strong className="font-semibold uppercase">{playerLabel(deleted)}</strong>
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={undoRemove}
                    className="h-11 px-3 rounded font-display font-bold text-base uppercase tracking-wider text-accent-text hover:bg-ink-800"
                  >
                    Undo
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleted(null)}
                    aria-label="Dismiss"
                    className="w-11 h-11 grid place-items-center rounded text-ink-400 hover:bg-ink-800"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default Squad;
