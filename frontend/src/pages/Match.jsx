import React, { useState, useEffect, useRef } from "react";
import useStoredState from "../lib/useStoredState";
import {
  DEFAULTS_KEY,
  DEFAULT_WINDOW,
  TAGS_KEY,
  clipWindow,
  formatTime,
  getTextColor,
  hasLongWord,
  normalizeDefaults,
  normalizeTags,
} from "../lib/tags";
import { DEFAULT_LAYOUT, LAYOUT_KEY, gridArea, normalizeLayout, resolveLayout } from "../lib/layout";
import { MATCH_KEY, newMatchId } from "../lib/sync";
import { STORAGE_EVENT } from "../lib/useStoredState";
import MatchExportSheet from "../components/MatchExportSheet";
import MatchRuler, { tapSecond, timeRange } from "../components/MatchRuler";
import { sectionTitleClass } from "../components/ui";
import { exportXml } from "../lib/xml";
import { ARCHIVE_KEY, archiveMatch, displayTitle, normalizeArchive } from "../lib/archive";
import { DownloadIcon, PauseIcon, PlayIcon, ResetIcon, XIcon } from "../components/Icons";

const LOG_PREVIEW = 8;

// Restore the in-progress match (tags, clock, teams) saved on every change
const loadMatch = () => {
  try {
    const m = JSON.parse(localStorage.getItem(MATCH_KEY) || "null");
    if (!m || typeof m !== "object") return null;
    const instances = Array.isArray(m.instances) ? m.instances : [];
    return {
      id: typeof m.id === "string" ? m.id : newMatchId(),
      // uid is the internal identity; older saves only had ID
      instances: instances.map((inst, i) => ({ ...inst, uid: inst.uid ?? inst.ID ?? i })),
      teamA: m.teamA || "",
      teamB: m.teamB || "",
      accumulatedMs: Number(m.accumulatedMs) || 0,
      startedAt: Number(m.startedAt) || null,
      createdAt: m.createdAt || new Date().toISOString(),
      videoOffset: Number(m.videoOffset) || 0,
    };
  } catch {
    return null;
  }
};

// "12:30" -> 750 s; a bare number counts in `bareUnit` seconds (60 for minutes, 1 for seconds)
const parseDuration = (text, bareUnit) => {
  const t = (text || "").trim();
  const mmss = t.match(/^(\d{1,3}):([0-5]?\d)$/);
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) * bareUnit : null;
};

