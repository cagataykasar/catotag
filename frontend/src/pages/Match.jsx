import React, { useState, useEffect, useRef } from "react";
import useStoredState, { STORAGE_EVENT, readStored } from "../lib/useStoredState";
import {
  DEFAULTS_KEY,
  DEFAULT_WINDOW,
  STARTER_FOOTBALL_TAGS,
  TAGS_KEY,
  clipWindow,
  formatTime,
  getTextColor,
  hasLongWord,
  markerEdge,
  normalizeDefaults,
  normalizeTags,
  tagWindowLabel,
} from "../lib/tags";
import { DEFAULT_LAYOUT, LAYOUT_KEY, gridArea, normalizeLayout, resolveLayout } from "../lib/layout";
import { MATCH_KEY, newMatchId } from "../lib/sync";
import useTheme from "../lib/theme";
import MatchExportSheet from "../components/MatchExportSheet";
import MatchRuler, { tapSecond, timeRange } from "../components/MatchRuler";
import { buttonClass, sectionTitleClass } from "../components/ui";
import { exportXml } from "../lib/xml";
import { ARCHIVE_KEY, archiveMatch, displayTitle, normalizeArchive } from "../lib/archive";
import { DownloadIcon, MoonIcon, PauseIcon, PencilIcon, PlayIcon, ResetIcon, SunIcon, XIcon } from "../components/Icons";

const LOG_PREVIEW = 8;
const LAST_DARK_KEY = "catotag.lastDarkTheme";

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
      activeTags: m.activeTags && typeof m.activeTags === "object" && !Array.isArray(m.activeTags) ? m.activeTags : {},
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

const summarizeArchiveChanges = (archived, live) => {
  if (!archived) return "";
  const delta = live.instances.length - archived.instances.length;
  if (delta > 0) return `${delta} new ${delta === 1 ? "moment" : "moments"}`;
  if (delta < 0) return `${Math.abs(delta)} ${Math.abs(delta) === 1 ? "moment" : "moments"} removed`;
  const sameClips = live.instances.every((inst, i) => {
    const a = archived.instances[i];
    return a && a.code === inst.code && a.start === inst.start && a.end === inst.end;
  });
  if (!sameClips) return "Moment timing updated";
  if ((live.videoOffset || 0) !== (archived.videoOffset || 0)) return "Video offset changed";
  if ((live.teamA || "").trim() !== (archived.teamA || "").trim() || (live.teamB || "").trim() !== (archived.teamB || "").trim()) {
    return "Team names changed";
  }
  return "";
};

