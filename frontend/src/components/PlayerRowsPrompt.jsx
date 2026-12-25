import React from "react";
import { withPlayerClips } from "../lib/moments";
import { buttonClass } from "./ui";

// Asked before a stored match with ball possession is exported. The export runs directly in the
// tap on the answer, as browsers open the share sheet only then.
const PlayerRowsPrompt = ({ instances, onExport, onCancel }) => (
  <div
    role="group"
    aria-label="Player rows in the XML"
    className="basis-full w-full rounded border border-ink-600 bg-ink-900 px-3 py-2.5 space-y-2"
  >
    <p role="status" className="text-sm">
      <strong className="font-semibold">Add player rows?</strong>{" "}
      <span className="text-ink-400">One timeline row per player, with a clip for each spell on the ball.</span>
    </p>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={() => onExport(withPlayerClips(instances))} className={buttonClass.secondary}>
        With player rows
      </button>
      <button type="button" onClick={() => onExport(instances)} className={buttonClass.secondary}>
        Without
      </button>
      <button type="button" onClick={onCancel} className="h-11 px-3 rounded text-sm font-semibold text-ink-400 hover:bg-ink-800">
        Cancel
      </button>
    </div>
  </div>
);

export default PlayerRowsPrompt;
