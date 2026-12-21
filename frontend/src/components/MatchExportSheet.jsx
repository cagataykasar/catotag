import React, { useLayoutEffect, useRef } from "react";
import { formatTime } from "../lib/tags";
import { alignToVideo, buildFileName } from "../lib/xml";
import { buttonClass, inputClass, sectionTitleClass } from "./ui";
import { DownloadIcon, XIcon } from "./Icons";

const MatchExportSheet = ({
  instances,
  teamA,
  setTeamA,
  teamB,
  setTeamB,
  videoOffset,
  offsetSign,
  offsetText,
  offsetError,
  updateOffset,
  onDownload,
  onRetryArchive,
  exportStatus,
  archived,
  archiveChanges,
  activeContinuousCount = 0,
  onNewMatch,
  onDismiss,
}) => {
  const dialogRef = useRef(null);
  const aligned = alignToVideo(instances, videoOffset);
  const count = aligned.length;
  const dropped = instances.length - count;
  const firstExported = aligned[0];
  const firstOriginal = firstExported
    ? instances.find((i) => i.uid === firstExported.uid) || firstExported
    : null;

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
      onClick={(e) => {
        if (e.target === e.currentTarget) onDismiss();
      }}
      className="mx-auto mt-auto mb-0 md:mb-auto max-h-[95dvh] w-full max-w-none md:max-w-[480px] rounded-t-lg md:rounded-lg bg-ink-900 text-fg backdrop:bg-on-accent/70 overscroll-contain motion-safe:max-md:animate-sheet-in"
    >
      <div className="px-4 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="export-title" className="font-display font-bold text-2xl leading-tight break-words min-w-0 uppercase">
            {teamA.trim() || "Home"} <span className="text-ink-400">vs</span> {teamB.trim() || "Away"}
          </h2>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close"
            className="w-11 h-11 shrink-0 grid place-items-center rounded hover:bg-ink-800"
          >
            <XIcon className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <input
            aria-label="Home team"
            placeholder="Home team"
            value={teamA}
            onChange={(e) => setTeamA(e.target.value)}
            className={inputClass}
          />
          <input
            aria-label="Away team"
            placeholder="Away team"
            value={teamB}
            onChange={(e) => setTeamB(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="border-y border-ink-700 py-4 space-y-2">
          <h3 className={sectionTitleClass}>Video offset</h3>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex-1">Camera started</span>
            <div className="grid grid-cols-2">
              {[
                [1, "before"],
                [-1, "after"],
              ].map(([sign, label]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => updateOffset(offsetText, sign)}
                  aria-pressed={offsetSign === sign}
                  className={`h-11 px-4 border-b-2 hover:bg-ink-800 ${
                    offsetSign === sign ? "border-accent-text text-fg" : "border-ink-700 text-ink-400"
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
              aria-invalid={!!offsetError}
              className={`w-24 h-11 rounded border bg-ink-950 text-center text-base placeholder-ink-400 focus:outline-none focus:ring-1 ${
                offsetError
                  ? "border-live focus:border-live focus:ring-live"
                  : "border-ink-600 focus:border-accent-text focus:ring-accent-text"
              }`}
            />
          </label>
          {offsetError ? (
            <p role="alert" className="text-sm text-live">
              {offsetError}
            </p>
          ) : (
            <p className="text-sm text-ink-400" aria-live="polite">
              {videoOffset === 0
                ? "Leave at 0:00 if you started the clock and the recording together."
                : firstExported
                ? `Clips move ${videoOffset > 0 ? "later" : "earlier"} by ${Math.abs(videoOffset)}s. First exported clip: ${firstExported.code} (${formatTime(firstOriginal.start * 1000)} → ${formatTime(firstExported.start * 1000)} in the video).`
                : instances.length > 0
                ? "All tagged clips end before the recording starts and will be left out."
                : `Clips move ${videoOffset > 0 ? "later" : "earlier"} by ${Math.abs(videoOffset)}s in the exported XML.`}
              {dropped > 0 && count > 0 && (
                <span className="text-paused">
                  {" "}
                  {dropped} {dropped === 1 ? "clip ends" : "clips end"} before the recording starts and will be left out.
                </span>
              )}
            </p>
          )}
        </div>
        <div className="space-y-2.5 text-center">
          {activeContinuousCount > 0 && (
            <p role="status" className="rounded border border-paused/60 bg-paused/10 px-3 py-2 text-xs text-paused text-left">
              {activeContinuousCount} continuous {activeContinuousCount === 1 ? "tag is" : "tags are"} still recording. Stop{" "}
              {activeContinuousCount === 1 ? "it" : "them"} on the Match screen to include{" "}
              {activeContinuousCount === 1 ? "it" : "them"} in the XML.
            </p>
          )}
          <button
            type="button"
            onClick={onDownload}
            disabled={count === 0 || !!offsetError}
            className={`${buttonClass.primary} w-full`}
          >
            <DownloadIcon className="w-5 h-5" />
            Download XML · {count}
          </button>

          {exportStatus && (
            <div
              role={exportStatus.archiveFailed ? "alert" : "status"}
              className={`rounded border px-3 py-2.5 text-left text-sm flex items-center justify-between gap-2 ${
                exportStatus.archiveFailed
                  ? "border-live bg-live/10 text-fg"
                  : "border-ink-600 bg-ink-950 text-fg"
              }`}
            >
              <div className="min-w-0">
                <div className="font-semibold">{exportStatus.title}</div>
                <div className="text-xs text-ink-400 mt-0.5">{exportStatus.detail}</div>
              </div>
              {exportStatus.archiveFailed && onRetryArchive && (
                <button
                  type="button"
                  onClick={onRetryArchive}
                  className="shrink-0 h-11 px-3 rounded border border-live text-xs font-semibold uppercase tracking-wide text-live hover:bg-live/10"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div className="space-y-0.5 pt-0.5">
            <p className="text-xs text-ink-400 break-all">{buildFileName(teamA, teamB)}</p>
            {archived && (
              <p className={`text-xs ${archiveChanges ? "text-paused" : "text-ink-200"}`}>
                {archiveChanges
                  ? `${archiveChanges} since last export. Downloading updates the archive.`
                  : "Up to date in archive."}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onNewMatch}
            className="h-11 px-3 rounded text-sm font-semibold text-live hover:bg-live/10"
          >
            New match
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default MatchExportSheet;