// The shared brightness heuristic can pick white on saturated midtones. Check the
// smaller window text against WCAG relative luminance as well as the key label.
const keyTextColor = (color) => {
  const preferred = getTextColor(color);
  if (preferred !== "#ffffff") return preferred;
  const [r, g, b] = [1, 3, 5].map((start) => {
    const c = parseInt(color.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= 4.5 ? preferred : "#000000";
};

const Match = () => {
  const [saved] = useState(loadMatch);
  const [tagTypes] = useStoredState(TAGS_KEY, [], normalizeTags);
  const [defaults] = useStoredState(DEFAULTS_KEY, DEFAULT_WINDOW, normalizeDefaults);
  const [layout] = useStoredState(LAYOUT_KEY, DEFAULT_LAYOUT, normalizeLayout);
  const [archive] = useStoredState(ARCHIVE_KEY, [], normalizeArchive);
  const [matchId, setMatchId] = useState(() => saved?.id || newMatchId());
  const [createdAt, setCreatedAt] = useState(() => saved?.createdAt || new Date().toISOString());
  const [instances, setInstances] = useState(saved?.instances || []); // schema-aligned entries
  const nextUidRef = useRef((saved?.instances || []).reduce((m, i) => Math.max(m, Number(i.uid) || 0), -1) + 1);
  const [teamA, setTeamA] = useState(saved?.teamA || "");
  const [teamB, setTeamB] = useState(saved?.teamB || "");
  // Seconds the camera started before the clock (negative: after); applied to the exported XML only
  const [videoOffset, setVideoOffset] = useState(saved?.videoOffset || 0);
  const [offsetText, setOffsetText] = useState(() => (saved?.videoOffset ? formatTime(Math.abs(saved.videoOffset) * 1000) : ""));
  const [showExport, setShowExport] = useState(false);
  const [showClockAdjust, setShowClockAdjust] = useState(false);
  const [clockText, setClockText] = useState("");
  const [restored, setRestored] = useState(
    () => !!saved && (saved.instances.length > 0 || saved.accumulatedMs > 0 || saved.startedAt !== null)
  );
  const [saveFailed, setSaveFailed] = useState(false);
  const [showAllLog, setShowAllLog] = useState(false);

  // Tap feedback
  const [flash, setFlash] = useState({ name: null, n: 0 });
  const [toast, setToast] = useState(null);
  const toastSeqRef = useRef(0);
  const showToast = (t) => setToast({ ...t, id: ++toastSeqRef.current });
  const recentTagsRef = useRef(new Map());
  const [pendingTag, setPendingTag] = useState(null);
  const [pauseUntil, setPauseUntil] = useState(0);

  // Match timer state: wall-clock based, so throttled/frozen tabs and reloads keep correct time.
  // elapsed = accumulatedMs + (now - startedAt) while running.
  const [accumulatedMs, setAccumulatedMs] = useState(saved?.accumulatedMs || 0);
  const [startedAt, setStartedAt] = useState(saved?.startedAt || null);
  const [, setTick] = useState(0);
  const isRunning = startedAt !== null;

  const getElapsedMs = () => accumulatedMs + (startedAt !== null ? Math.max(0, Date.now() - startedAt) : 0);
  const elapsedMs = getElapsedMs();
  const isPaused = !isRunning && elapsedMs > 0;

  const startTimer = () => {
    if (isRunning) return;
    setPendingTag(null);
    setStartedAt(Date.now());
  };

  const pauseTimer = () => {
    if (!isRunning) return;
    setAccumulatedMs(getElapsedMs());
    setStartedAt(null);
  };

  // Correct the clock without stopping it, e.g. when it was started a few seconds after the camera
  const setClockTo = (targetMs) => {
    const runningMs = startedAt !== null ? Math.max(0, Date.now() - startedAt) : 0;
    setAccumulatedMs(Math.max(0, targetMs) - runningMs);
  };
  const nudgeClock = (deltaMs) => setClockTo(getElapsedMs() + deltaMs);

  const handleSetClock = (e) => {
    e.preventDefault();
    const sec = parseDuration(clockText, 60);
    if (sec === null) return;
    setClockTo(sec * 1000);
    setClockText("");
  };

  const handlePauseClick = () => {
    const now = performance.now();
    if (now < pauseUntil) {
      setPauseUntil(0);
      pauseTimer();
    } else {
      setPauseUntil(now + 3000);
    }
  };

  const resetTimer = () => {
    setPendingTag(null);
    setPauseUntil(0);
    setStartedAt(null);
    setAccumulatedMs(0);
  };

  const handleConfirmResetTimer = () => {
    const ok = window.confirm("Reset timer? This will set match time back to 00:00. Tagged moments are kept.");
    if (ok) resetTimer();
  };

  const handleNewMatch = () => {
    const ok = window.confirm("Start a new match? All tagged moments and the timer will be cleared.");
    if (!ok) return;
    resetTimer();
    recentTagsRef.current.clear();
    // The finished match keeps its id in the cloud backup; this one starts fresh
    setMatchId(newMatchId());
    setCreatedAt(new Date().toISOString());
    setInstances([]);
    setTeamA("");
    setTeamB("");
    setVideoOffset(0);
    setOffsetText("");
    setRestored(false);
    setShowExport(false);
    setToast(null);
  };

  // Re-render the clock while running; the interval only drives the display, not the time itself
  useEffect(() => {
    if (!isRunning) return;
    const refresh = () => setTick((t) => t + 1);
    const id = setInterval(refresh, 250);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isRunning]);

  // Keep the screen awake while the match clock runs (re-acquired after the tab becomes visible again)
  useEffect(() => {
    if (!isRunning || !("wakeLock" in navigator)) return;
    let lock = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) {
          next.release().catch(() => {});
        } else {
          lock = next;
        }
      } catch {}
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      if (lock) lock.release().catch(() => {});
    };
  }, [isRunning]);

  // Autosave the whole match on every change so a killed/reloaded tab loses nothing
  useEffect(() => {
    try {
      localStorage.setItem(
        MATCH_KEY,
        JSON.stringify({ v: 2, id: matchId, createdAt, instances, teamA, teamB, accumulatedMs, startedAt, videoOffset })
      );
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
    // Lets the cloud sync pick up the change
    window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: MATCH_KEY }));
  }, [matchId, createdAt, instances, teamA, teamB, accumulatedMs, startedAt, videoOffset]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!pendingTag) return;
    const id = setTimeout(() => setPendingTag(null), 8000);
    return () => clearTimeout(id);
  }, [pendingTag]);

  useEffect(() => {
    if (!pauseUntil) return;
    const id = setTimeout(() => setPauseUntil(0), pauseUntil - performance.now());
    return () => clearTimeout(id);
  }, [pauseUntil]);

  const removeInstance = (uid) => setInstances((prev) => prev.filter((i) => i.uid !== uid));

  const handleTagClick = (tag) => {
    const recent = recentTagsRef.current.get(tag.name);
    if (recent && performance.now() - recent.at < 1000 && instances.includes(recent.inst)) {
      if (navigator.vibrate) navigator.vibrate(20);
      showToast({
        color: tag.color,
        title: "Already tagged",
        detail: recent.inst.code,
        undo: () => removeInstance(recent.inst.uid),
      });
      return;
    }
    if (!isRunning) {
      setPendingTag(tag);
      return;
    }
    recordTag(tag);
  };

  const recordTag = (tag) => {
    const { pre, post } = clipWindow(tag, defaults);
    const nowSec = getElapsedMs() / 1000;
    const start = Math.max(0, parseFloat((nowSec - pre).toFixed(3)));
    const end = parseFloat((nowSec + post).toFixed(3));
    const code = (tag.name || "").toUpperCase();
    const inst = {
      uid: nextUidRef.current++,
      code,
      color: tag.color,
      group: tag.group || 1,
      tagName: tag.name, // Store original name for display
      tapAt: nowSec,
      start,
      end,
      label: { group: "Event", text: code },
      time_iso: new Date().toISOString(),
    };
    recentTagsRef.current.set(tag.name, { at: performance.now(), inst });
    setInstances((prev) => [...prev, inst]);

    if (navigator.vibrate) navigator.vibrate(40);
    setFlash((f) => ({ name: tag.name, n: f.n + 1 }));
    showToast({
      color: inst.color,
      title: code,
      detail: timeRange(inst),
      undo: () => removeInstance(inst.uid),
    });
  };

  const handleDelete = (inst) => {
    const index = instances.findIndex((i) => i.uid === inst.uid);
    removeInstance(inst.uid);
    showToast({
      color: inst.color,
      title: `Deleted ${inst.code}`,
      detail: timeRange(inst),
      undo: () =>
        setInstances((prev) => {
          const next = [...prev];
          next.splice(Math.min(index, next.length), 0, inst);
          return next;
        }),
    });
  };

  const updateOffset = (text, sign) => {
    setOffsetText(text);
    const sec = parseDuration(text, 1);
    setVideoOffset(sign * (sec ?? 0));
  };

  const archived = archive.find((e) => e.id === matchId);

  // Exports the XML aligned to the video; a match goes to the archive once its XML has been
  // shared or downloaded, and exporting again updates the archived copy
  const handleDownloadXml = async () => {
    const exported = await exportXml(instances, teamA, teamB, undefined, videoOffset);
    if (!exported) return;
    const match = { id: matchId, createdAt, instances, teamA, teamB, accumulatedMs: getElapsedMs(), videoOffset };
    if (archiveMatch(match)) {
      showToast({
        color: "rgb(var(--accent))",
        title: archived ? "Archive updated" : "Saved to archive",
        detail: displayTitle({ title: archived?.title, teamA, teamB }),
      });
    } else {
      showToast({
        color: "rgb(var(--live))",
        title: "Could not save to archive",
        detail: "Device storage is full. Delete old matches in the Archive tab.",
      });
    }
  };

  // Tag buttons placed on the grid designed in the Tags page
  const buttons = resolveLayout(tagTypes, layout.cols);

  const newestFirst = [...instances].reverse();
  const visibleLog = showAllLog ? newestFirst : newestFirst.slice(0, LOG_PREVIEW);

  return (
    <div>
      {/* Sticky scoreboard bar */}
      <div
        className="sticky top-0 md:top-14 z-20 bg-ink-950 border-b border-ink-700"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className={`h-[3px] ${isRunning ? "bg-live" : isPaused ? "bg-paused" : "bg-ink-700"}`} />
        <div className="max-w-5xl mx-auto px-4 h-20 md:h-24 flex items-center gap-2 sm:gap-3">
          {(isRunning || isPaused) && (
            <span
              className={`w-12 sm:w-16 shrink-0 py-1 text-center font-display font-bold text-xs sm:text-sm tracking-wider text-on-accent [[data-theme=daylight]_&]:text-ink-900 ${
                isRunning ? "bg-live" : "bg-paused"
              }`}
            >
              {isRunning ? "LIVE" : "PAUSED"}
            </span>
          )}
          <button
            onClick={() => setShowClockAdjust((v) => !v)}
            aria-expanded={showClockAdjust}
            title="Adjust clock"
            className={`h-16 md:h-[72px] font-display font-bold tracking-tight leading-none theme-glow rounded hover:bg-ink-800 ${
              elapsedMs >= 100 * 60 * 1000 ? "text-[clamp(34px,calc(40vw-94px),64px)]" : "text-[clamp(40px,calc(45vw-104px),64px)]"
            } md:text-7xl`}
          >
            {formatTime(elapsedMs)}
          </button>
          <div className="ml-auto flex gap-2 shrink-0">
            <button
              onClick={handleConfirmResetTimer}
              disabled={elapsedMs === 0}
              aria-label="Reset timer"
              className="w-12 h-12 grid place-items-center rounded border border-ink-600 text-ink-200 hover:bg-ink-800 disabled:opacity-40"
            >
              <ResetIcon className="w-5 h-5" />
            </button>
            {isRunning ? (
              <button
                onClick={handlePauseClick}
                className={`h-12 w-[88px] sm:w-32 flex items-center justify-center gap-1 rounded font-display font-bold uppercase tracking-wide touch-manipulation border border-paused text-paused hover:bg-paused/10 ${
                  pauseUntil ? "text-sm sm:text-lg bg-paused/10" : "text-lg"
                }`}
              >
                {!pauseUntil && <PauseIcon className="w-5 h-5" />}
                {pauseUntil ? "Tap to pause" : "Pause"}
              </button>
            ) : (
              <button
                onClick={startTimer}
                className="h-12 w-[88px] sm:w-32 flex items-center justify-center gap-1 rounded bg-accent text-on-accent font-display font-bold text-lg uppercase tracking-wide hover:brightness-105 active:brightness-95"
              >
                <PlayIcon className="w-5 h-5" />
                {isPaused ? "Resume" : "Start"}
              </button>
            )}
          </div>
        </div>
        {showClockAdjust && (
          <div className="max-w-5xl mx-auto px-4 pb-3 flex flex-wrap items-center gap-2">
            <span className={sectionTitleClass}>Adjust clock</span>
            <div className="ml-auto sm:ml-0 flex gap-1.5">
              {[-10, -1, 1, 10].map((d) => (
                <button
                  key={d}
                  onClick={() => nudgeClock(d * 1000)}
                  className="h-10 w-11 rounded border border-ink-600 text-sm font-semibold hover:bg-ink-800"
                >
                  {d > 0 ? `+${d}s` : `${d}s`}
                </button>
              ))}
            </div>
            <form onSubmit={handleSetClock} className="flex items-center gap-1.5">
              <input
                value={clockText}
                onChange={(e) => setClockText(e.target.value)}
                placeholder="mm:ss"
                inputMode="numeric"
                aria-label="Set clock to"
                className="w-20 h-10 px-2 rounded bg-ink-900 border border-ink-600 text-center placeholder-ink-400 focus:outline-none focus:border-accent"
              />
              <button type="submit" disabled={parseDuration(clockText, 60) === null} className="h-10 px-3 rounded border border-ink-600 font-semibold hover:bg-ink-800 disabled:opacity-40">
                Set
              </button>
            </form>
            <button onClick={() => setShowClockAdjust(false)} className="ml-auto h-10 px-3 rounded text-sm font-semibold text-accent-text hover:bg-ink-800">
              Done
            </button>
          </div>
        )}
        {pendingTag && (
          <div className="bg-paused/10 border-y border-paused/40 text-paused">
            <div className="max-w-5xl mx-auto px-4 py-3 flex flex-col md:flex-row md:items-center gap-2">
              <div role="status" className="flex items-center gap-2 min-w-0 flex-1 font-semibold">
                <span className="shrink-0">{isPaused ? "Clock is paused" : "Clock not started"}</span>
                <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: pendingTag.color }} />
                <span className="truncate font-display text-lg uppercase">{pendingTag.name}</span>
              </div>
              <div className="flex flex-wrap gap-2 text-sm font-semibold">
                <button
                  onClick={() => {
                    startTimer();
                    recordTag(pendingTag);
                  }}
                  className="flex-auto h-12 px-2 rounded bg-accent text-on-accent font-display font-bold uppercase text-lg hover:brightness-105"
                >
                  {isPaused ? "Resume & tag" : "Start & tag"}
                </button>
                {isPaused && (
                  <button
                    onClick={() => {
                      setPendingTag(null);
                      recordTag(pendingTag);
                    }}
                    className="flex-auto h-12 px-2 rounded border border-paused hover:bg-paused/10"
                  >
                    Tag at {formatTime(elapsedMs)}
                  </button>
                )}
                <button
                  onClick={() => setPendingTag(null)}
                  className="flex-auto h-12 px-2 rounded hover:bg-paused/10"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {restored && (
        <div className="border-b border-ink-700">
          <div className="max-w-5xl mx-auto px-4 h-10 flex items-center gap-1 whitespace-nowrap text-[11px] sm:text-sm text-ink-400">
            <span>Restored ·</span>
            {(teamA || teamB) && (
              <span className="min-w-0 truncate font-semibold text-ink-200">{teamA || "Home"} – {teamB || "Away"}</span>
            )}
            <span className="shrink-0">{(teamA || teamB) && "· "}{instances.length} {instances.length === 1 ? "tag" : "tags"}</span>
            <button onClick={() => setRestored(false)} className="ml-auto shrink-0 h-10 px-1 font-semibold text-accent-text hover:bg-ink-800">
              Continue
            </button>
            <button onClick={handleNewMatch} className="shrink-0 h-10 pl-1 font-semibold text-live hover:bg-live/10">
              New match
            </button>
          </div>
        </div>
      )}
      <div className="max-w-5xl mx-auto px-4 py-4 space-y-4">
        {saveFailed && (
          <div role="alert" className="border-y border-live/40 py-3 text-sm text-live">
            Autosave failed (storage full or private mode). Export your XML regularly.
          </div>
        )}

        {/* Tag buttons */}
        {tagTypes.length === 0 ? (
          <div className="py-10 text-center">
            <p className="font-display text-2xl font-bold uppercase">No tags yet</p>
            <p className="text-ink-400 mt-1">Add tags like “Goal” or “Offside” in the Tags tab.</p>
          </div>
        ) : (
          <div
            className={`grid sm:gap-3 auto-rows-[76px] sm:auto-rows-[92px] overflow-x-auto ${layout.cols >= 6 ? "gap-1" : "gap-2"}`}
            style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(44px, 1fr))` }}
          >
            {buttons.map((item) => {
              const { tag: t } = item;
              const { pre, post } = clipWindow(t, defaults);
              const big = item.w >= 2 && item.h >= 2;
              const color = keyTextColor(t.color);
              return (
                <button
                  key={t.name}
                  onClick={() => handleTagClick(t)}
                  className={`relative touch-manipulation select-none min-w-0 rounded-md py-2 flex flex-col-reverse justify-between text-left overflow-hidden focus-visible:outline-offset-[-3px] motion-safe:active:scale-[0.97] motion-safe:transition-transform motion-safe:duration-[80ms] ${
                    layout.cols >= 5 ? "px-1 sm:px-2" : "px-2"
                  }`}
                  style={{
                    ...gridArea(item),
                    backgroundColor: t.color,
                    color,
                    boxShadow: `inset 0 0 0 1px rgb(${color === "#ffffff" ? "255 255 255" : "0 0 0"} / .14)`,
                  }}
                >
                  <span className={`w-full font-display font-bold uppercase leading-none break-words line-clamp-2 ${big ? "text-[28px] sm:text-4xl" : layout.cols >= 4 && hasLongWord(t.name) ? "text-[15px] sm:text-[18px]" : "text-lg"}`}>
                    {t.name}
                  </span>
                  <span className="self-end text-[10px] sm:text-xs font-semibold tabular-nums leading-tight text-right">
                    −{pre} +{post}
                  </span>
                  {flash.name === t.name && (
                    <span key={flash.n} className="absolute inset-0 rounded-md pointer-events-none motion-safe:animate-flash" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <section className="border-t border-ink-700">
          <div className="flex items-center gap-2">
            <h2 className={sectionTitleClass}>Match report</h2>
            <span className="font-display font-bold text-lg">{instances.length}</span>
            <button
              onClick={() => setShowExport(true)}
              aria-haspopup="dialog"
              className="ml-auto h-11 flex items-center gap-2 px-2 -mr-2 rounded text-accent-text font-display font-semibold uppercase tracking-wider hover:bg-ink-800"
            >
              <DownloadIcon className="w-4 h-4" />
              Export XML
            </button>
          </div>
          {instances.length === 0 ? (
            <p className="text-sm text-ink-400">Tap a tag while the clock runs. Moments show up here.</p>
          ) : (
            <>
              <MatchRuler instances={instances} elapsedMs={elapsedMs} />
              <ol className="border-y border-ink-700 divide-y divide-ink-700">
                {visibleLog.map((inst) => (
                  <li key={inst.uid} className="flex items-center gap-2 sm:gap-3">
                    <span className="min-w-8 font-display font-bold text-xl">{Math.floor(tapSecond(inst) / 60) + 1}'</span>
                    <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: inst.color }} />
                    <span className="flex-1 min-w-0 truncate font-display font-bold text-lg uppercase">{inst.code}</span>
                    <span className="text-xs sm:text-sm text-ink-400 tabular-nums">{timeRange(inst)}</span>
                    <button
                      onClick={() => handleDelete(inst)}
                      aria-label={`Delete ${inst.code}`}
                      className="w-11 h-11 -mr-3 grid place-items-center rounded text-ink-400 hover:text-live hover:bg-live/10"
                    >
                      <XIcon className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ol>
              {instances.length > LOG_PREVIEW && (
                <button onClick={() => setShowAllLog((v) => !v)} className="h-11 w-full text-sm font-semibold text-accent-text hover:bg-ink-800">
                  {showAllLog ? "Show less" : `Show all ${instances.length}`}
                </button>
              )}
            </>
          )}
        </section>
      </div>

      {showExport && (
        <MatchExportSheet
          instances={instances}
          teamA={teamA}
          setTeamA={setTeamA}
          teamB={teamB}
          setTeamB={setTeamB}
          videoOffset={videoOffset}
          offsetText={offsetText}
          updateOffset={updateOffset}
          onDownload={handleDownloadXml}
          archived={!!archived}
          onNewMatch={handleNewMatch}
          onDismiss={() => setShowExport(false)}
        />
      )}

      {/* Tap confirmation / undo toast */}
      {toast && (
        <div className="toast-offset fixed inset-x-0 z-40 px-4 flex justify-center pointer-events-none" role="status">
          <div
            key={toast.id}
            className="pointer-events-auto motion-safe:animate-toast-in w-full max-w-md flex items-center gap-3 rounded bg-ink-900 border border-ink-600 pl-4 pr-2 py-2"
          >
            <span className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: toast.color }} />
            <div className="flex-1 min-w-0">
              <div className="font-display text-lg leading-tight font-bold uppercase truncate">{toast.title}</div>
              <div className="text-sm text-ink-400 tabular-nums">{toast.detail}</div>
            </div>
            {toast.undo && (
              <button
                onClick={() => {
                  toast.undo();
                  setToast(null);
                }}
                className="h-11 px-3 rounded font-semibold uppercase text-accent-text hover:bg-ink-800"
              >
                Undo
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Match;
