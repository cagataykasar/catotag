import React, { useState } from "react";
import useStoredState from "../lib/useStoredState";
import {
  DEFAULTS_KEY,
  DEFAULT_WINDOW,
  GROUP_COUNT,
  MAX_SECONDS,
  PRESETS_KEY,
  TAG_RENAMED_EVENT,
  STARTER_COLS,
  STARTER_FOOTBALL_TAGS,
  TAGS_KEY,
  clampSeconds,
  markerEdge,
  normalizeDefaults,
  normalizeTags,
  optionalSeconds,
} from "../lib/tags";
import { DEFAULT_LAYOUT, LAYOUT_KEY, normalizeLayout } from "../lib/layout";
import { SQUAD_KEY, normalizeSquad } from "../lib/squad";
import { Card, MiniField, PageTitle, buttonClass, inputClass, miniInputClass } from "../components/ui";
import { XIcon } from "../components/Icons";
import EditableName from "../components/EditableName";
import LayoutEditor from "../components/LayoutEditor";

const SWATCHES = [
  "#ef4444", "#f97316", "#f59e0b", "#eab308", "#22c55e", "#10b981",
  "#06b6d4", "#3b82f6", "#6366f1", "#a855f7", "#ec4899", "#f4f4f5",
];

// Offered next to the saved presets, so people who already have tags can switch to it too
const STARTER_PRESET = { name: "Football starter pack", tags: STARTER_FOOTBALL_TAGS, cols: STARTER_COLS, builtIn: true };

const normalizePresets = (list) => (Array.isArray(list) ? list.filter((p) => p && p.name) : []);

const GroupSelect = ({ value, onChange, label }) => (
  <select
    value={value}
    onChange={(e) => onChange(Number(e.target.value))}
    aria-label={label}
    className="h-9 min-w-[44px] rounded-sm bg-ink-800 text-fg text-sm px-2 tabular-nums focus:outline-none focus:ring-1 focus:ring-accent-text"
  >
    {Array.from({ length: GROUP_COUNT }, (_, i) => i + 1).map((n) => (
      <option key={n} value={n}>{n}</option>
    ))}
  </select>
);

// Empty = use the default clip window
const SecondsInput = ({ value, placeholder, onChange, label }) => (
  <input
    type="number"
    inputMode="numeric"
    min={0}
    max={MAX_SECONDS}
    value={value ?? ""}
    placeholder={String(placeholder)}
    onChange={(e) => onChange(optionalSeconds(e.target.value))}
    aria-label={label}
    className={miniInputClass}
  />
);

// Square 44px color picker clipped to a 4px radius so it matches the flat swatch buttons
const ColorPickerSwatch = ({ value, onChange, title, selected = false }) => (
  <span
    className={`relative inline-flex w-11 h-11 shrink-0 rounded overflow-hidden border border-ink-600 ${
      selected ? "outline outline-2 outline-offset-2 outline-accent-text" : ""
    }`}
  >
    <input
      type="color"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      title={title}
      aria-label={title}
      className="absolute -inset-2 w-16 h-16 cursor-pointer"
    />
  </span>
);

const ASK_PLAYER_HINT = "Opens your squad after the tap so you can assign the player. On a continuous button, tap each player as they get the ball.";
const ROW_COLUMNS = "sm:grid-cols-[44px_minmax(0,1fr)_68px_64px_64px_68px_68px_44px]";

// Filled square when on, so the state does not rest on color alone
const CheckMark = ({ on }) => (
  <span
    className={`w-3 h-3 shrink-0 rounded-[2px] border ${on ? "bg-accent-text border-accent-text" : "border-ink-600"}`}
    aria-hidden="true"
  />
);

