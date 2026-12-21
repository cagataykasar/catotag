import React, { useLayoutEffect, useRef } from "react";
import { formatTime } from "../lib/tags";
import { alignToVideo, buildFileName } from "../lib/xml";
import { buttonClass, inputClass, sectionTitleClass } from "./ui";
import { DownloadIcon, XIcon } from "./Icons";

const MatchExportSheet = ({
  instances, teamA, setTeamA, teamB, setTeamB, videoOffset, offsetText, updateOffset, onDownload, archived, onNewMatch, onDismiss,
}) => {
  const dialogRef = useRef(null);
  // Keep "after" selected even when the user chooses it before entering the duration.
  const offsetSign = videoOffset < 0 || Object.is(videoOffset, -0) ? -1 : 1;
  const count = alignToVideo(instances, videoOffset).length;
  const dropped = instances.length - count;
  const firstClip = instances[0];

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      root.style.overflow = overflow;
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="export-title"
      onCancel={onDismiss}
      onClick={(e) => { if (e.target === e.currentTarget) onDismiss(); }}
      className="mx-auto mt-auto mb-0 md:mb-auto max-h-[95dvh] w-full max-w-none md:max-w-[480px] rounded-t-lg md:rounded-lg bg-ink-900 text-fg backdrop:bg-on-accent/70 overscroll-contain motion-safe:max-md:animate-sheet-in"
    >
      <div className="px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="export-title" className="font-display font-bold text-2xl leading-tight break-words min-w-0 uppercase">
            {teamA.trim() || "Home"} <span className="text-ink-400">vs</span> {teamB.trim() || "Away"}
          </h2>
          <button onClick={onDismiss} aria-label="Close" className="w-11 h-11 shrink-0 grid place-items-center rounded hover:bg-ink-800">
            <XIcon className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <input aria-label="Home team" placeholder="Home team" value={teamA} onChange={(e) => setTeamA(e.target.value)} className={inputClass} />
          <input aria-label="Away team" placeholder="Away team" value={teamB} onChange={(e) => setTeamB(e.target.value)} className={inputClass} />
        </div>
        <div className="border-y border-ink-700 py-4 space-y-2">
          <h3 className={sectionTitleClass}>Video offset</h3>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex-1">Camera started</span>
            <div className="grid grid-cols-2">
              {[[1, "before"], [-1, "after"]].map(([sign, label]) => (
                <button
                  key={label}
                  onClick={() => updateOffset(offsetText, sign)}
                  aria-pressed={offsetSign === sign}
                  className={`h-11 px-4 border-b-2 hover:bg-ink-800 ${
                    offsetSign === sign ? "border-accent text-fg" : "border-ink-700 text-ink-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center justify-between gap-2 text-sm font-semibold">
            the clock by
            <input
              value={offsetText}
              onChange={(e) => updateOffset(e.target.value, offsetSign)}
              placeholder="0:00"
              inputMode="numeric"
              aria-label="Video offset (m:ss or seconds)"
              className="w-24 h-11 rounded border border-ink-600 bg-ink-950 text-center text-base placeholder-ink-400 focus:outline-none focus:border-accent"
            />
          </label>
          <p className="text-sm text-ink-400" aria-live="polite">
            {videoOffset === 0
              ? "Leave at 0:00 if you started the clock and the recording together."
              : firstClip
              ? `Clips move ${videoOffset > 0 ? "later" : "earlier"} by ${Math.abs(videoOffset)}s. First clip ${formatTime(firstClip.start * 1000)} → ${formatTime(Math.max(0, firstClip.start + videoOffset) * 1000)} in the video.`
              : `Clips move ${videoOffset > 0 ? "later" : "earlier"} by ${Math.abs(videoOffset)}s in the exported XML.`}
            {dropped > 0 && (
              <span className="text-paused"> {dropped} {dropped === 1 ? "clip ends" : "clips end"} before the recording starts and will be left out.</span>
            )}
          </p>
        </div>
        <div className="text-center">
          <button
            onClick={onDownload}
            disabled={count === 0}
            className={`${buttonClass.primary} w-full`}
          >
            <DownloadIcon className="w-5 h-5" />
            Download XML · {count}
          </button>
          <p className="text-xs text-ink-400 break-all my-2">
            {buildFileName(teamA, teamB)}
            {archived && <span className="text-ink-200"> · In archive. Exporting again updates it.</span>}
          </p>
          <button onClick={onNewMatch} className="h-11 px-3 rounded text-sm font-semibold text-live hover:bg-live/10">
            New match
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default MatchExportSheet;
