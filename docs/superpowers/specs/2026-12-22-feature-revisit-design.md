# Feature revisit: design

Branch: `feature_revisit_test`. Status: draft 1, open for critique.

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

## Draft decisions

### Data

- Tag: new boolean `player` (default false): "ask for a player after tagging".
- Squad: new storage key `catotag.squad`, `[{ id, number, name, onPitch }]`, one team. Synced with the settings.
- Instance: new optional fields `player: { id, number, name } | null` (a snapshot), `starred: boolean`, `outcome: "good" | "bad" | null`.

### Pause

- One tap pauses immediately.
- A large pause glyph flashes over the tag grid for about 600 ms (play glyph on resume), without blocking taps.
- While paused the state stays obvious: amber scoreboard, amber frame around a dimmed grid, and a counter of how long the clock has been stopped.
- "Undo pause" restores the clock as if it had never stopped, which replaces the safety of the old guard.

### Tag feedback strip

- After a tag, the 44 px strip under the scoreboard shows the tag, a star, good and bad toggles, and Undo.
- The same labels can be edited later in the match report.

### Player picker

- The moment is stored first; the picker opens afterwards and only assigns the player.
- Non-modal panel docked at the bottom, with large shirt-number buttons. Players on the pitch first, bench behind a toggle.
- Tapping another tag, or Skip, leaves the moment without a player. It can be assigned later in the report.

### Squad page

- Fifth tab "Squad". Paste a list ("10 Arda Guler", one per line) or add players one by one, and mark the starting eleven.

### Share

- Share and Download are separate buttons. Share uses the system share sheet where the browser accepts the file.
- Share summary: a short text with counts per tag and per player, for a chat message.

### Default tag pack

- About 12 tags in 3 columns covering attack, defence, transitions and set pieces.
