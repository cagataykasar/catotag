import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { hasSecondHalf } from "../lib/moments";
import { formatTime } from "../lib/tags";
import { alignToVideo, buildFileName } from "../lib/xml";
import { buttonClass, inputClass, sectionTitleClass } from "./ui";
import { DownloadIcon, ShareIcon, StarIcon, XIcon } from "./Icons";

const HALF_OPTIONS = [
  [0, "All"],
  [1, "1st half"],
  [2, "2nd half"],
];

const MatchExportSheet = ({
  instances,
  moments,
  filter = { half: 0, starredOnly: false },
  setFilter,
  hasHalves: hasHalvesProp,
  ballClips = false,
  setBallClips,
  teamA,
  setTeamA,
  teamB,
  setTeamB,
  videoOffset,
  offsetSign,
  offsetText,
  offsetError,
  updateOffset,
  shareFormat = null,
  onShare,
  onDownload,
  onShareSummary,
  canShareText = false,
  onRetryArchive,
  exportStatus,
  archived,
  archiveChanges,
  activeContinuousCount = 0,
  onNewMatch,
  onDismiss,
}) => {
  const dialogRef = useRef(null);
  const [offsetOpen, setOffsetOpen] = useState(() => videoOffset !== 0 || Boolean(offsetError));

  // Auto-open offset controls when a non-zero offset or parse error is active
  useEffect(() => {
    if (videoOffset !== 0 || offsetError) setOffsetOpen(true);
  }, [videoOffset, offsetError]);

  const sourceMoments = moments ?? instances;
  const aligned = alignToVideo(sourceMoments, videoOffset);
  const count = aligned.length;
  const dropped = sourceMoments.length - count;
  const firstExported = aligned[0];
  const firstOriginal = firstExported
    ? sourceMoments.find((i) => i.uid === firstExported.uid) || firstExported
    : null;

  // Tags whose spells on the ball can become clips of their own
  const ballCodes = [...new Set(sourceMoments.filter((i) => i.touches?.length).map((i) => i.code))];

  const hasHalves = hasHalvesProp ?? hasSecondHalf(instances);
  const starredCount = instances.filter((i) => i.starred).length;
  const showFilterRow = Boolean(setFilter) && (hasHalves || starredCount > 0 || filter.starredOnly || filter.half > 0);
  const isFiltered = Boolean(filter.half) || Boolean(filter.starredOnly);

  const filterDescription = [
    filter.half === 1 ? "1st half" : filter.half === 2 ? "2nd half" : "",
    filter.starredOnly ? "key moments only" : "",
  ]
    .filter(Boolean)
    .join(", ");

  const offsetSummary =
    videoOffset === 0
      ? "0:00"
      : `${videoOffset > 0 ? "before" : "after"} ${formatTime(Math.abs(videoOffset) * 1000)}`;

  const summaryLabel = canShareText ? "Share summary" : "Copy summary";
  const canExportXml = count > 0 && !offsetError;
  const canSummary = sourceMoments.length > 0;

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

        {showFilterRow && (
          <div className="border-t border-ink-700 pt-3 space-y-2">
            <h3 className={sectionTitleClass}>Include</h3>
            <div className="flex flex-wrap items-center gap-2">
              {hasHalves && (
                <div className="inline-grid grid-cols-3 rounded border border-ink-600 overflow-hidden">
                  {HALF_OPTIONS.map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={filter.half === value}
                      onClick={() => setFilter((prev) => ({ ...prev, half: value }))}
                      className={`h-11 px-2.5 text-xs min-[360px]:text-sm font-semibold transition border-r border-ink-600 last:border-r-0 ${
                        filter.half === value
                          ? "bg-accent text-on-accent"
                          : "bg-ink-950 text-ink-200 hover:bg-ink-800"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
              {(starredCount > 0 || filter.starredOnly) && (
                <button
                  type="button"
                  aria-pressed={Boolean(filter.starredOnly)}
                  onClick={() => setFilter((prev) => ({ ...prev, starredOnly: !prev.starredOnly }))}
                  className={`h-11 px-3 rounded border inline-flex items-center gap-1.5 text-xs min-[360px]:text-sm font-semibold transition ${
                    filter.starredOnly
                      ? "border-accent-text bg-accent/15 text-accent-text"
                      : "border-ink-600 bg-ink-950 text-ink-200 hover:bg-ink-800"
                  }`}
                >
                  <StarIcon filled={Boolean(filter.starredOnly)} className="w-4 h-4 shrink-0" />
                  <span>Key moments only · {starredCount}</span>
                </button>
              )}
            </div>
            {isFiltered && (
              <p role="status" className="text-xs text-ink-400">
                Filtered to {sourceMoments.length} of {instances.length} moments ({filterDescription}). Archive keeps the full match.
              </p>
            )}
          </div>
        )}

        {setBallClips && ballCodes.length > 0 && (
          <button
            type="button"
            role="switch"
            aria-checked={ballClips}
            aria-label="Ball possession clips"
            aria-describedby="ball-clips-hint"
            onClick={() => setBallClips(!ballClips)}
            className={`w-full min-h-[44px] flex items-center gap-3 px-3 py-2 rounded border text-left transition ${
              ballClips ? "border-accent-text bg-accent/15" : "border-ink-600 bg-ink-950 hover:bg-ink-800"
            }`}
          >
            <span className="flex-1 min-w-0">
              <span className="block font-display font-bold text-base uppercase tracking-[0.04em] leading-tight">
                Ball possession clips
              </span>
              <span id="ball-clips-hint" className="block text-xs text-ink-400 leading-tight mt-0.5 break-words">
                One short clip per player on the ball, together in {ballCodes.map((c) => `“${c} ON BALL”`).join(", ")}.
              </span>
            </span>
            <span className={`shrink-0 font-display font-bold text-base uppercase ${ballClips ? "text-accent-text" : "text-ink-400"}`}>
              {ballClips ? "On" : "Off"}
            </span>
          </button>
        )}

        <div className="border-y border-ink-700 py-1.5">
          <button
            type="button"
            onClick={() => setOffsetOpen((v) => !v)}
            aria-expanded={offsetOpen}
            className="w-full h-11 flex items-center justify-between gap-2 text-left rounded px-1 -mx-1 hover:bg-ink-800"
          >
            <span className="flex items-center gap-2 min-w-0">
              <span className={sectionTitleClass}>Video offset</span>
              <span className="text-sm font-semibold text-fg tabular-nums truncate">{offsetSummary}</span>
            </span>
            <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-accent-text">
              {offsetOpen ? "Hide" : "Edit"}
            </span>
          </button>

          {offsetOpen && (
            <div className="pt-2 pb-2.5 space-y-2">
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
                    : sourceMoments.length > 0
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

          {shareFormat ? (
            <>
              <button
                type="button"
                onClick={onShare}
                disabled={!canExportXml}
                className={`${buttonClass.primary} w-full`}
              >
                <ShareIcon className="w-5 h-5" />
                {shareFormat === "txt" ? `Share as .txt · ${count}` : `Share XML · ${count}`}
              </button>
              {shareFormat === "txt" && (
                <p className="text-xs text-ink-400 text-left">
                  This browser cannot share .xml files; rename .txt to .xml before importing, or download and attach the file.
                </p>
              )}
              <div className={`grid gap-2 ${onShareSummary ? "grid-cols-2" : "grid-cols-1"}`}>
                <button
                  type="button"
                  onClick={onDownload}
                  disabled={!canExportXml}
                  className={`${buttonClass.secondary} w-full px-2 text-xs min-[360px]:text-sm whitespace-nowrap`}
                >
                  <DownloadIcon className="w-4 h-4 shrink-0" />
                  Download XML
                </button>
                {onShareSummary && (
                  <button
                    type="button"
                    onClick={onShareSummary}
                    disabled={!canSummary}
                    className={`${buttonClass.secondary} w-full px-2 text-xs min-[360px]:text-sm whitespace-nowrap`}
                  >
                    {summaryLabel}
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onDownload}
                disabled={!canExportXml}
                className={`${buttonClass.primary} w-full`}
              >
                <DownloadIcon className="w-5 h-5" />
                Download XML · {count}
              </button>
              {onShareSummary && (
                <button
                  type="button"
                  onClick={onShareSummary}
                  disabled={!canSummary}
                  className={`${buttonClass.secondary} w-full`}
                >
                  {summaryLabel}
                </button>
              )}
            </>
          )}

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
                  ? `${archiveChanges} since last export. Exporting updates the archive.`
                  : "Up to date in archive."}
              </p>
            )}
          </div>
          <div className="border-t border-ink-700 pt-2">
            <button
              type="button"
              onClick={onNewMatch}
              className="h-11 px-3 rounded text-sm font-semibold text-live hover:bg-live/10"
            >
              New match
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
};

export default MatchExportSheet;