const Match = ({ onGoToTags }) => {
  const [saved] = useState(loadMatch);
  const [tagTypes, setTagTypes] = useStoredState(TAGS_KEY, [], normalizeTags);
  const [defaults] = useStoredState(DEFAULTS_KEY, DEFAULT_WINDOW, normalizeDefaults);
  const [layout, setLayout] = useStoredState(LAYOUT_KEY, DEFAULT_LAYOUT, normalizeLayout);
  const [archive] = useStoredState(ARCHIVE_KEY, [], normalizeArchive);
  const [theme, setTheme] = useTheme();
  const [matchId, setMatchId] = useState(() => saved?.id || newMatchId());
  const [createdAt, setCreatedAt] = useState(() => saved?.createdAt || new Date().toISOString());
  const [instances, setInstances] = useState(saved?.instances || []); // schema-aligned entries
  const nextUidRef = useRef((saved?.instances || []).reduce((m, i) => Math.max(m, Number(i.uid) || 0), -1) + 1);
  const [teamA, setTeamA] = useState(saved?.teamA || "");
  const [teamB, setTeamB] = useState(saved?.teamB || "");
  // Seconds the camera started before the clock (negative: after); applied to the exported XML only
  const [videoOffset, setVideoOffset] = useState(saved?.videoOffset || 0);
  const [offsetSign, setOffsetSign] = useState(() => (saved?.videoOffset < 0 ? -1 : 1));
  const [offsetText, setOffsetText] = useState(() => (saved?.videoOffset ? formatTime(Math.abs(saved.videoOffset) * 1000) : ""));
  const [offsetError, setOffsetError] = useState("");
  const [showExport, setShowExport] = useState(false);
  const [exportStatus, setExportStatus] = useState(null);
  const [showClockAdjust, setShowClockAdjust] = useState(false);
  const [clockText, setClockText] = useState("");
  const [restored, setRestored] = useState(
    () => !!saved && (saved.instances.length > 0 || saved.accumulatedMs > 0 || saved.startedAt !== null)
  );
  const [saveFailed, setSaveFailed] = useState(false);
  const [showAllLog, setShowAllLog] = useState(false);
  const [editingUid, setEditingUid] = useState(null);

  // Tap feedback & capture helpers
  const [flash, setFlash] = useState({ name: null, n: 0 });
  const [toast, setToast] = useState(null);
  const toastSeqRef = useRef(0);
  const showToast = (t) => setToast({ ...t, id: ++toastSeqRef.current });
  const recentTagsRef = useRef(new Map());
  const continuousBounceRef = useRef(new Map());
  const [activeTags, setActiveTags] = useState(saved?.activeTags || {});
  const [pendingTag, setPendingTag] = useState(null);
  const [retroArmed, setRetroArmed] = useState(false);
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

  const toggleDaylight = () => {
    if (theme === "daylight") {
      let lastDark = "midnight";
      try {
        const stored = localStorage.getItem(LAST_DARK_KEY);
        if (stored && stored !== "daylight") lastDark = stored;
      } catch {}
      setTheme(lastDark);
    } else {
      try {
        localStorage.setItem(LAST_DARK_KEY, theme);
      } catch {}
      setTheme("daylight");
    }
  };

  const loadStarterTags = () => {
    if (!setTagTypes(STARTER_FOOTBALL_TAGS)) {
      setSaveFailed(true);
      return;
    }
    setLayout(normalizeLayout({ cols: 3 }));
    showToast({
      color: "rgb(var(--accent))",
      title: "Starter set loaded",
      detail: "6 football tags ready — edit anytime in Tags",
    });
  };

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
    setActiveTags({});
    setRetroArmed(false);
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
    setOffsetSign(1);
    setOffsetText("");
    setOffsetError("");
    setRestored(false);
    setShowExport(false);
    setExportStatus(null);
    setEditingUid(null);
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

  // Reflect edits made to the current match from the Archive tab (e.g. corrected team names)
  const selfWriteRef = useRef(false);
  useEffect(() => {
    const onSync = (e) => {
      if (selfWriteRef.current) return;
      const changedKey = e.type === "storage" ? e.key : e.detail;
      if (changedKey !== MATCH_KEY) return;
      const stored = readStored(MATCH_KEY, null);
      if (!stored || stored.id !== matchId) return;
      if (typeof stored.teamA === "string" && stored.teamA !== teamA) setTeamA(stored.teamA);
      if (typeof stored.teamB === "string" && stored.teamB !== teamB) setTeamB(stored.teamB);
    };
    window.addEventListener(STORAGE_EVENT, onSync);
    window.addEventListener("storage", onSync);
    return () => {
      window.removeEventListener(STORAGE_EVENT, onSync);
      window.removeEventListener("storage", onSync);
    };
  }, [matchId, teamA, teamB]);

  // Autosave the whole match on every change so a killed/reloaded tab loses nothing
  useEffect(() => {
    selfWriteRef.current = true;
    try {
      localStorage.setItem(
        MATCH_KEY,
        JSON.stringify({ v: 2, id: matchId, createdAt, instances, teamA, teamB, accumulatedMs, startedAt, videoOffset, activeTags })
      );
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
    // Lets the cloud sync pick up the change
    window.dispatchEvent(new CustomEvent(STORAGE_EVENT, { detail: MATCH_KEY }));
    selfWriteRef.current = false;
  }, [matchId, createdAt, instances, teamA, teamB, accumulatedMs, startedAt, videoOffset, activeTags]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!pauseUntil) return;
    const id = setTimeout(() => setPauseUntil(0), pauseUntil - performance.now());
    return () => clearTimeout(id);
  }, [pauseUntil]);

  const removeInstance = (uid) => setInstances((prev) => prev.filter((i) => i.uid !== uid));

  const nudgeInstance = (uid, deltaSec) => {
    setInstances((prev) =>
      prev.map((inst) => {
        if (inst.uid !== uid) return inst;
        const duration = Math.max(1, Number(inst.end) - Number(inst.start));
        const nextTap = Math.max(0, parseFloat((tapSecond(inst) + deltaSec).toFixed(3)));
        const nextStart = Math.max(0, parseFloat((Number(inst.start) + deltaSec).toFixed(3)));
        const nextEnd = parseFloat(Math.max(nextStart + 1, Number(inst.end) + deltaSec, duration).toFixed(3));
        return { ...inst, tapAt: nextTap, start: nextStart, end: nextEnd };
      })
    );
  };

  const recordTag = (tag, backdateSec = 0) => {
    const { pre, post } = clipWindow(tag, defaults);
    const nowSec = Math.max(0, getElapsedMs() / 1000 - backdateSec);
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
      title: backdateSec ? `${code} (−${backdateSec}s)` : code,
      detail: timeRange(inst),
      undo: () => removeInstance(inst.uid),
    });
  };

  const startContinuousTag = (tag, backdateSec = 0) => {
    const { pre, post } = clipWindow(tag, defaults);
    const tapAt = Math.max(0, getElapsedMs() / 1000 - backdateSec);
    const entry = {
      name: tag.name,
      color: tag.color,
      group: tag.group || 1,
      pre,
      post,
      tapAt,
    };
    continuousBounceRef.current.set(tag.name, performance.now());
    setActiveTags((prev) => ({ ...prev, [tag.name]: entry }));
    if (navigator.vibrate) navigator.vibrate(25);
    setFlash((f) => ({ name: tag.name, n: f.n + 1 }));
    const clipStart = Math.max(0, tapAt - pre);
    showToast({
      color: tag.color,
      title: `Recording ${(tag.name || "").toUpperCase()}`,
      detail: `from ${formatTime(clipStart * 1000)} · tap again to stop`,
      actionLabel: "Cancel",
      undo: () =>
        setActiveTags((prev) => {
          const next = { ...prev };
          delete next[tag.name];
          return next;
        }),
    });
  };

  const stopContinuousTag = (tag) => {
    const active = activeTags[tag.name];
    if (!active) return;
    const bouncedAt = continuousBounceRef.current.get(tag.name) || 0;
    if (performance.now() - bouncedAt < 350) return;

    const nowSec = getElapsedMs() / 1000;
    const post = Number.isFinite(active.post) ? active.post : clipWindow(tag, defaults).post;
    const start = Math.max(0, parseFloat((active.tapAt - active.pre).toFixed(3)));
    const end = parseFloat(Math.max(start + 1, nowSec + post).toFixed(3));
    const code = (active.name || "").toUpperCase();
    const inst = {
      uid: nextUidRef.current++,
      code,
      color: active.color,
      group: active.group || 1,
      tagName: active.name,
      continuous: true,
      tapAt: active.tapAt,
      start,
      end,
      label: { group: "Event", text: code },
      time_iso: new Date().toISOString(),
    };
    setActiveTags((prev) => {
      const next = { ...prev };
      delete next[tag.name];
      return next;
    });
    setInstances((prev) => [...prev, inst]);

    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    setFlash((f) => ({ name: tag.name, n: f.n + 1 }));
    const durSec = Math.max(1, Math.round(end - start));
    showToast({
      color: inst.color,
      title: `${code} (${durSec}s)`,
      detail: timeRange(inst),
      undo: () => removeInstance(inst.uid),
    });
  };

  const handleTagClick = (tag) => {
    if (tag.continuous) {
      if (activeTags[tag.name]) {
        stopContinuousTag(tag);
        return;
      }
      if (!isRunning) {
        setPendingTag(tag);
        return;
      }
      const backdate = retroArmed ? 5 : 0;
      if (retroArmed) setRetroArmed(false);
      startContinuousTag(tag, backdate);
      return;
    }

    const recent = recentTagsRef.current.get(tag.name);
    if (!retroArmed && recent && performance.now() - recent.at < 1000 && instances.includes(recent.inst)) {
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
    const backdate = retroArmed ? 5 : 0;
    if (retroArmed) setRetroArmed(false);
    recordTag(tag, backdate);
  };

  const handleDelete = (inst) => {
    const index = instances.findIndex((i) => i.uid === inst.uid);
    if (editingUid === inst.uid) setEditingUid(null);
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
    setOffsetSign(sign);
    const trimmed = (text || "").trim();
    if (!trimmed) {
      setOffsetError("");
      setVideoOffset(0);
      return;
    }
    const sec = parseDuration(trimmed, 1);
    if (sec === null) {
      setOffsetError("Enter m:ss (e.g. 1:15) or seconds (e.g. 75). Seconds after ':' must be 00–59.");
      return;
    }
    setOffsetError("");
    setVideoOffset(sign * sec);
  };

  const archived = archive.find((e) => e.id === matchId);
  const archiveChanges = summarizeArchiveChanges(archived, { instances, teamA, teamB, videoOffset });

  const saveToArchiveNow = () => {
    const match = { id: matchId, createdAt, instances, teamA, teamB, accumulatedMs: getElapsedMs(), videoOffset };
    if (archiveMatch(match)) {
      setExportStatus({
        archiveFailed: false,
        title: archived ? "XML downloaded · Archive updated" : "XML downloaded · Saved to archive",
        detail: displayTitle({ title: archived?.title, teamA, teamB }),
      });
      return true;
    }
    setExportStatus({
      archiveFailed: true,
      title: "XML downloaded · Could not save to archive",
      detail: "Device storage is full. Delete old matches in the Archive tab, then retry.",
    });
    return false;
  };

  // Exports the XML aligned to the video; a match goes to the archive once its XML has been
  // shared or downloaded, and exporting again updates the archived copy
  const handleDownloadXml = async () => {
    if (offsetError) return;
    const exported = await exportXml(instances, teamA, teamB, undefined, videoOffset);
    if (!exported) return;
    saveToArchiveNow();
  };

  // Tag buttons placed on the grid designed in the Tags page
  const buttons = resolveLayout(tagTypes, layout.cols);

  // Desktop keyboard shortcuts (1-9) for fast live tagging without moving focus off the pitch
  const tagClickRef = useRef(handleTagClick);
  tagClickRef.current = handleTagClick;
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || showExport || showClockAdjust || pendingTag) return;
      const el = document.activeElement;
      if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      if (e.key >= "1" && e.key <= "9") {
        const idx = Number(e.key) - 1;
        if (buttons[idx]) {
          e.preventDefault();
          tagClickRef.current(buttons[idx].tag);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [buttons, showExport, showClockAdjust, pendingTag]);

  const newestFirst = [...instances].reverse();
  const visibleLog = showAllLog ? newestFirst : newestFirst.slice(0, LOG_PREVIEW);
  const latestMoment = newestFirst[0];
  const activeContinuousList = Object.values(activeTags);

  return (
    <div>
      <h1 className="sr-only">Match</h1>

      {/* Sticky scoreboard bar */}
      <div
        className="sticky top-0 md:top-14 z-20 bg-ink-950 border-b border-ink-700"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className={`h-[3px] ${pendingTag || isPaused ? "bg-paused" : isRunning ? "bg-live" : "bg-ink-700"}`} />

        {/* Main scoreboard row: swapped in-place when pendingTag needs confirmation so the key grid never shifts */}
        {pendingTag ? (
          <div className="bg-paused/10">
            <div className="max-w-6xl mx-auto px-4 min-h-[80px] md:min-h-[96px] py-1.5 flex flex-col justify-center md:flex-row md:items-center gap-1.5">
              <div role="status" className="flex items-center gap-2 min-w-0 flex-1 text-sm font-semibold text-paused leading-none">
                <span className="shrink-0">{isPaused ? `Paused at ${formatTime(elapsedMs)}` : "Clock not started"}</span>
                <span
                  className="w-2.5 h-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: pendingTag.color, boxShadow: markerEdge(pendingTag.color) }}
                />
                <span className="truncate font-display text-base uppercase text-fg">{pendingTag.name}</span>
              </div>
              <div className="flex flex-wrap gap-1.5 text-sm font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    const backdate = retroArmed ? 5 : 0;
                    const tag = pendingTag;
                    setRetroArmed(false);
                    startTimer();
                    if (tag.continuous) startContinuousTag(tag, backdate);
                    else recordTag(tag, backdate);
                  }}
                  className="flex-auto h-11 px-3 rounded bg-accent text-on-accent font-display font-bold uppercase text-base hover:brightness-105"
                >
                  {pendingTag.continuous
                    ? isPaused
                      ? "Resume & start"
                      : "Start & begin"
                    : isPaused
                    ? "Resume & tag"
                    : "Start & tag"}
                </button>
                {isPaused && !pendingTag.continuous && (
                  <button
                    type="button"
                    onClick={() => {
                      const tag = pendingTag;
                      setPendingTag(null);
                      recordTag(tag, retroArmed ? 5 : 0);
                      setRetroArmed(false);
                    }}
                    className="flex-auto h-11 px-2.5 rounded border border-paused text-paused hover:bg-paused/10"
                  >
                    Tag at {formatTime(elapsedMs)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPendingTag(null)}
                  className="h-11 px-3 rounded border border-ink-600 text-ink-200 hover:bg-ink-800"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto px-4 h-20 md:h-24 flex items-center gap-2 sm:gap-3">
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
              type="button"
              onClick={() => setShowClockAdjust((v) => !v)}
              aria-expanded={showClockAdjust}
              aria-label={`Match clock ${formatTime(elapsedMs)}, tap to adjust`}
              title="Adjust clock"
              className={`h-16 md:h-[72px] px-1 inline-flex items-center gap-1 min-w-0 font-display font-bold tracking-tight leading-none theme-glow rounded hover:bg-ink-800 ${
                elapsedMs >= 100 * 60 * 1000 ? "text-[clamp(30px,calc(36vw-86px),64px)]" : "text-[clamp(36px,calc(42vw-96px),64px)]"
              } md:text-7xl`}
            >
              <span>{formatTime(elapsedMs)}</span>
              <PencilIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-ink-400 self-start mt-2 shrink-0" />
            </button>
            <div className="ml-auto flex gap-2 shrink-0">
              <button
                type="button"
                onClick={handleConfirmResetTimer}
                disabled={elapsedMs === 0}
                aria-label="Reset timer"
                className="w-12 h-12 grid place-items-center rounded border border-ink-600 text-ink-200 hover:bg-ink-800 disabled:opacity-40"
              >
                <ResetIcon className="w-5 h-5" />
              </button>
              {isRunning ? (
                <button
                  type="button"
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
                  type="button"
                  onClick={startTimer}
                  className="h-12 w-[88px] sm:w-32 flex items-center justify-center gap-1 rounded bg-accent text-on-accent font-display font-bold text-lg uppercase tracking-wide hover:brightness-105 active:brightness-95"
                >
                  <PlayIcon className="w-5 h-5" />
                  {isPaused ? "Resume" : "Start"}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Reserved unobstructed feedback & undo strip (never overlays event keys, never shifts layout) */}
        <div className="border-t border-ink-700 bg-ink-900/80">
          <div className="max-w-6xl mx-auto px-4 h-11 flex items-center gap-2" role="status" aria-live="polite">
            {toast ? (
              <div key={toast.id} className="flex-1 min-w-0 flex items-center gap-2.5 motion-safe:animate-toast-in">
                <span
                  className="w-2.5 h-2.5 shrink-0 rounded-[2px]"
                  style={{ backgroundColor: toast.color, boxShadow: markerEdge(toast.color) }}
                />
                <span className="font-display text-base font-bold uppercase truncate">{toast.title}</span>
                <span className="text-xs sm:text-sm text-ink-400 tabular-nums truncate">{toast.detail}</span>
                {toast.undo && (
                  <button
                    type="button"
                    onClick={() => {
                      toast.undo();
                      setToast(null);
                    }}
                    className="ml-auto shrink-0 h-11 px-3 -mr-2 rounded font-display font-bold text-base uppercase tracking-wider text-accent-text hover:bg-ink-800"
                  >
                    {toast.actionLabel || "Undo"}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex-1 min-w-0 text-xs sm:text-sm text-ink-400 truncate">
                  {retroArmed ? (
                    <span className="font-semibold text-accent-text">Next tap tags 5s earlier — tap any event key</span>
                  ) : activeContinuousList.length > 0 ? (
                    <span className="inline-flex items-center gap-1.5 text-fg font-semibold">
                      <span className="w-2 h-2 rounded-full bg-live motion-safe:animate-pulse shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        Recording:{" "}
                        {activeContinuousList
                          .map((a) => `${a.name.toUpperCase()} ${formatTime(Math.max(0, elapsedMs - a.tapAt * 1000))}`)
                          .join(", ")}
                      </span>
                    </span>
                  ) : latestMoment ? (
                    <span>
                      Last:{" "}
                      <strong className="font-semibold text-ink-200">
                        {Math.floor(tapSecond(latestMoment) / 60) + 1}' {latestMoment.code}
                      </strong>{" "}
                      <span className="tabular-nums">({timeRange(latestMoment)})</span>
                    </span>
                  ) : tagTypes.length === 0 ? (
                    "Load starter tags or add your own to begin"
                  ) : isRunning ? (
                    "Tap any key to capture a moment"
                  ) : (
                    "Ready · press Start or tap any key"
                  )}
                </div>
                {tagTypes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRetroArmed((v) => !v)}
                    aria-pressed={retroArmed}
                    title="Tag a moment that happened 5 seconds ago"
                    className={`shrink-0 h-11 px-2.5 rounded font-display font-bold text-sm uppercase tracking-wider transition ${
                      retroArmed
                        ? "bg-accent text-on-accent"
                        : "text-accent-text hover:bg-ink-800"
                    }`}
                  >
                    {retroArmed ? "−5s armed" : "Tag −5s"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={toggleDaylight}
                  aria-label={theme === "daylight" ? "Switch to dark theme" : "Switch to Daylight theme"}
                  title={theme === "daylight" ? "Switch to dark theme" : "Daylight mode (sun glare)"}
                  className="shrink-0 w-11 h-11 -mr-2 grid place-items-center rounded text-ink-200 hover:bg-ink-800"
                >
                  {theme === "daylight" ? <MoonIcon className="w-5 h-5" /> : <SunIcon className="w-5 h-5" />}
                </button>
              </>
            )}
          </div>
        </div>

        {showClockAdjust && (
          <div className="border-t border-ink-700 bg-ink-950">
            <div className="max-w-6xl mx-auto px-4 py-2.5 flex flex-wrap items-center gap-2">
              <span className={sectionTitleClass}>Adjust clock</span>
              <div className="ml-auto sm:ml-0 flex gap-1.5">
                {[-10, -1, 1, 10].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => nudgeClock(d * 1000)}
                    className="h-11 w-11 rounded border border-ink-600 text-sm font-semibold hover:bg-ink-800"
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
                  className="w-24 h-11 px-2 rounded bg-ink-900 border border-ink-600 text-center placeholder-ink-400 focus:outline-none focus:border-accent-text focus:ring-1 focus:ring-accent-text"
                />
                <button
                  type="submit"
                  disabled={parseDuration(clockText, 60) === null}
                  className="h-11 px-3.5 rounded border border-ink-600 font-semibold hover:bg-ink-800 disabled:opacity-40"
                >
                  Set
                </button>
              </form>
              <button
                type="button"
                onClick={() => setShowClockAdjust(false)}
                className="ml-auto h-11 px-3 rounded text-sm font-semibold text-accent-text hover:bg-ink-800"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {restored && (
        <div className="border-b border-ink-700">
          <div className="max-w-6xl mx-auto px-4 min-h-[44px] flex items-center gap-1.5 whitespace-nowrap text-xs sm:text-sm text-ink-400">
            <span>Restored ·</span>
            {(teamA || teamB) && (
              <span className="min-w-0 truncate font-semibold text-ink-200">
                {teamA || "Home"} – {teamB || "Away"}
              </span>
            )}
            <span className="shrink-0">
              {(teamA || teamB) && "· "}
              {instances.length} {instances.length === 1 ? "tag" : "tags"}
            </span>
            <button
              type="button"
              onClick={() => setRestored(false)}
              className="ml-auto shrink-0 h-11 px-2 font-semibold text-accent-text hover:bg-ink-800 rounded"
            >
              Continue
            </button>
            <button
              type="button"
              onClick={handleNewMatch}
              className="shrink-0 h-11 px-2 -mr-2 font-semibold text-live hover:bg-live/10 rounded"
            >
              New match
            </button>
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 py-4 space-y-4">
        {saveFailed && (
          <div role="alert" className="border-y border-live/40 py-3 text-sm text-live">
            Autosave failed (storage full or private mode). Export your XML regularly.
          </div>
        )}

        <div className="space-y-4 lg:space-y-0 lg:grid lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start lg:gap-8">
          {/* Left column: Tag buttons */}
          <div>
            {tagTypes.length === 0 ? (
              <div className="rounded border border-dashed border-ink-600 px-5 py-10 text-center space-y-4">
                <div>
                  <p className="font-display text-2xl font-bold uppercase tracking-[0.03em]">Ready for kickoff</p>
                  <p className="text-sm text-ink-400 mt-1 max-w-md mx-auto">
                    Load a standard football layout to start tagging immediately, or build your own buttons in the Tags tab.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <button type="button" onClick={loadStarterTags} className={buttonClass.primary}>
                    Load starter set (6 tags)
                  </button>
                  {onGoToTags && (
                    <button type="button" onClick={onGoToTags} className={buttonClass.secondary}>
                      Create custom tags
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div
                className={`grid sm:gap-3 auto-rows-[76px] sm:auto-rows-[92px] ${layout.cols >= 6 ? "gap-1" : "gap-2"}`}
                style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}
              >
                {buttons.map((item, idx) => {
                  const { tag: t } = item;
                  const big = item.w >= 2 && item.h >= 2;
                  const color = getTextColor(t.color);
                  const isDense = layout.cols >= 5 && item.w === 1;
                  const activeRec = t.continuous ? activeTags[t.name] : null;
                  const recMs = activeRec ? Math.max(0, elapsedMs - activeRec.tapAt * 1000) : 0;
                  const windowLabel = tagWindowLabel(t, defaults);
                  return (
                    <button
                      key={t.name}
                      type="button"
                      aria-pressed={t.continuous ? !!activeRec : undefined}
                      onClick={() => handleTagClick(t)}
                      className={`relative touch-manipulation select-none min-w-0 rounded-md py-2 flex flex-col-reverse justify-between text-left overflow-hidden focus-visible:outline-offset-[-3px] motion-safe:active:scale-[0.97] motion-safe:transition-transform motion-safe:duration-[80ms] ${
                        layout.cols >= 5 ? "px-1.5 sm:px-2" : "px-2"
                      } ${activeRec ? "outline outline-2 outline-offset-2 outline-live z-[1]" : ""}`}
                      style={{
                        ...gridArea(item),
                        backgroundColor: t.color,
                        color,
                        boxShadow: activeRec
                          ? "inset 0 0 0 2px currentColor"
                          : markerEdge(t.color),
                      }}
                    >
                      <span
                        className={`w-full font-display font-bold uppercase leading-none break-words line-clamp-2 ${
                          big
                            ? "text-[28px] sm:text-4xl"
                            : isDense
                            ? "text-[13px] sm:text-[16px]"
                            : layout.cols >= 4 && hasLongWord(t.name)
                            ? "text-[15px] sm:text-[18px]"
                            : "text-lg"
                        }`}
                      >
                        {t.name}
                      </span>
                      <div className="w-full flex items-center justify-between gap-1">
                        {idx < 9 && (
                          <span className="hidden lg:inline text-[11px] font-bold opacity-65 tabular-nums">{idx + 1}</span>
                        )}
                        {!isDense && (
                          <span className="ml-auto inline-flex items-center gap-1 text-[11px] sm:text-xs font-semibold tabular-nums leading-tight text-right">
                            {activeRec ? (
                              <>
                                <span
                                  className="w-2 h-2 rounded-full bg-current motion-safe:animate-pulse shrink-0"
                                  aria-hidden="true"
                                />
                                <span>REC {formatTime(recMs)}</span>
                              </>
                            ) : (
                              <>
                                {t.continuous && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full border border-current shrink-0"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{windowLabel}</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      {flash.name === t.name && (
                        <span key={flash.n} className="absolute inset-0 rounded-md pointer-events-none motion-safe:animate-flash" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right column on desktop: Match report */}
          <section className="border-t border-ink-700 pt-2 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
            <div className="flex items-center gap-2">
              <h2 className={sectionTitleClass}>Match report</h2>
              <span className="font-display font-bold text-lg">{instances.length}</span>
              <button
                type="button"
                onClick={() => {
                  setExportStatus(null);
                  setShowExport(true);
                }}
                aria-haspopup="dialog"
                className="ml-auto h-11 flex items-center gap-2 px-2 -mr-2 rounded text-accent-text font-display font-semibold uppercase tracking-wider hover:bg-ink-800"
              >
                <DownloadIcon className="w-4 h-4" />
                Export XML
              </button>
            </div>
            {instances.length === 0 ? (
              <p className="text-sm text-ink-400 mt-1">Tap a tag while the clock runs. Moments show up here.</p>
            ) : (
              <>
                <MatchRuler instances={instances} elapsedMs={elapsedMs} />
                <ol className="border-y border-ink-700 divide-y divide-ink-700">
                  {visibleLog.map((inst) => {
                    const isEditing = editingUid === inst.uid;
                    return (
                      <li key={inst.uid} className="py-0.5">
                        <div className="flex items-center gap-2 sm:gap-2.5">
                          <span className="min-w-8 font-display font-bold text-xl">
                            {Math.floor(tapSecond(inst) / 60) + 1}'
                          </span>
                          <span
                            className="w-2.5 h-2.5 shrink-0 rounded-[1px]"
                            style={{ backgroundColor: inst.color, boxShadow: markerEdge(inst.color) }}
                          />
                          <span className="flex-1 min-w-0 flex items-center gap-1.5">
                            <span className="truncate font-display font-bold text-lg uppercase">{inst.code}</span>
                            {inst.continuous && (
                              <span className="shrink-0 px-1 py-0.5 rounded-sm border border-ink-600 text-ink-400 font-display font-semibold text-[10px] uppercase tracking-[0.06em] leading-none">
                                CONT
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => setEditingUid(isEditing ? null : inst.uid)}
                            aria-expanded={isEditing}
                            aria-label={`Adjust timing for ${inst.code} (${timeRange(inst)})`}
                            title="Adjust clip timing"
                            className="h-11 px-1.5 rounded text-xs sm:text-sm text-ink-400 hover:text-fg hover:bg-ink-800 tabular-nums"
                          >
                            {timeRange(inst)}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(inst)}
                            aria-label={`Delete ${inst.code}`}
                            className="w-11 h-11 -mr-2 grid place-items-center rounded text-ink-400 hover:text-live hover:bg-live/10"
                          >
                            <XIcon className="w-4 h-4" />
                          </button>
                        </div>
                        {isEditing && (
                          <div className="pb-2 pl-10 flex flex-wrap items-center gap-1.5">
                            {[-5, -1, 1, 5].map((d) => (
                              <button
                                key={d}
                                type="button"
                                onClick={() => nudgeInstance(inst.uid, d)}
                                className="h-11 px-2.5 rounded border border-ink-600 text-xs font-semibold hover:bg-ink-800 tabular-nums"
                              >
                                {d > 0 ? `+${d}s` : `${d}s`}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => setEditingUid(null)}
                              className="ml-auto h-11 px-2.5 rounded text-xs font-semibold text-accent-text hover:bg-ink-800"
                            >
                              Done
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
                {instances.length > LOG_PREVIEW && (
                  <button
                    type="button"
                    onClick={() => setShowAllLog((v) => !v)}
                    className="h-11 w-full text-sm font-semibold text-accent-text hover:bg-ink-800"
                  >
                    {showAllLog ? "Show less" : `Show all ${instances.length}`}
                  </button>
                )}
              </>
            )}
          </section>
        </div>
      </div>

      {showExport && (
        <MatchExportSheet
          instances={instances}
          teamA={teamA}
          setTeamA={setTeamA}
          teamB={teamB}
          setTeamB={setTeamB}
          videoOffset={videoOffset}
          offsetSign={offsetSign}
          offsetText={offsetText}
          offsetError={offsetError}
          updateOffset={updateOffset}
          onDownload={handleDownloadXml}
          onRetryArchive={saveToArchiveNow}
          exportStatus={exportStatus}
          archived={!!archived}
          archiveChanges={archiveChanges}
          activeContinuousCount={activeContinuousList.length}
          onNewMatch={handleNewMatch}
          onDismiss={() => setShowExport(false)}
        />
      )}
    </div>
  );
};

export default Match;
