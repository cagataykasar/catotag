# Feature revisit: design

Branch: `feature_revisit_test`. Status: decided after critique by GPT Astra 6.3 (data, sharing, tag pack) and Gemini Neon (visuals, motion).

## Requested (fixed scope)

1. Show the tagged count of every tag directly on its button.
2. Pause on a single tap. Remove the two-tap pause guard. Signal the state change with a clear visual.
3. Rework the default tag pack.
4. A direct share button in the export sheet (WhatsApp at half-time is the use case).
5. After tagging, offer a star or similar label at the side.
6. Enter a player list before the match and assign players to tags. Only tags marked for it ask for a player.
7. Evaluate what else would help a match analyst.

## Constraints

- The analyst looks at the pitch, not the screen. Capturing the time of an event must never wait for a second input.
- The tag grid never shifts and is never fully covered while the clock runs.
- Mobile first (390 x 844), 44 px minimum targets, WCAG AA in all four themes, `prefers-reduced-motion` respected.
- Offline-first: localStorage is the source of truth. Old saves, archives and cloud copies must keep working.
- The first `<label>` of each XML instance stays as it is today. New information only adds `<label>` elements.
- No new runtime dependencies.

## Decisions

### Data

- Tag: `player` (default false): ask for a player after tagging.
- Squad: storage key `catotag.squad`, `[{ id, number, name, onPitch }]`, one team, synced with the settings. A copy without a `squad` field never deletes the local one.
- Moment: optional `player` (a snapshot), `starred`, `outcome: "good" | "bad"`, `period: 2`. Exported as extra labels `Player`, `Highlight`, `Outcome`, `Half` after the unchanged `Event` label. `Half` appears only when a second half was marked.

### Pause

- One tap pauses. A pause or play plate flashes over the grid for 560 ms and never blocks taps.
- While paused: amber scoreboard and clock, keys that go dark except for a strip of their color, an amber frame, and a strip with the time since the pause.
- "Undo pause" sets the clock as if it had never stopped. It survives a reload and is dropped once the clock is adjusted by hand.
- The start confirmation for a tag tapped while the clock is stopped stays.

### Halves

- "2nd half" is offered in the paused strip after 20 minutes and in the clock panel. It marks later moments; it does not change the clock.

### Keys and feedback strip

- The count replaces the clip window on live keys. Nothing is shown at zero, so tagged keys stand out.
- After a tag the strip offers star, good (+), bad (−) and Undo, 44 px each. The report offers the same later.

### Player picker

- The moment is stored first; the picker only assigns. Docked above the tab bar on phones, top of the right column on desktop. No backdrop, so tagging continues.
- Another tag tap or Skip leaves the moment without a player, and the report shows "Add player".
- If the squad is empty nothing opens; the strip says so once.

### Export

- One primary action: Share where the browser takes files, Download otherwise. Chromium refuses `.xml` in its share sheet, so there the same content goes out as `.txt` with a note to rename it.
- "Share summary" sends counts per tag and per player and the starred moments as text; without a share sheet it copies them.
- Exports can be limited to a half or to starred moments. The archive always keeps the full match.

### Default tag pack

- Twelve point tags in four rows: our attack, our defence, turnovers, set pieces. Also available as a built-in preset for people who already have tags.

## Later

- A separate video offset for the second half, needed when the camera keeps recording through half-time while the clock is paused.
- Opponent squad and a home/away split.
- Notes on a moment.
- Merging tag and squad changes made on two devices instead of asking which version to keep.
