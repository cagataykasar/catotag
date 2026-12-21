// Free-form button grid (like a Sportscode code window).
// Each tag may carry a cell rectangle {x, y, w, h}; tags without one are auto-placed.

export const LAYOUT_KEY = "catotag.layout";
export const MIN_COLS = 2;
export const MAX_COLS = 8;
export const MAX_ROW_SPAN = 4;
export const DEFAULT_LAYOUT = { cols: 3 };

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export const normalizeLayout = (l) => {
  const cols = Math.round(Number(l?.cols));
  return { cols: Number.isFinite(cols) ? clamp(cols, MIN_COLS, MAX_COLS) : DEFAULT_LAYOUT.cols };
};

const isCell = (n) => Number.isInteger(n) && n >= 0;
const hasPosition = (t) => isCell(t.x) && isCell(t.y) && isCell(t.w) && isCell(t.h) && t.w >= 1 && t.h >= 1;

export const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const sameRect = (a, b) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

// Inside the grid and not covering any already placed rectangle
export const fits = (rect, placed, cols) =>
  rect.x >= 0 && rect.y >= 0 && rect.w >= 1 && rect.h >= 1 && rect.x + rect.w <= cols && !placed.some((p) => overlaps(rect, p));

const firstFreeSlot = (w, h, placed, cols, minY = 0) => {
  for (let y = minY; ; y++) {
    for (let x = 0; x + w <= cols; x++) {
      const rect = { x, y, w, h };
      if (fits(rect, placed, cols)) return rect;
    }
  }
};

// Every tag at a valid, non-overlapping cell rectangle: stored positions win in list order,
// the rest are auto-placed (each new group starting on its own row).
export const resolveLayout = (tags, cols) => {
  const placed = [];
  const byName = new Map();

  for (const t of tags) {
    if (!hasPosition(t)) continue;
    const w = Math.min(t.w, cols);
    const rect = { x: Math.min(t.x, cols - w), y: t.y, w, h: Math.min(t.h, MAX_ROW_SPAN) };
    if (fits(rect, placed, cols)) {
      placed.push(rect);
      byName.set(t.name, rect);
    }
  }

  const rest = tags.filter((t) => !byName.has(t.name)).sort((a, b) => (a.group || 1) - (b.group || 1));
  let lastGroup = null;
  let groupStartY = 0;
  for (const t of rest) {
    const group = t.group || 1;
    if (group !== lastGroup) {
      groupStartY = lastGroup === null ? 0 : rowCount(placed);
      lastGroup = group;
    }
    const rect = firstFreeSlot(1, 1, placed, cols, groupStartY);
    placed.push(rect);
    byName.set(t.name, rect);
  }

  return tags.map((tag) => ({ tag, ...byName.get(tag.name) }));
};

export const rowCount = (rects) => rects.reduce((m, r) => Math.max(m, r.y + r.h), 0);

export const gridArea = (r) => ({ gridColumn: `${r.x + 1} / span ${r.w}`, gridRow: `${r.y + 1} / span ${r.h}` });

// Strip stored positions so every tag is auto-placed again
export const clearPositions = (tags) => tags.map(({ x, y, w, h, ...rest }) => rest);

// Clamp a proposed move or resize rectangle into grid bounds.
// Resizing past the right edge shifts x left just enough so Width+ works even at the rightmost column.
export const clampTarget = (origin, target, cols, mode = "move") => {
  if (mode === "resize") {
    const w = clamp(Math.round(target.w), 1, cols);
    const h = clamp(Math.round(target.h), 1, MAX_ROW_SPAN);
    const x = Math.max(0, Math.min(origin.x, cols - w));
    return { x, y: Math.max(0, origin.y), w, h };
  }
  const w = clamp(origin.w, 1, cols);
  const h = clamp(origin.h, 1, MAX_ROW_SPAN);
  const x = clamp(Math.round(target.x), 0, cols - w);
  const y = Math.max(0, Math.round(target.y));
  return { x, y, w, h };
};

// Rank candidate placements for a displaced tile that intersect the active tile's freed origin footprint.
const bestSwapCandidate = (tile, originA, occupied, cols) => {
  const minX = Math.max(0, originA.x - tile.w + 1);
  const maxX = Math.min(cols - tile.w, originA.x + originA.w - 1);
  const minY = Math.max(0, originA.y - tile.h + 1);
  const maxY = originA.y + originA.h - 1;

  let best = null;
  let bestKey = null;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const cand = { x, y, w: tile.w, h: tile.h };
      if (!overlaps(cand, originA)) continue;
      if (!fits(cand, occupied, cols)) continue;

      const exactOrigin = x === originA.x && y === originA.y ? 0 : 1;
      const contained =
        x >= originA.x && y >= originA.y && x + tile.w <= originA.x + originA.w && y + tile.h <= originA.y + originA.h
          ? 0
          : 1;
      const dist = Math.abs(x - originA.x) + Math.abs(y - originA.y);
      const key = [exactOrigin, contained, dist, y, x];

      if (!bestKey || compareKeys(key, bestKey) < 0) {
        best = cand;
        bestKey = key;
      }
    }
  }
  return best;
};

const compareKeys = (a, b) => {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
};

