import React, { useState } from "react";
import useStoredState from "../lib/useStoredState";
import {
  DEFAULTS_KEY,
  DEFAULT_WINDOW,
  GROUP_COUNT,
  MAX_SECONDS,
  PRESETS_KEY,
  TAGS_KEY,
  clampSeconds,
  getTextColor,
  normalizeDefaults,
  normalizeTags,
  optionalSeconds,
} from "../lib/tags";
import { DEFAULT_LAYOUT, LAYOUT_KEY, normalizeLayout } from "../lib/layout";
import { Card, MiniField, PageTitle, buttonClass, inputClass, miniInputClass } from "../components/ui";
import { XIcon } from "../components/Icons";
import LayoutEditor from "../components/LayoutEditor";

const SWATCHES = [
  "#ef4444", "#f97316", "#f59e0b", "#eab308", "#22c55e", "#10b981",
  "#06b6d4", "#3b82f6", "#6366f1", "#a855f7", "#ec4899", "#f4f4f5",
];

const normalizePresets = (list) => (Array.isArray(list) ? list.filter((p) => p && p.name) : []);

const swatchEdge = (hex) =>
  getTextColor(hex) !== "#ffffff"
    ? "inset 0 0 0 1px rgb(0 0 0 / 0.18)"
    : "inset 0 0 0 1px rgb(255 255 255 / 0.14)";

