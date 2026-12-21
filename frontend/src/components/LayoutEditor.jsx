import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  MAX_COLS,
  MAX_ROW_SPAN,
  MIN_COLS,
  applyLayout,
  clampTarget,
  clearPositions,
  resolveLayout,
  rowCount,
  sameLayout,
  solveLayout,
} from "../lib/layout";
import { DEFAULT_WINDOW, getTextColor, hasLongWord, markerEdge, tagWindowLabel } from "../lib/tags";

const ROW_HEIGHT = 82;
const GAP = 6;
const MIN_CELL_WIDTH = 60;
const DRAG_THRESHOLD_PX = 6;
const HYSTERESIS_PX = 3;
const AUTO_SCROLL_EDGE_PX = 48;
const MAX_HISTORY = 20;

const DOT_GRID_STYLE = {
  backgroundImage: "radial-gradient(rgb(var(--ink-600) / 0.45) 1px, transparent 1px)",
  backgroundSize: "8px 8px",
  backgroundPosition: "4px 4px",
};

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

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

const snapshotPositions = (tags) =>
  tags.map((t) => ({
    name: t.name,
    hasPos: Number.isInteger(t.x) && Number.isInteger(t.y) && Number.isInteger(t.w) && Number.isInteger(t.h),
    x: t.x,
    y: t.y,
    w: t.w,
    h: t.h,
  }));

const restoreSnapshot = (tags, snap) => {
  const byName = new Map(snap.map((s) => [s.name, s]));
  return tags.map((t) => {
    const entry = byName.get(t.name);
    if (!entry) return t;
    if (!entry.hasPos) {
      const { x, y, w, h, ...rest } = t;
      return rest;
    }
    return { ...t, x: entry.x, y: entry.y, w: entry.w, h: entry.h };
  });
};