const Tags = ({ onGoToSquad }) => {
  const [tags, setTags] = useStoredState(TAGS_KEY, [], normalizeTags);
  const [defaults, setDefaults] = useStoredState(DEFAULTS_KEY, DEFAULT_WINDOW, normalizeDefaults);
  const [presets, setPresets] = useStoredState(PRESETS_KEY, [], normalizePresets);
  const [layout, setLayout] = useStoredState(LAYOUT_KEY, DEFAULT_LAYOUT, normalizeLayout);
  const [squad] = useStoredState(SQUAD_KEY, [], normalizeSquad);

  const [newTag, setNewTag] = useState("");
  const [color, setColor] = useState(SWATCHES[0]);
  const [continuous, setContinuous] = useState(false);
  const [askPlayer, setAskPlayer] = useState(false);
  const [group, setGroup] = useState(1);
  const [pre, setPre] = useState(null);
  const [post, setPost] = useState(null);
  const [error, setError] = useState("");
  const [presetName, setPresetName] = useState("");
  const [presetError, setPresetError] = useState("");
  const [deletedTag, setDeletedTag] = useState(null);

  const addTag = () => {
    const name = newTag.trim();
    if (!name) return;
    if (tags.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      setError(`“${name}” already exists.`);
      return;
    }
    if (!setTags([...tags, { name, color, group, pre, post, continuous, player: askPlayer }])) {
      setError("Could not save tag: device storage is full or unavailable.");
      return;
    }
    setNewTag("");
    setError("");
  };

  const loadStarter = () => {
    if (!setTags(STARTER_FOOTBALL_TAGS)) {
      setError("Could not save starter tags: device storage is full or unavailable.");
      return;
    }
    setLayout(normalizeLayout({ cols: STARTER_COLS }));
    setError("");
  };

  const updateTag = (name, patch) => {
    if (!setTags(tags.map((t) => (t.name === name ? { ...t, ...patch } : t)))) {
      setError("Could not save change: device storage is full or unavailable.");
    }
  };

  const renameTag = (from, to) => {
    if (tags.some((t) => t.name !== from && t.name.toLowerCase() === to.toLowerCase())) return `“${to}” already exists.`;
    if (!setTags(tags.map((t) => (t.name === from ? { ...t, name: to } : t)))) {
      return "Could not rename: device storage is full or unavailable.";
    }
    window.dispatchEvent(new CustomEvent(TAG_RENAMED_EVENT, { detail: { from, to } }));
  };

  const removeTag = (name) => {
    const index = tags.findIndex((t) => t.name === name);
    if (index === -1) return;
    const removed = tags[index];
    if (!setTags(tags.filter((t) => t.name !== name))) {
      setError("Could not delete tag: device storage is unavailable.");
      return;
    }
    setDeletedTag({ tag: removed, index });
  };

  const undoRemoveTag = () => {
    if (!deletedTag) return;
    const next = [...tags];
    next.splice(Math.min(deletedTag.index, next.length), 0, deletedTag.tag);
    if (setTags(next)) setDeletedTag(null);
  };

  const savePreset = () => {
    const name = presetName.trim();
    if (!name || tags.length === 0) return;
    const exists = presets.some((p) => p.name.toLowerCase() === name.toLowerCase());
    if (exists && !window.confirm(`Overwrite existing preset “${name}”?`)) return;
    // A preset stores the tags with their button positions plus the column count
    const saved = setPresets([
      ...presets.filter((p) => p.name.toLowerCase() !== name.toLowerCase()),
      { name, tags, cols: layout.cols },
    ]);
    if (!saved) {
      setPresetError("Could not save preset: device storage is full or unavailable.");
      return;
    }
    setPresetName("");
    setPresetError("");
  };

  const applyPreset = (preset) => {
    if (tags.length > 0 && !window.confirm(`Replace your current ${tags.length} tags and layout with “${preset.name}”?`)) return;
    setTags(normalizeTags(preset.tags));
    if (preset.cols) setLayout(normalizeLayout({ cols: preset.cols }));
  };

  const deletePreset = (preset) => {
    if (!window.confirm(`Delete preset “${preset.name}”?`)) return;
    setPresets(presets.filter((p) => p.name !== preset.name));
  };

  const squadEmpty = squad.length === 0;
  const someTagAsks = tags.some((t) => t.player);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <PageTitle>Tags</PageTitle>

      {/* Stationary Add Tag section at the top so creating the first tag never shifts the form down */}
      <Card
        title="Add tag"
        description="Point tags capture a fixed window around one tap. Continuous tags start on the 1st tap (minus Before) and stop on the 2nd tap (plus After)."
        aside={
          tags.length === 0 && (
            <button type="button" onClick={loadStarter} className={buttonClass.secondary}>
              Load starter set
            </button>
          )
        }
      >
        <input
          value={newTag}
          onChange={(e) => {
            setNewTag(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => e.key === "Enter" && addTag()}
          placeholder="Tag name, e.g. Goal or Possession"
          aria-label="Tag name"
          className={inputClass}
        />

        <div role="radiogroup" aria-label="Tag mode" className="grid grid-cols-2 gap-2">
          {[
            { value: false, title: "Point tag", hint: "Tap once (−pre +post)" },
            { value: true, title: "Continuous button", hint: "1st tap −pre · 2nd tap +post" },
          ].map((opt) => {
            const active = continuous === opt.value;
            return (
              <button
                key={opt.title}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setContinuous(opt.value)}
                className={`min-h-[44px] px-3 py-2 rounded border text-left transition ${
                  active
                    ? "border-accent-text bg-accent/15 text-fg"
                    : "border-ink-600 bg-ink-900 text-ink-400 hover:bg-ink-800 hover:text-fg"
                }`}
              >
                <div className="font-display font-bold text-base uppercase tracking-[0.04em] leading-tight">
                  {opt.title}
                </div>
                <div className="text-xs text-ink-400 leading-tight mt-0.5">{opt.hint}</div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={askPlayer}
          aria-label="Ask player"
          aria-describedby="ask-player-hint"
          onClick={() => setAskPlayer(!askPlayer)}
          className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded border text-left transition ${
            askPlayer ? "border-accent-text bg-accent/15" : "border-ink-600 bg-ink-900 hover:bg-ink-800"
          }`}
        >
          <CheckMark on={askPlayer} />
          <span className="min-w-0">
            <span className="block font-display font-bold text-base uppercase tracking-[0.04em] leading-tight">
              Ask player
            </span>
            {/* The note replaces the hint in place, so the form does not move */}
            <span
              id="ask-player-hint"
              className={`block text-xs leading-tight mt-0.5 ${askPlayer && squadEmpty ? "text-paused" : "text-ink-400"}`}
            >
              {askPlayer && squadEmpty ? "Your squad is empty. Add players in the Squad tab." : ASK_PLAYER_HINT}
            </span>
          </span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              className={`w-11 h-11 rounded transition ${
                color === c ? "outline outline-2 outline-offset-2 outline-accent-text" : ""
              }`}
              style={{ backgroundColor: c, boxShadow: markerEdge(c) }}
            />
          ))}
          <ColorPickerSwatch
            value={color}
            onChange={setColor}
            title="Custom color"
            selected={!SWATCHES.includes(color)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <MiniField label="Group">
            <GroupSelect value={group} onChange={setGroup} label="New tag group" />
          </MiniField>
          <MiniField label="Before">
            <SecondsInput value={pre} placeholder={defaults.pre} onChange={setPre} label="Seconds before tap" />
          </MiniField>
          <MiniField label="After">
            <SecondsInput
              value={post}
              placeholder={defaults.post}
              onChange={setPost}
              label={continuous ? "Seconds after stop tap" : "Seconds after tap"}
            />
          </MiniField>
          <button
            type="button"
            onClick={addTag}
            disabled={!newTag.trim()}
            className={`${buttonClass.primary} ml-auto h-11 px-6`}
          >
            Add
          </button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-live">
            {error}
          </p>
        )}
      </Card>

      {tags.length > 0 && (
        <Card title="Layout" description="Arrange the buttons as they appear on the Match screen. Saved with your presets.">
          <LayoutEditor
            tags={tags}
            cols={layout.cols}
            defaults={defaults}
            onChangeTags={setTags}
            onChangeCols={(cols) => setLayout(normalizeLayout({ cols }))}
          />
        </Card>
      )}

      <Card
        title={`Your tags (${tags.length})`}
        description="Tap a name to change it; moments of the current match follow. Group assigns each tag to a lane (G1–G10). Continuous tags start on the 1st tap (minus Before) and end on the 2nd tap (plus After)."
      >
        {deletedTag && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded border border-ink-600 bg-ink-900 px-3 py-1.5 text-sm"
          >
            <span className="truncate">
              Deleted <strong className="font-semibold uppercase">{deletedTag.tag.name}</strong>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={undoRemoveTag}
                className="h-11 px-3 rounded font-display font-bold text-base uppercase tracking-wider text-accent-text hover:bg-ink-800"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={() => setDeletedTag(null)}
                aria-label="Dismiss"
                className="w-11 h-11 grid place-items-center rounded text-ink-400 hover:bg-ink-800"
              >
                <XIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {squadEmpty && tags.length > 0 && (
          <div className="flex items-center gap-3">
            <p role="status" className={`flex-1 text-sm ${someTagAsks ? "text-paused" : "text-ink-400"}`}>
              {someTagAsks
                ? "Your squad is empty. Add players in the Squad tab."
                : "To use “Ask player”, add players in the Squad tab."}
            </p>
            <button type="button" onClick={onGoToSquad} className={`${buttonClass.secondary} shrink-0`}>
              Open Squad
            </button>
          </div>
        )}

        {tags.length === 0 ? (
          <p className="text-sm text-ink-400">No tags yet. Add your first tag above or load the starter set.</p>
        ) : (
          <div>
            <div className={`hidden sm:grid ${ROW_COLUMNS} items-center gap-2 pb-2 border-b border-ink-700 font-display font-semibold text-xs uppercase tracking-[0.14em] text-ink-400`}>
              <span aria-hidden="true" />
              <span>Tag</span>
              <span className="text-center">Mode</span>
              <span className="text-center">Player</span>
              <span className="text-center">Group</span>
              <span className="text-center">Before</span>
              <span className="text-center">After</span>
              <span aria-hidden="true" />
            </div>
            <ul className="divide-y divide-ink-700 border-t border-ink-700 sm:border-t-0">
              {tags.map((t) => (
                <li
                  key={t.name}
                  className={`py-2.5 flex flex-col gap-2 sm:grid ${ROW_COLUMNS} sm:items-center sm:gap-2`}
                >
                  <div className="flex items-center gap-3 sm:contents">
                    <ColorPickerSwatch
                      value={t.color}
                      onChange={(next) => updateTag(t.name, { color: next })}
                      title={`Change color for ${t.name}`}
                    />
                    <div className="flex-1 min-w-0 flex items-center gap-2">
                      <EditableName value={t.name} label={`Name of ${t.name}`} onSave={(to) => renameTag(t.name, to)} />
                      {t.continuous && (
                        <span className="shrink-0 px-1.5 py-0.5 rounded-sm border border-accent-text text-accent-text font-display font-semibold text-[11px] uppercase tracking-[0.08em] leading-none">
                          CONT
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTag(t.name)}
                      aria-label={`Delete ${t.name}`}
                      className="sm:order-last w-11 h-11 -mr-1.5 sm:mr-0 grid place-items-center rounded text-ink-400 hover:text-live hover:bg-live/10 transition"
                    >
                      <XIcon className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:contents">
                    <button
                      type="button"
                      aria-pressed={t.continuous}
                      aria-label={`${t.name} mode: ${t.continuous ? "Continuous" : "Point"}. Tap to switch.`}
                      onClick={() => updateTag(t.name, { continuous: !t.continuous })}
                      className={`min-h-[44px] px-2.5 rounded border text-xs font-display font-bold uppercase tracking-[0.08em] transition ${
                        t.continuous
                          ? "border-accent-text bg-accent/15 text-fg"
                          : "border-ink-600 bg-ink-900 text-ink-400 hover:bg-ink-800 hover:text-fg"
                      }`}
                    >
                      {t.continuous ? "Cont" : "Point"}
                    </button>
                    <button
                      type="button"
                      aria-pressed={Boolean(t.player)}
                      aria-label={`Ask player: ${t.name}`}
                      title={ASK_PLAYER_HINT}
                      onClick={() => updateTag(t.name, { player: !t.player })}
                      className={`min-h-[44px] px-2.5 sm:px-0 flex items-center justify-center gap-1.5 rounded border text-xs font-display font-bold uppercase tracking-[0.08em] transition ${
                        t.player
                          ? "border-accent-text bg-accent/15 text-fg"
                          : "border-ink-600 bg-ink-900 text-ink-400 hover:bg-ink-800 hover:text-fg"
                      }`}
                    >
                      <CheckMark on={t.player} />
                      <span className="sm:hidden">Ask player</span>
                      <span className="hidden sm:inline">Ask</span>
                    </button>
                    <label className="flex items-center gap-1.5 min-h-[44px] pl-2.5 pr-1.5 rounded border border-ink-600 text-xs font-medium text-ink-400 sm:border-0 sm:p-0 sm:justify-center">
                      <span className="sm:sr-only">Group</span>
                      <GroupSelect
                        value={t.group || 1}
                        onChange={(g) => updateTag(t.name, { group: g })}
                        label={`${t.name} group`}
                      />
                    </label>
                    <label className="flex items-center gap-1.5 min-h-[44px] pl-2.5 pr-1.5 rounded border border-ink-600 text-xs font-medium text-ink-400 sm:border-0 sm:p-0 sm:justify-center">
                      <span className="sm:sr-only">Before</span>
                      <SecondsInput
                        value={t.pre}
                        placeholder={defaults.pre}
                        onChange={(v) => updateTag(t.name, { pre: v })}
                        label={`${t.name} seconds before tap`}
                      />
                    </label>
                    <label className="flex items-center gap-1.5 min-h-[44px] pl-2.5 pr-1.5 rounded border border-ink-600 text-xs font-medium text-ink-400 sm:border-0 sm:p-0 sm:justify-center">
                      <span className="sm:sr-only">After</span>
                      <SecondsInput
                        value={t.post}
                        placeholder={defaults.post}
                        onChange={(v) => updateTag(t.name, { post: v })}
                        label={t.continuous ? `${t.name} seconds after stop tap` : `${t.name} seconds after tap`}
                      />
                    </label>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card title="Default clip window" description="How much video to keep around each tap, unless a tag sets its own.">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm text-ink-400">Seconds before tap</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_SECONDS}
              value={defaults.pre}
              onChange={(e) => setDefaults({ ...defaults, pre: clampSeconds(e.target.value) })}
              className={`${inputClass} mt-1 tabular-nums`}
            />
          </label>
          <label className="block">
            <span className="text-sm text-ink-400">Seconds after tap</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_SECONDS}
              value={defaults.post}
              onChange={(e) => setDefaults({ ...defaults, post: clampSeconds(e.target.value) })}
              className={`${inputClass} mt-1 tabular-nums`}
            />
          </label>
        </div>
      </Card>

      <Card title="Presets" description="Save the current tags and button layout, then switch between setups (e.g. per team or competition).">
        <div className="flex gap-2">
          <input
            value={presetName}
            onChange={(e) => {
              setPresetName(e.target.value);
              setPresetError("");
            }}
            onKeyDown={(e) => e.key === "Enter" && savePreset()}
            placeholder="Preset name, e.g. Tactical analysis"
            aria-label="Preset name"
            className={inputClass}
          />
          <button
            type="button"
            onClick={savePreset}
            disabled={!presetName.trim() || tags.length === 0}
            className={`${buttonClass.secondary} shrink-0 px-5`}
          >
            Save
          </button>
        </div>
        {presetError && (
          <p role="alert" className="text-sm text-live">
            {presetError}
          </p>
        )}
        <ul className="divide-y divide-ink-700 border-t border-ink-700">
          {[STARTER_PRESET, ...presets].map((p) => (
            <li key={p.builtIn ? "built-in" : `saved ${p.name}`} className="py-3 space-y-2">
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="truncate font-display font-bold text-lg uppercase tracking-[0.03em]">
                    {p.name}
                  </div>
                  <div className="text-xs text-ink-400 tabular-nums">
                    {(p.tags || []).length} tags{p.cols ? ` · ${p.cols} columns` : ""}
                    {p.builtIn && " · built in"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="h-11 px-4 rounded border border-ink-600 text-sm font-semibold text-fg hover:bg-ink-800 transition"
                >
                  Use
                </button>
                {!p.builtIn && (
                  <button
                    type="button"
                    onClick={() => deletePreset(p)}
                    aria-label={`Delete preset ${p.name}`}
                    className="w-11 h-11 -mr-1.5 grid place-items-center rounded text-ink-400 hover:text-live hover:bg-live/10 transition"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {normalizeTags(p.tags).map((t) => (
                  <span
                    key={t.name}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-ink-900 border border-ink-700 text-xs font-medium text-ink-200"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                      style={{ backgroundColor: t.color, boxShadow: markerEdge(t.color) }}
                      aria-hidden="true"
                    />
                    {t.name}
                    {t.continuous && <span className="text-[10px] text-accent-text font-semibold uppercase">CONT</span>}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
};

export default Tags;
