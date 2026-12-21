import React, { useRef, useState } from "react";
import { MAX_COLS, MAX_ROW_SPAN, MIN_COLS, clearPositions, fits, gridArea, resolveLayout, rowCount } from "../lib/layout";
import { DEFAULT_WINDOW, getTextColor, hasLongWord, markerEdge, tagWindowLabel } from "../lib/tags";

const ROW_HEIGHT = 74;
const GAP = 6;

const DOT_GRID_STYLE = {
  backgroundImage: "radial-gradient(rgb(var(--ink-600) / 0.45) 1px, transparent 1px)",
  backgroundSize: "8px 8px",
  backgroundPosition: "4px 4px",
};

const Stepper = ({ label, value, onDec, onInc, canDec, canInc }) => (
  <div className="inline-flex items-center gap-1.5">
    <span className="font-display font-semibold text-xs uppercase tracking-[0.1em] text-ink-400 mr-0.5">
      {label}
    </span>
    <button
      type="button"
      onClick={onDec}
      disabled={!canDec}
      aria-label={`Decrease ${label}`}
      className="w-11 h-11 grid place-items-center rounded border border-ink-600 bg-ink-900 text-fg text-lg font-medium hover:bg-ink-800 active:bg-ink-700 disabled:opacity-30 transition"
    >
      −
    </button>
    <span className="w-6 text-center text-sm font-semibold text-fg tabular-nums">{value}</span>
    <button
      type="button"
      onClick={onInc}
      disabled={!canInc}
      aria-label={`Increase ${label}`}
      className="w-11 h-11 grid place-items-center rounded border border-ink-600 bg-ink-900 text-fg text-lg font-medium hover:bg-ink-800 active:bg-ink-700 disabled:opacity-30 transition"
    >
      +
    </button>
  </div>
);