// Enumerate x positions on a row ordered by nearest horizontal distance to targetX, then smaller x
const rowXsByProximity = (targetX, w, cols) => {
  const xs = [];
  for (let x = 0; x + w <= cols; x++) xs.push(x);
  xs.sort((a, b) => Math.abs(a - targetX) - Math.abs(b - targetX) || a - b);
  return xs;
};

// Pure, deterministic layout solver for move (swap/push) and resize (expand/reflow).
// Always runs against an immutable origin snapshot so dragging out and back restores the exact board.
// Preserves input array order, tag references, and every non-active tile's dimensions.
export const solveLayout = (originItems, activeName, target, cols, mode = "move") => {
  const activeIdx = originItems.findIndex((item) => item.tag.name === activeName);
  if (activeIdx === -1) return originItems;

  const activeOrigin = originItems[activeIdx];
  const dest = clampTarget(activeOrigin, target, cols, mode);
  if (sameRect(dest, activeOrigin)) return originItems;

  // Normalize non-active dimensions defensively in case cols shrunk
  const indexed = originItems.map((item, index) => ({
    index,
    tag: item.tag,
    x: item.x,
    y: item.y,
    w: Math.min(item.w, cols),
    h: Math.min(item.h, MAX_ROW_SPAN),
  }));

  const pinnedByIndex = new Map();
  const fixed = [{ index: activeIdx, tag: activeOrigin.tag, ...dest }];
  pinnedByIndex.set(activeIdx, fixed[0]);

  const directCollisions = [];
  const untouched = [];

  for (const item of indexed) {
    if (item.index === activeIdx) continue;
    if (overlaps(item, dest)) directCollisions.push(item);
    else untouched.push(item);
  }

  directCollisions.sort((a, b) => a.y - b.y || a.x - b.x || a.index - b.index);

  // Step 1: Try placing direct collisions into space freed by the active tile's original footprint (swap)
  const queue = [];
  for (const b of directCollisions) {
    const occupied = [...fixed, ...untouched];
    const swapRect = bestSwapCandidate(b, activeOrigin, occupied, cols);
    if (swapRect) {
      const placed = { ...b, ...swapRect };
      fixed.push(placed);
      pinnedByIndex.set(b.index, placed);
    } else {
      queue.push(b);
    }
  }

  // Step 2: Local horizontal reflow and downward push for remaining displaced tiles
  while (queue.length > 0) {
    const b = queue.shift();
    const xs = rowXsByProximity(b.x, b.w, cols);
    const occupied = [...fixed, ...untouched];

    // Try original row first
    let found = null;
    for (const x of xs) {
      const cand = { x, y: b.y, w: b.w, h: b.h };
      if (fits(cand, occupied, cols)) {
        found = cand;
        break;
      }
    }
    if (found) {
      const placed = { ...b, ...found };
      fixed.push(placed);
      pinnedByIndex.set(b.index, placed);
      continue;
    }

    // Scan subsequent rows downward (guaranteed to terminate at maxY)
    const maxY = Math.max(b.y + 1, rowCount(occupied));
    for (let y = b.y + 1; y <= maxY; y++) {
      for (const x of xs) {
        const cand = { x, y, w: b.w, h: b.h };
        if (fits(cand, occupied, cols)) {
          found = cand;
          break;
        }
      }
      if (found) {
        const placed = { ...b, ...found };
        fixed.push(placed);
        pinnedByIndex.set(b.index, placed);
        break;
      }

      // Downward chain push when candidate directly below hits a single same-column/same-size untouched tile
      const chainCand = { x: Math.min(b.x, cols - b.w), y, w: b.w, h: b.h };
      if (fits(chainCand, fixed, cols)) {
        const hitIndices = [];
        for (let i = 0; i < untouched.length; i++) {
          if (overlaps(chainCand, untouched[i])) hitIndices.push(i);
        }
        if (hitIndices.length === 1) {
          const c = untouched[hitIndices[0]];
          if (c.w === b.w && c.h === b.h && c.x === chainCand.x && c.y > b.y) {
            untouched.splice(hitIndices[0], 1);
            const placed = { ...b, ...chainCand };
            fixed.push(placed);
            pinnedByIndex.set(b.index, placed);
            queue.push(c);
            found = chainCand;
            break;
          }
        }
      }
    }

    // Safety fallback (mathematically unreachable because maxY row is always empty)
    if (!found) {
      const fallback = firstFreeSlot(b.w, b.h, [...fixed, ...untouched], cols, b.y);
      const placed = { ...b, ...fallback };
      fixed.push(placed);
      pinnedByIndex.set(b.index, placed);
    }
  }

  for (const item of untouched) pinnedByIndex.set(item.index, item);

  return originItems.map((orig, i) => {
    const p = pinnedByIndex.get(i);
    return { tag: orig.tag, x: p.x, y: p.y, w: p.w, h: p.h };
  });
};

// Merge solved {x, y, w, h} rectangles back onto original tag objects without losing any tag fields
export const applyLayout = (tags, solvedItems) => {
  const byName = new Map(solvedItems.map(({ tag, x, y, w, h }) => [tag.name, { x, y, w, h }]));
  return tags.map((t) => {
    const rect = byName.get(t.name);
    return rect ? { ...t, ...rect } : t;
  });
};

// True when two resolved item arrays have identical positions and sizes for every tag
export const sameLayout = (a, b) =>
  a.length === b.length && a.every((item, i) => item.tag.name === b[i].tag.name && sameRect(item, b[i]));
