export const TAGS_KEY = "catotag.tags";
export const PRESETS_KEY = "catotag.tagGroups";
export const DEFAULTS_KEY = "catotag.defaults";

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
          ? { name: t, color: "#10b981", group: 1, pre: null, post: null, continuous: false }
          : {
              ...t,
              color: t.color || "#10b981",
              group: t.group || 1,
              pre: optionalSeconds(t.pre),
              post: optionalSeconds(t.post),
              continuous: Boolean(t.continuous),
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
  if (tag.continuous) return pre > 0 ? `−${pre} · CONT` : "CONT";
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

// Curated starter layout for first-time match analysts
export const STARTER_FOOTBALL_TAGS = [
  { name: "Goal", color: "#22c55e", group: 1, pre: 8, post: 12, x: 0, y: 0, w: 2, h: 1 },
  { name: "Shot", color: "#3b82f6", group: 1, pre: 5, post: 10, x: 2, y: 0, w: 1, h: 1 },
  { name: "Transition", color: "#f59e0b", group: 2, pre: 6, post: 8, x: 0, y: 1, w: 1, h: 1 },
  { name: "High Press", color: "#ef4444", group: 2, pre: 5, post: 10, x: 1, y: 1, w: 1, h: 1 },
  { name: "Set Piece", color: "#a855f7", group: 1, pre: 8, post: 12, x: 2, y: 1, w: 1, h: 1 },
  { name: "Foul", color: "#f4f4f5", group: 2, pre: 5, post: 10, x: 0, y: 2, w: 1, h: 1 },
];

// Long single words (e.g. "TRANSITION") need a smaller size on 1×1 keys so they never break mid-word
export const hasLongWord = (name, max = 8) => (name || "").split(/\s+/).some((w) => w.length > max);