// Drag a button to move it, drag its corner to resize, or select it with tap/keyboard and use arrows/steppers.
const LayoutEditor = ({ tags, cols, onChangeTags, onChangeCols, defaults = DEFAULT_WINDOW }) => {
  const gridRef = useRef(null);
  const dragRef = useRef(null);
  const [drag, setDrag] = useState(null);
  const [selected, setSelected] = useState(null);
  const [announcement, setAnnouncement] = useState("");

  const items = resolveLayout(tags, cols);
  const selectedItem = items.find((i) => i.tag.name === selected);
  const others = (name) => items.filter((i) => i.tag.name !== name);

  const extent = drag ? Math.max(rowCount(items), drag.rect.y + drag.rect.h) : rowCount(items);
  const rows = Math.max(extent, 1) + 1; // one spare row to drag into

  // Persist the resolved rectangle of every tag, with `name` moved to `rect`
  const commit = (name, rect, note) => {
    const pos = Object.fromEntries(items.map(({ tag, x, y, w, h }) => [tag.name, { x, y, w, h }]));
    pos[name] = rect;
    onChangeTags(tags.map((t) => ({ ...t, ...pos[t.name] })));
    if (note) setAnnouncement(note);
  };

  const cellAt = (e) => {
    const box = gridRef.current.getBoundingClientRect();
    return {
      cx: Math.floor(((e.clientX - box.left) / (box.width + GAP)) * cols),
      cy: Math.floor((e.clientY - box.top) / (ROW_HEIGHT + GAP)),
    };
  };

  const startDrag = (e, item, mode) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const { cx, cy } = cellAt(e);
    const origin = { x: item.x, y: item.y, w: item.w, h: item.h };
    dragRef.current = {
      name: item.tag.name,
      mode,
      origin,
      grab: { dx: cx - item.x, dy: cy - item.y },
      rect: origin,
      moved: false,
      valid: true,
    };
    setDrag(dragRef.current);
  };

  const moveDrag = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const { cx, cy } = cellAt(e);
    const { origin } = d;
    const rect =
      d.mode === "move"
        ? {
            ...origin,
            x: Math.max(0, Math.min(cols - origin.w, cx - d.grab.dx)),
            y: Math.max(0, cy - d.grab.dy),
          }
        : {
            ...origin,
            w: Math.max(1, Math.min(cols - origin.x, cx - origin.x + 1)),
            h: Math.max(1, Math.min(MAX_ROW_SPAN, cy - origin.y + 1)),
          };
    if (rect.x === d.rect.x && rect.y === d.rect.y && rect.w === d.rect.w && rect.h === d.rect.h) return;
    const moved = rect.x !== origin.x || rect.y !== origin.y || rect.w !== origin.w || rect.h !== origin.h;
    dragRef.current = { ...d, rect, moved: d.moved || moved, valid: fits(rect, others(d.name), cols) };
    setDrag(dragRef.current);
  };

  const endDrag = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d) return;
    if (!d.moved) {
      setSelected((s) => (s === d.name ? null : d.name));
    } else if (d.valid) {
      commit(d.name, d.rect, `${d.name} moved to column ${d.rect.x + 1}, row ${d.rect.y + 1}`);
      setSelected(d.name);
    }
  };

  const cancelDrag = () => {
    dragRef.current = null;
    setDrag(null);
  };

  const moveByKeyboard = (item, dx, dy) => {
    const rect = {
      x: Math.max(0, Math.min(cols - item.w, item.x + dx)),
      y: Math.max(0, item.y + dy),
      w: item.w,
      h: item.h,
    };
    if (rect.x === item.x && rect.y === item.y) return;
    if (fits(rect, others(item.tag.name), cols)) {
      commit(item.tag.name, rect, `${item.tag.name} moved to column ${rect.x + 1}, row ${rect.y + 1}`);
    } else {
      setAnnouncement(`${item.tag.name} cannot move there: space occupied`);
    }
  };

  const handleTileKeyDown = (e, item) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelected((s) => {
        const next = s === item.tag.name ? null : item.tag.name;
        setAnnouncement(next ? `${item.tag.name} selected. Use arrow keys to move or Width/Height controls below.` : "Selection cleared");
        return next;
      });
      return;
    }
    if (e.key === "Escape" && selected === item.tag.name) {
      e.preventDefault();
      setSelected(null);
      setAnnouncement("Selection cleared");
      return;
    }
    if (selected !== item.tag.name) return;
    const moves = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (moves[e.key]) {
      e.preventDefault();
      moveByKeyboard(item, moves[e.key][0], moves[e.key][1]);
    }
  };

  const resizeSelected = (dw, dh) => {
    const rect = { x: selectedItem.x, y: selectedItem.y, w: selectedItem.w + dw, h: selectedItem.h + dh };
    if (rect.h <= MAX_ROW_SPAN && fits(rect, others(selected), cols)) {
      commit(selected, rect, `${selected} resized to ${rect.w} by ${rect.h}`);
    }
  };

  const canResize = (dw, dh) => {
    if (!selectedItem) return false;
    const rect = { x: selectedItem.x, y: selectedItem.y, w: selectedItem.w + dw, h: selectedItem.h + dh };
    return rect.h <= MAX_ROW_SPAN && fits(rect, others(selected), cols);
  };

  const handleAutoArrange = () => {
    if (window.confirm("Reset the layout? All buttons go back to 1×1, placed in group order.")) {
      onChangeTags(clearPositions(tags));
      setSelected(null);
      setAnnouncement("Layout reset to default order");
    }
  };

  const dragHandlers = { onPointerMove: moveDrag, onPointerUp: endDrag, onPointerCancel: cancelDrag };

  return (
    <div className="space-y-3">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Stepper
          label="Columns"
          value={cols}
          onDec={() => onChangeCols(cols - 1)}
          onInc={() => onChangeCols(cols + 1)}
          canDec={cols > MIN_COLS}
          canInc={cols < MAX_COLS}
        />
        <button
          type="button"
          onClick={handleAutoArrange}
          className="ml-auto h-11 px-3.5 rounded border border-ink-600 text-sm font-semibold text-ink-200 hover:bg-ink-800 transition"
        >
          Auto arrange
        </button>
      </div>
      {cols >= 5 && (
        <p className="text-xs text-paused">
          {cols} columns will make buttons narrow on phones. 2–4 columns are easiest to tap mid-match.
        </p>
      )}

      <div
        ref={gridRef}
        className="grid select-none"
        style={{
          gap: GAP,
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, ${ROW_HEIGHT}px)`,
        }}
      >
        {Array.from({ length: rows * cols }, (_, i) => (
          <div
            key={`cell-${i}`}
            className="rounded-md border border-dashed border-ink-700"
            style={{
              ...DOT_GRID_STYLE,
              gridColumn: (i % cols) + 1,
              gridRow: Math.floor(i / cols) + 1,
            }}
          />
        ))}

        {items.map((item) => {
          const { tag } = item;
          const isDragged = drag?.name === tag.name && drag.moved;
          const isSelected = selected === tag.name;
          const isLarge = item.w >= 2 && item.h >= 2;
          const isNarrow = cols >= 5 && item.w === 1;
          const textColor = getTextColor(tag.color);
          const windowLabel = tagWindowLabel(tag, defaults);

          return (
            <div
              key={tag.name}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              aria-label={`${tag.name}${tag.continuous ? " (continuous)" : ""}, column ${item.x + 1}, row ${item.y + 1}, size ${item.w} by ${item.h}. Press Space to select, arrow keys to move.`}
              onKeyDown={(e) => handleTileKeyDown(e, item)}
              onPointerDown={(e) => startDrag(e, item, "move")}
              {...dragHandlers}
              className={`relative rounded-md flex items-end justify-start p-2 cursor-grab active:cursor-grabbing motion-safe:transition-opacity ${
                isSelected ? "outline outline-2 outline-offset-2 outline-accent-text z-[2]" : ""
              } ${isDragged ? "opacity-40" : ""}`}
              style={{
                ...gridArea(item),
                backgroundColor: tag.color,
                color: textColor,
                boxShadow: markerEdge(tag.color),
                touchAction: "none",
              }}
            >
              {!isNarrow && (
                <span className="absolute top-1.5 right-2 inline-flex items-center gap-1 text-[11px] font-semibold leading-none tabular-nums pointer-events-none">
                  {tag.continuous && (
                    <span className="w-1.5 h-1.5 rounded-full border border-current shrink-0" aria-hidden="true" />
                  )}
                  {windowLabel}
                </span>
              )}
              <span
                className={`font-display font-bold uppercase tracking-[0.02em] text-left break-words line-clamp-2 pr-6 ${
                  isLarge
                    ? "text-[28px] leading-[0.95]"
                    : isNarrow
                    ? "text-[13px] leading-[1.02]"
                    : hasLongWord(tag.name)
                    ? "text-[15px] leading-[1.02]"
                    : "text-[18px] leading-[1.02]"
                }`}
              >
                {tag.name}
              </span>
              <button
                type="button"
                tabIndex={-1}
                onPointerDown={(e) => startDrag(e, item, "resize")}
                {...dragHandlers}
                aria-label={`Resize ${tag.name}`}
                className="absolute right-0 bottom-0 w-11 h-11 flex items-end justify-end p-2 cursor-se-resize bg-transparent border-0 text-current"
                style={{ touchAction: "none" }}
              >
                <svg viewBox="0 0 10 10" className="w-2.5 h-2.5" aria-hidden="true">
                  <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
                </svg>
              </button>
            </div>
          );
        })}

        {drag?.moved && (
          <div
            className={`rounded-md border-2 pointer-events-none ${
              drag.valid ? "border-accent-text bg-accent/15" : "border-live bg-live/15"
            }`}
            style={{ ...gridArea(drag.rect), zIndex: 10 }}
          />
        )}
      </div>

      {selectedItem ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
          <div className="flex items-center gap-2 mr-1">
            <span
              className="w-3.5 h-3.5 rounded-sm shrink-0"
              style={{
                backgroundColor: selectedItem.tag.color,
                boxShadow: markerEdge(selectedItem.tag.color),
              }}
            />
            <span className="font-display font-bold uppercase text-base tracking-[0.04em]">
              {selectedItem.tag.name}
            </span>
          </div>
          <Stepper
            label="Width"
            value={selectedItem.w}
            onDec={() => resizeSelected(-1, 0)}
            onInc={() => resizeSelected(1, 0)}
            canDec={selectedItem.w > 1}
            canInc={canResize(1, 0)}
          />
          <Stepper
            label="Height"
            value={selectedItem.h}
            onDec={() => resizeSelected(0, -1)}
            onInc={() => resizeSelected(0, 1)}
            canDec={selectedItem.h > 1}
            canInc={canResize(0, 1)}
          />
        </div>
      ) : (
        <p className="text-sm text-ink-400">
          Drag to move · drag the corner to resize · tap or press Space on a button to move with arrows or resize.
        </p>
      )}
    </div>
  );
};

export default LayoutEditor;
