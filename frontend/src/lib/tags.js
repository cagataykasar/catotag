export const TAGS_KEY = "catotag.tags";
export const PRESETS_KEY = "catotag.tagGroups";
export const DEFAULTS_KEY = "catotag.defaults";

// Sent with { from, to } when a tag is renamed, so the match in progress follows
export const TAG_RENAMED_EVENT = "catotag-tag-renamed";

export const DEFAULT_WINDOW = { pre: 5, post: 10 };
export const MAX_SECONDS = 300;
export const GROUP_COUNT = 10;

export const clampSeconds = (v) => Math.max(0, Math.min(MAX_SECONDS, Math.round(Number(v) || 0)));

// null = "use the default clip window"
export const optionalSeconds = (v) => (v === null || v === undefined || v === "" ? null : clampSeconds(v));

export const normalizeTags = (list) =>
  Array.isArray(list)
    ? list.filter(Boolean).map((t) =>
        typeof t === "string"
          ? { name: t, color: "#10b981", group: 1, pre: null, post: null, continuous: false, player: false }
          : {
              ...t,
              color: t.color || "#10b981",
              group: t.group || 1,
              pre: optionalSeconds(t.pre),
              post: optionalSeconds(t.post),
              continuous: Boolean(t.continuous),
              player: Boolean(t.player),
            }
      )
    : [];

export const normalizeDefaults = (d) => ({
  pre: d && Number.isFinite(d.pre) ? clampSeconds(d.pre) : DEFAULT_WINDOW.pre,
  post: d && Number.isFinite(d.post) ? clampSeconds(d.post) : DEFAULT_WINDOW.post,
});

export const clipWindow = (tag, defaults) => ({
  pre: tag.pre ?? defaults.pre,
  post: tag.post ?? defaults.post,
});

// Top-right badge on tag buttons and LayoutEditor tiles: distinguishes point tags from continuous tags
export const tagWindowLabel = (tag, defaults) => {
  const { pre, post } = clipWindow(tag, defaults);
  if (tag.continuous) return `CONT −${pre} +${post}`;
  return `−${pre} +${post}`;
};

export const formatTime = (ms) => {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const seconds = (totalSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
};

// WCAG 2.1 relative luminance check so every tag key, editor tile, and preview meets >= 4.5:1
export const getTextColor = (bg) => {
  try {
    const hex = (bg || "").trim();
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return "#ffffff";
    const [r, g, b] = [1, 3, 5].map((start) => {
      const c = parseInt(hex.slice(start, start + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return 1.05 / (luminance + 0.05) >= 4.5 ? "#ffffff" : "#07090d";
  } catch {
    return "#ffffff";
  }
};

// Contrasting hairline so white or very light event keys/markers stay visible on Daylight surfaces
export const markerEdge = (hex) =>
  getTextColor(hex) !== "#ffffff"
    ? "inset 0 0 0 1px rgb(var(--fg) / 0.28)"
    : "inset 0 0 0 1px rgb(255 255 255 / 0.16)";

// Starter pack for live analysis, four rows of three: our attack, our defence, turnovers, set pieces.
// "Shot" is an attempt that is not a goal. Only tags where the player matters ask for one.
export const STARTER_COLS = 3;
export const STARTER_FOOTBALL_TAGS = [
  { name: "Goal", color: "#22c55e", group: 1, pre: 20, post: 8, player: true },
  { name: "Shot", color: "#3b82f6", group: 1, pre: 12, post: 6, player: true },
  { name: "Box Entry", color: "#06b6d4", group: 1, pre: 8, post: 10 },
  { name: "Goal Against", color: "#ef4444", group: 2, pre: 20, post: 8 },
  { name: "Shot Against", color: "#f97316", group: 2, pre: 12, post: 6 },
  { name: "High Press", color: "#facc15", group: 2, pre: 6, post: 14 },
  { name: "Ball Won", color: "#a3e635", group: 3, pre: 6, post: 12, player: true },
  { name: "Ball Lost", color: "#ec4899", group: 3, pre: 8, post: 12, player: true },
  { name: "Counter", color: "#f4f4f5", group: 3, pre: 6, post: 16 },
  { name: "Corner", color: "#a855f7", group: 4, pre: 6, post: 14 },
  { name: "Free Kick", color: "#818cf8", group: 4, pre: 6, post: 14 },
  { name: "Def Set Piece", color: "#94a3b8", group: 4, pre: 6, post: 14 },
].map((t, i) => ({ player: false, continuous: false, ...t, x: i % STARTER_COLS, y: Math.floor(i / STARTER_COLS), w: 1, h: 1 }));

// Long single words (e.g. "TRANSITION") need a smaller size on 1×1 keys so they never break mid-word
export const hasLongWord = (name, max = 8) => (name || "").split(/\s+/).some((w) => w.length > max);