// Free-form tactical button layout editor with smooth 60fps pointer tracking, smart swap/push reflow,
// undo history, and full touch + keyboard ergonomics.
const LayoutEditor = ({ tags, cols, onChangeTags, onChangeCols, defaults = DEFAULT_WINDOW }) => {
  const containerRef = useRef(null);
  const boardRef = useRef(null);
  const tileRefs = useRef(new Map());
  const dragRef = useRef(null);
  const suppressClickUntilRef = useRef(0);

  const [containerWidth, setContainerWidth] = useState(0);
  const [animateGeometry, setAnimateGeometry] = useState(false);
  const [selected, setSelected] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const [saveError, setSaveError] = useState("");
  const [history, setHistory] = useState([]);
  // Active drag preview state: { name, mode, targetRect, previewItems }
  const [dragState, setDragState] = useState(null);

  const resolvedItems = useMemo(() => resolveLayout(tags, cols), [tags, cols]);
  const membershipKey = useMemo(() => tags.map((t) => t.name).join("\0"), [tags]);

  // Separate temporary CSS custom properties for active drag overrides so React always owns base geometry
  const clearDragOverrides = (name) => {
    const el = tileRefs.current.get(name);
    if (!el) return;
    el.style.removeProperty("--drag-x");
    el.style.removeProperty("--drag-y");
    el.style.removeProperty("--drag-w");
    el.style.removeProperty("--drag-h");
  };

  const stopLoops = (d) => {
    if (!d) return;
    if (d.rafId) cancelAnimationFrame(d.rafId);
    if (d.scrollRafId) cancelAnimationFrame(d.scrollRafId);
    d.rafId = null;
    d.scrollRafId = null;
  };

  const cancelDragInternal = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    stopLoops(d);
    if (d.active) {
      suppressClickUntilRef.current = performance.now() + 250;
    }
    clearDragOverrides(d.name);
    dragRef.current = null;
    setDragState(null);
  }, []);

  // Clear incompatible undo snapshots if tag set or column count changes
  const prevMetaRef = useRef({ membershipKey, cols });
  useEffect(() => {
    if (prevMetaRef.current.membershipKey !== membershipKey || prevMetaRef.current.cols !== cols) {
      prevMetaRef.current = { membershipKey, cols };
      setHistory([]);
      if (dragRef.current) cancelDragInternal();
    }
  }, [membershipKey, cols, cancelDragInternal]);

  // Measure board width with ResizeObserver; disable geometry transitions during width changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let timer = null;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) {
        setAnimateGeometry(false);
        setContainerWidth(w);
        clearTimeout(timer);
        timer = setTimeout(() => setAnimateGeometry(true), 60);
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, []);

  const minBoardWidth = cols * MIN_CELL_WIDTH + (cols - 1) * GAP;
  const boardWidth = Math.max(containerWidth || minBoardWidth, minBoardWidth);
  const pitchX = (boardWidth + GAP) / cols;
  const pitchY = ROW_HEIGHT + GAP;

  const rectToPixels = useCallback(
    (r) => ({
      left: r.x * pitchX,
      top: r.y * pitchY,
      width: Math.max(0, r.w * pitchX - GAP),
      height: Math.max(0, r.h * pitchY - GAP),
    }),
    [pitchX, pitchY]
  );

  const displayItems = dragState ? dragState.previewItems : resolvedItems;
  const selectedItem = resolvedItems.find((i) => i.tag.name === selected) || null;

  const baseRows = rowCount(resolvedItems);
  const previewRows = dragState ? rowCount(dragState.previewItems) : baseRows;
  const rows = Math.max(baseRows, previewRows, 1) + 1; // keep one spare row beneath
  const boardHeight = rows * pitchY - GAP;

  const commitTagsWithHistory = useCallback(
    (nextTags, note) => {
      const prevSnap = snapshotPositions(tags);
      const ok = onChangeTags(nextTags);
      if (ok === false) {
        setSaveError("Could not save layout: device storage is full or unavailable.");
        return false;
      }
      setSaveError("");
      setHistory((h) => [...h.slice(-(MAX_HISTORY - 1)), prevSnap]);
      if (note) setAnnouncement(note);
      return true;
    },
    [onChangeTags, tags]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prevSnap = history[history.length - 1];
    const ok = onChangeTags(restoreSnapshot(tags, prevSnap));
    if (ok === false) {
      setSaveError("Could not undo layout: device storage is unavailable.");
      return;
    }
    setSaveError("");
    setHistory((h) => h.slice(0, -1));
    setAnnouncement("Layout change undone");
  }, [history, onChangeTags, tags]);

  // Cancel cleanly on Escape or window blur while dragging
  useEffect(() => {
    const onBlur = () => cancelDragInternal();
    const onKeyDown = (e) => {
      if (e.key === "Escape" && dragRef.current) {
        e.preventDefault();
        cancelDragInternal();
        setAnnouncement("Move cancelled");
      }
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [cancelDragInternal]);

  const computeTargetWithHysteresis = useCallback(
    (d, visualLeft, visualTop, visualW, visualH) => {
      const prev = d.lastTarget;
      if (d.mode === "move") {
        let nextX = prev.x;
        const rawX = visualLeft / pitchX;
        if (Math.abs(visualLeft - prev.x * pitchX) > pitchX * 0.5 + HYSTERESIS_PX) {
          nextX = Math.round(rawX);
        }
        let nextY = prev.y;
        const rawY = visualTop / pitchY;
        if (Math.abs(visualTop - prev.y * pitchY) > pitchY * 0.5 + HYSTERESIS_PX) {
          nextY = Math.round(rawY);
        }
        return clampTarget(d.originRect, { ...d.originRect, x: nextX, y: nextY }, cols, "move");
      }
      // Resize with hysteresis
      let nextW = prev.w;
      const curWpx = prev.w * pitchX - GAP;
      if (Math.abs(visualW - curWpx) > pitchX * 0.5 + HYSTERESIS_PX) {
        nextW = Math.round((visualW + GAP) / pitchX);
      }
      let nextH = prev.h;
      const curHpx = prev.h * pitchY - GAP;
      if (Math.abs(visualH - curHpx) > pitchY * 0.5 + HYSTERESIS_PX) {
        nextH = Math.round((visualH + GAP) / pitchY);
      }
      return clampTarget(d.originRect, { ...d.originRect, w: nextW, h: nextH }, cols, "resize");
    },
    [cols, pitchX, pitchY]
  );

  const applyDragFrame = useCallback(() => {
    const d = dragRef.current;
    if (!d) return;
    d.rafId = null;

    const boardBox = boardRef.current?.getBoundingClientRect();
    const scrollDeltaY = boardBox ? d.startBoardTop - boardBox.top : 0;
    const dx = d.latestClientX - d.startClientX;
    const dy = d.latestClientY - d.startClientY + scrollDeltaY;

    if (!d.active) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      d.active = true;
      setSelected(d.name);
      setDragState({
        name: d.name,
        mode: d.mode,
        targetRect: d.originRect,
        previewItems: d.originItems,
      });
    }

    const tileEl = tileRefs.current.get(d.name);
    let visualLeft = d.startPixels.left;
    let visualTop = d.startPixels.top;
    let visualW = d.startPixels.width;
    let visualH = d.startPixels.height;

    if (d.mode === "move") {
      visualLeft = clamp(d.startPixels.left + dx, 0, Math.max(0, boardWidth - d.startPixels.width));
      visualTop = Math.max(0, d.startPixels.top + dy);
      if (tileEl) {
        tileEl.style.setProperty("--drag-x", `${visualLeft}px`);
        tileEl.style.setProperty("--drag-y", `${visualTop}px`);
      }
    } else {
      visualW = clamp(d.startPixels.width + dx, pitchX - GAP, boardWidth);
      visualH = clamp(d.startPixels.height + dy, ROW_HEIGHT, MAX_ROW_SPAN * pitchY - GAP);
      visualLeft = Math.min(d.startPixels.left, Math.max(0, boardWidth - visualW));
      if (tileEl) {
        tileEl.style.setProperty("--drag-x", `${visualLeft}px`);
        tileEl.style.setProperty("--drag-y", `${visualTop}px`);
        tileEl.style.setProperty("--drag-w", `${visualW}px`);
        tileEl.style.setProperty("--drag-h", `${visualH}px`);
      }
    }

    const nextTarget = computeTargetWithHysteresis(d, visualLeft, visualTop, visualW, visualH);
    const prev = d.lastTarget;
    if (
      nextTarget.x !== prev.x ||
      nextTarget.y !== prev.y ||
      nextTarget.w !== prev.w ||
      nextTarget.h !== prev.h
    ) {
      d.lastTarget = nextTarget;
      const previewItems = solveLayout(d.originItems, d.name, nextTarget, cols, d.mode);
      d.previewItems = previewItems;
      setDragState({
        name: d.name,
        mode: d.mode,
        targetRect: nextTarget,
        previewItems,
      });
    }
  }, [boardWidth, cols, computeTargetWithHysteresis, pitchX, pitchY]);

  const scheduleAutoScroll = useCallback(() => {
    const d = dragRef.current;
    if (!d || !d.active) return;
    const vh = window.innerHeight;
    let step = 0;
    if (d.latestClientY < AUTO_SCROLL_EDGE_PX) {
      step = -Math.ceil(((AUTO_SCROLL_EDGE_PX - d.latestClientY) / AUTO_SCROLL_EDGE_PX) * 10);
    } else if (d.latestClientY > vh - AUTO_SCROLL_EDGE_PX) {
      step = Math.ceil(((d.latestClientY - (vh - AUTO_SCROLL_EDGE_PX)) / AUTO_SCROLL_EDGE_PX) * 10);
    }
    if (step !== 0) {
      window.scrollBy(0, step);
      applyDragFrame();
      d.scrollRafId = requestAnimationFrame(scheduleAutoScroll);
    } else {
      d.scrollRafId = null;
    }
  }, [applyDragFrame]);

  const startPointerGesture = (e, item, mode, source) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (e.pointerType === "touch" && source === "body") return;
    if (dragRef.current) return; // ignore secondary pointers

    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}

    const originRect = { x: item.x, y: item.y, w: item.w, h: item.h };
    const boardBox = boardRef.current?.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      mode,
      source,
      name: item.tag.name,
      originItems: resolvedItems,
      originRect,
      startClientX: e.clientX,
      startClientY: e.clientY,
      latestClientX: e.clientX,
      latestClientY: e.clientY,
      startBoardTop: boardBox ? boardBox.top : 0,
      startPixels: rectToPixels(originRect),
      active: false,
      lastTarget: originRect,
      previewItems: resolvedItems,
      rafId: null,
      scrollRafId: null,
    };
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.latestClientX = e.clientX;
    d.latestClientY = e.clientY;
    if (!d.rafId) {
      d.rafId = requestAnimationFrame(applyDragFrame);
    }
    if (d.active && !d.scrollRafId) {
      const vh = window.innerHeight;
      if (e.clientY < AUTO_SCROLL_EDGE_PX || e.clientY > vh - AUTO_SCROLL_EDGE_PX) {
        d.scrollRafId = requestAnimationFrame(scheduleAutoScroll);
      }
    }
  };

  const handlePointerUp = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.latestClientX = e.clientX;
    d.latestClientY = e.clientY;
    stopLoops(d);

    // Flush latest pointer coordinates unconditionally so fast <1-frame gestures still activate & commit
    applyDragFrame();

    const wasActive = d.active;
    const { name, mode, source, originItems, previewItems, lastTarget } = d;
    clearDragOverrides(name);
    dragRef.current = null;
    setDragState(null);

    if (wasActive) {
      // Suppress the synthetic click event that follows pointerup so the dragged tile stays selected
      suppressClickUntilRef.current = performance.now() + 250;
      if (!sameLayout(previewItems, originItems)) {
        const note =
          mode === "move"
            ? `${name} moved to column ${lastTarget.x + 1}, row ${lastTarget.y + 1}`
            : `${name} resized to ${lastTarget.w} by ${lastTarget.h}`;
        commitTagsWithHistory(applyLayout(tags, previewItems), note);
      }
      return;
    }

    // Short tap on a handle selects the tile; body clicks are handled once by onClick
    if (source === "handle") {
      suppressClickUntilRef.current = performance.now() + 250;
      setSelected((s) => (s === name ? null : name));
    }
  };

  const handlePointerCancel = (e) => {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return;
    cancelDragInternal();
  };

  // Route keyboard arrows and Width/Height steppers through the exact same swap/reflow solver
  const moveByKeyboard = (item, dx, dy) => {
    const target = clampTarget(item, { ...item, x: item.x + dx, y: item.y + dy }, cols, "move");
    const solved = solveLayout(resolvedItems, item.tag.name, target, cols, "move");
    if (!sameLayout(solved, resolvedItems)) {
      const placed = solved.find((i) => i.tag.name === item.tag.name);
      commitTagsWithHistory(
        applyLayout(tags, solved),
        `${item.tag.name} moved to column ${placed.x + 1}, row ${placed.y + 1}`
      );
    }
  };

  const resizeSelected = (dw, dh) => {
    if (!selectedItem) return;
    const target = clampTarget(
      selectedItem,
      { ...selectedItem, w: selectedItem.w + dw, h: selectedItem.h + dh },
      cols,
      "resize"
    );
    const solved = solveLayout(resolvedItems, selectedItem.tag.name, target, cols, "resize");
    if (!sameLayout(solved, resolvedItems)) {
      const placed = solved.find((i) => i.tag.name === selectedItem.tag.name);
      commitTagsWithHistory(
        applyLayout(tags, solved),
        `${selectedItem.tag.name} resized to ${placed.w} by ${placed.h}`
      );
    }
  };

  const handleTileKeyDown = (e, item) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setSelected((s) => {
        const next = s === item.tag.name ? null : item.tag.name;
        setAnnouncement(
          next
            ? `${item.tag.name} selected. Use arrow keys to move and swap, or Width and Height controls below.`
            : "Selection cleared"
        );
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

  const handleEditorKeyDown = (e) => {
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
      const tagName = document.activeElement?.tagName;
      if (tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT") return;
      if (history.length > 0) {
        e.preventDefault();
        handleUndo();
      }
    }
  };

  const handleAutoArrange = () => {
    if (window.confirm("Reset the layout? All buttons go back to 1×1, placed in group order.")) {
      commitTagsWithHistory(clearPositions(tags), "Layout reset to default order");
      setSelected(null);
    }
  };

  const gestureHandlers = {
    onPointerMove: handlePointerMove,
    onPointerUp: handlePointerUp,
    onPointerCancel: handlePointerCancel,
    onLostPointerCapture: handlePointerCancel,
  };

  const ghostPixels = dragState ? rectToPixels(dragState.targetRect) : null;

  return (
    <div className="space-y-3" onKeyDown={handleEditorKeyDown}>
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
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="h-11 px-3.5 rounded border border-ink-600 text-sm font-semibold text-ink-200 hover:bg-ink-800 disabled:opacity-35 transition"
          >
            Undo
          </button>
          <button
            type="button"
            onClick={handleAutoArrange}
            className="h-11 px-3.5 rounded border border-ink-600 text-sm font-semibold text-ink-200 hover:bg-ink-800 transition"
          >
            Auto arrange
          </button>
        </div>
      </div>

      {cols >= 5 && (
        <p className="text-xs text-paused">
          {cols} columns will make buttons narrow on phones. 2–4 columns are easiest to tap mid-match.
        </p>
      )}
      {saveError && (
        <p role="alert" className="text-sm text-live">
          {saveError}
        </p>
      )}

      {/* Horizontally scrollable wrapper only when narrow screen + high column count */}
      <div ref={containerRef} className="overflow-x-auto pb-1">
        <div
          ref={boardRef}
          className="relative select-none"
          style={{ width: boardWidth, height: boardHeight }}
        >
          {/* Non-interactive dotted slot grid */}
          <div
            aria-hidden="true"
            className="absolute inset-0 grid pointer-events-none"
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
                style={DOT_GRID_STYLE}
              />
            ))}
          </div>

          {/* Target landing slot ghost */}
          {ghostPixels && (
            <div
              aria-hidden="true"
              className="absolute top-0 left-0 rounded-md border-2 border-dashed border-accent-text bg-accent/15 pointer-events-none transition-opacity duration-[80ms]"
              style={{
                zIndex: 1,
                transform: `translate3d(${ghostPixels.left}px, ${ghostPixels.top}px, 0)`,
                width: ghostPixels.width,
                height: ghostPixels.height,
              }}
            />
          )}

          {/* Smoothly positioned tiles */}
          {displayItems.map((item) => {
            const { tag } = item;
            const px = rectToPixels(item);
            const isDraggingThis = dragState?.name === tag.name;
            const isSelected = selected === tag.name;
            const isLarge = item.w >= 2 && item.h >= 2;
            const isNarrow = px.width < 72;
            const textColor = getTextColor(tag.color);
            // Adapt top-right badge to actual tile width so it never collides with the top-left 6-dot grip
            const windowLabel =
              tag.continuous && px.width < 112 ? "CONT" : tagWindowLabel(tag, defaults);

            return (
              <div
                key={tag.name}
                ref={(el) => {
                  if (el) tileRefs.current.set(tag.name, el);
                  else tileRefs.current.delete(tag.name);
                }}
                className={`absolute top-0 left-0 rounded-md overflow-hidden ${
                  animateGeometry && !isDraggingThis
                    ? "transition-[transform,width,height] duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
                    : ""
                } ${isSelected && !isDraggingThis ? "outline outline-2 outline-offset-2 outline-accent-text" : ""}`}
                style={{
                  "--base-x": `${px.left}px`,
                  "--base-y": `${px.top}px`,
                  "--base-w": `${px.width}px`,
                  "--base-h": `${px.height}px`,
                  transform: "translate3d(var(--drag-x, var(--base-x)), var(--drag-y, var(--base-y)), 0)",
                  width: "var(--drag-w, var(--base-w))",
                  height: "var(--drag-h, var(--base-h))",
                  zIndex: isDraggingThis ? 20 : isSelected ? 3 : 2,
                  backgroundColor: tag.color,
                  color: textColor,
                  boxShadow: isDraggingThis
                    ? "0 14px 28px rgb(0 0 0 / 0.36), inset 0 0 0 2px currentColor"
                    : markerEdge(tag.color),
                }}
              >
                {/* Primary sibling button: tap/click selects once, keyboard arrows swap/push, desktop mouse drags anywhere */}
                <button
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`${tag.name}${tag.continuous ? " (continuous)" : ""}, column ${item.x + 1}, row ${item.y + 1}, size ${item.w} by ${item.h}. Press Space to select, arrow keys to move and swap.`}
                  onKeyDown={(e) => handleTileKeyDown(e, item)}
                  onPointerDown={(e) => startPointerGesture(e, item, "move", "body")}
                  {...gestureHandlers}
                  onClick={(e) => {
                    if (e.detail === 0) return; // keyboard Enter/Space handled in onKeyDown
                    if (performance.now() < suppressClickUntilRef.current) return;
                    setSelected((s) => (s === tag.name ? null : tag.name));
                  }}
                  className="w-full h-full flex items-end justify-start p-2 bg-transparent border-0 text-current cursor-grab active:cursor-grabbing focus-visible:outline-offset-[-3px]"
                >
                  {!isNarrow && (
                    <span className="absolute top-1.5 right-2 pl-6 inline-flex items-center gap-1 text-[11px] font-semibold leading-none tabular-nums pointer-events-none truncate max-w-full">
                      {tag.continuous && (
                        <span className="w-1.5 h-1.5 rounded-full border border-current shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{windowLabel}</span>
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
                </button>

                {/* Touch & desktop 6-dot move handle (top-left, 44x44px hit target, touch-action: none so page still scrolls over tile body) */}
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`Move ${tag.name}`}
                  onPointerDown={(e) => startPointerGesture(e, item, "move", "handle")}
                  {...gestureHandlers}
                  className="absolute top-0 left-0 w-11 h-11 flex items-start justify-start p-2 bg-transparent border-0 text-current opacity-65 hover:opacity-100 cursor-grab active:cursor-grabbing"
                  style={{ touchAction: "none" }}
                >
                  <svg viewBox="0 0 12 10" className="w-3 h-2.5" fill="currentColor" aria-hidden="true">
                    <circle cx="2" cy="2" r="1.2" />
                    <circle cx="6" cy="2" r="1.2" />
                    <circle cx="10" cy="2" r="1.2" />
                    <circle cx="2" cy="7" r="1.2" />
                    <circle cx="6" cy="7" r="1.2" />
                    <circle cx="10" cy="7" r="1.2" />
                  </svg>
                </button>

                {/* Touch & desktop corner resize handle (bottom-right, 44x44px hit target) */}
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`Resize ${tag.name}`}
                  onPointerDown={(e) => startPointerGesture(e, item, "resize", "handle")}
                  {...gestureHandlers}
                  className="absolute right-0 bottom-0 w-11 h-11 flex items-end justify-end p-2 bg-transparent border-0 text-current opacity-75 hover:opacity-100 cursor-se-resize"
                  style={{ touchAction: "none" }}
                >
                  <svg viewBox="0 0 10 10" className="w-3 h-3" aria-hidden="true">
                    <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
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
            canInc={selectedItem.w < cols}
          />
          <Stepper
            label="Height"
            value={selectedItem.h}
            onDec={() => resizeSelected(0, -1)}
            onInc={() => resizeSelected(0, 1)}
            canDec={selectedItem.h > 1}
            canInc={selectedItem.h < MAX_ROW_SPAN}
          />
        </div>
      ) : (
        <p className="text-sm text-ink-400">
          Drag a button onto another to swap · drag the corner to resize (neighbors shift automatically) · tap to use Width/Height controls.
        </p>
      )}
    </div>
  );
};

export default LayoutEditor;