const GroupSelect = ({ value, onChange, label }) => (
  <select
    value={value}
    onChange={(e) => onChange(Number(e.target.value))}
    aria-label={label}
    className="h-7 rounded-sm bg-ink-800 text-fg text-sm px-1.5 tabular-nums focus:outline-none focus:ring-1 focus:ring-accent"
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

// Square 32px color picker clipped to a 4px radius so it matches the flat swatch buttons
const ColorPickerSwatch = ({ value, onChange, title, selected = false }) => (
  <span
    className={`relative inline-flex w-8 h-8 shrink-0 rounded overflow-hidden border border-ink-600 ${
      selected ? "outline outline-2 outline-offset-2 outline-fg" : ""
    }`}
  >
    <input
      type="color"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      title={title}
      aria-label={title}
      className="absolute -inset-2 w-12 h-12 cursor-pointer"
    />
  </span>
);

const Tags = () => {
  const [tags, setTags] = useStoredState(TAGS_KEY, [], normalizeTags);
  const [defaults, setDefaults] = useStoredState(DEFAULTS_KEY, DEFAULT_WINDOW, normalizeDefaults);
  const [presets, setPresets] = useStoredState(PRESETS_KEY, [], normalizePresets);
  const [layout, setLayout] = useStoredState(LAYOUT_KEY, DEFAULT_LAYOUT, normalizeLayout);

  const [newTag, setNewTag] = useState("");
  const [color, setColor] = useState(SWATCHES[0]);
  const [group, setGroup] = useState(1);
  const [pre, setPre] = useState(null);
  const [post, setPost] = useState(null);
  const [error, setError] = useState("");
  const [presetName, setPresetName] = useState("");

  const addTag = () => {
    const name = newTag.trim();
    if (!name) return;
    if (tags.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
      setError(`“${name}” already exists.`);
      return;
    }
    setTags([...tags, { name, color, group, pre, post }]);
    setNewTag("");
    setError("");
  };

  const updateTag = (name, patch) => setTags(tags.map((t) => (t.name === name ? { ...t, ...patch } : t)));

  const removeTag = (name) => setTags(tags.filter((t) => t.name !== name));

  const savePreset = () => {
    const name = presetName.trim();
    if (!name || tags.length === 0) return;
    // A preset stores the tags with their button positions plus the column count
    setPresets([
      ...presets.filter((p) => p.name.toLowerCase() !== name.toLowerCase()),
      { name, tags, cols: layout.cols },
    ]);
    setPresetName("");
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

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-6">
      <PageTitle>Tags</PageTitle>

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

      <Card title="Add tag">
        <input
          value={newTag}
          onChange={(e) => {
            setNewTag(e.target.value);
            setError("");
          }}
          onKeyDown={(e) => e.key === "Enter" && addTag()}
          placeholder="Tag name, e.g. Goal"
          className={inputClass}
        />
        <div className="flex flex-wrap items-center gap-2.5">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
              aria-pressed={color === c}
              className={`w-8 h-8 rounded transition ${
                color === c ? "outline outline-2 outline-offset-2 outline-fg" : ""
              }`}
              style={{ backgroundColor: c, boxShadow: swatchEdge(c) }}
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
            <GroupSelect value={group} onChange={setGroup} />
          </MiniField>
          <MiniField label="Before">
            <SecondsInput value={pre} placeholder={defaults.pre} onChange={setPre} label="Seconds before tap" />
          </MiniField>
          <MiniField label="After">
            <SecondsInput value={post} placeholder={defaults.post} onChange={setPost} label="Seconds after tap" />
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
        {error && <p className="text-sm text-live">{error}</p>}
      </Card>

      <Card
        title={`Your tags (${tags.length})`}
        description="Before/After are seconds around the tap. Leave empty to use the default clip window."
      >
        {tags.length === 0 ? (
          <p className="text-sm text-ink-400">No tags yet. Add your first tag above.</p>
        ) : (
          <div>
            <div className="hidden sm:grid sm:grid-cols-[32px_minmax(0,1fr)_64px_68px_68px_44px] items-center gap-3 pb-2 border-b border-ink-700 font-display font-semibold text-[11px] uppercase tracking-[0.14em] text-ink-400">
              <span aria-hidden="true" />
              <span>Tag</span>
              <span className="text-center">Group</span>
              <span className="text-center">Before</span>
              <span className="text-center">After</span>
              <span aria-hidden="true" />
            </div>
            <ul className="divide-y divide-ink-700 border-t border-ink-700 sm:border-t-0">
              {tags.map((t) => (
                <li
                  key={t.name}
                  className="py-2.5 flex flex-col gap-2 sm:grid sm:grid-cols-[32px_minmax(0,1fr)_64px_68px_68px_44px] sm:items-center sm:gap-3"
                >
                  <div className="flex items-center gap-3 sm:contents">
                    <ColorPickerSwatch
                      value={t.color}
                      onChange={(next) => updateTag(t.name, { color: next })}
                      title="Change color"
                    />
                    <span className="flex-1 min-w-0 truncate font-display font-bold text-lg uppercase tracking-[0.03em]">
                      {t.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeTag(t.name)}
                      aria-label={`Delete ${t.name}`}
                      className="sm:order-last w-11 h-11 -mr-1.5 sm:mr-0 grid place-items-center rounded text-ink-400 hover:text-live hover:bg-live/10 transition"
                    >
                      <XIcon className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 sm:contents">
                    <label className="flex items-center gap-1.5 h-9 pl-2.5 pr-1 rounded border border-ink-700 text-xs font-medium text-ink-400 sm:border-0 sm:p-0 sm:justify-center">
                      <span className="sm:sr-only">Group</span>
                      <GroupSelect
                        value={t.group || 1}
                        onChange={(g) => updateTag(t.name, { group: g })}
                        label={`${t.name} group`}
                      />
                    </label>
                    <label className="flex items-center gap-1.5 h-9 pl-2.5 pr-1 rounded border border-ink-700 text-xs font-medium text-ink-400 sm:border-0 sm:p-0 sm:justify-center">
                      <span className="sm:sr-only">Before</span>
                      <SecondsInput
                        value={t.pre}
                        placeholder={defaults.pre}
                        onChange={(v) => updateTag(t.name, { pre: v })}
                        label={`${t.name} seconds before tap`}
                      />
                    </label>
                    <label className="flex items-center gap-1.5 h-9 pl-2.5 pr-1 rounded border border-ink-700 text-xs font-medium text-ink-400 sm:border-0 sm:p-0 sm:justify-center">
                      <span className="sm:sr-only">After</span>
                      <SecondsInput
                        value={t.post}
                        placeholder={defaults.post}
                        onChange={(v) => updateTag(t.name, { post: v })}
                        label={`${t.name} seconds after tap`}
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
            onChange={(e) => setPresetName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && savePreset()}
            placeholder="Preset name, e.g. Tactical analysis"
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
        {presets.length === 0 ? (
          <p className="text-sm text-ink-400">No saved presets yet.</p>
        ) : (
          <ul className="divide-y divide-ink-700 border-t border-ink-700">
            {presets.map((p) => (
              <li key={p.name} className="py-3 space-y-2">
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="truncate font-display font-bold text-lg uppercase tracking-[0.03em]">
                      {p.name}
                    </div>
                    <div className="text-xs text-ink-400 tabular-nums">
                      {(p.tags || []).length} tags{p.cols ? ` · ${p.cols} columns` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => applyPreset(p)}
                    className="h-11 px-4 rounded border border-ink-600 text-sm font-semibold text-fg hover:bg-ink-800 transition"
                  >
                    Use
                  </button>
                  <button
                    type="button"
                    onClick={() => deletePreset(p)}
                    aria-label={`Delete preset ${p.name}`}
                    className="w-11 h-11 -mr-1.5 grid place-items-center rounded text-ink-400 hover:text-live hover:bg-live/10 transition"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {normalizeTags(p.tags).map((t) => (
                    <span
                      key={t.name}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-ink-900 border border-ink-700 text-xs font-medium text-ink-200"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                        style={{ backgroundColor: t.color, boxShadow: swatchEdge(t.color) }}
                        aria-hidden="true"
                      />
                      {t.name}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

export default Tags;
