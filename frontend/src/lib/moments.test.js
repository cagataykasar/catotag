import {
  closeTouches,
  countByCode,
  filterMoments,
  labelsChanged,
  matchSummary,
  momentLabels,
  playerStats,
  renameMoment,
  shiftTouches,
  tagStats,
  withPlayerClips,
} from "./moments";

const arda = { id: "a", number: 10, name: "Arda Güler" };
const kenan = { id: "k", number: 11, name: "Kenan Yıldız" };
const inst = (code, tapAt, extra = {}) => ({ uid: tapAt, code, color: "#fff", tapAt, start: tapAt - 5, end: tapAt + 10, ...extra });

const list = [
  inst("SHOT", 65, { player: arda, starred: true, outcome: "good" }),
  inst("SHOT", 700, { player: kenan, outcome: "bad" }),
  inst("SHOT", 900, { player: arda }),
  inst("FOUL", 1000),
];

test("countByCode counts every tagged moment", () => {
  const counts = countByCode(list);
  expect(counts.get("SHOT")).toBe(3);
  expect(counts.get("FOUL")).toBe(1);
  expect(counts.get("GOAL")).toBeUndefined();
});

test("momentLabels lists only the labels a moment has", () => {
  expect(momentLabels(list[0])).toEqual([
    { group: "Player", text: "10 Arda Güler" },
    { group: "Label", text: "Heart" },
    { group: "Label", text: "Smile" },
  ]);
  expect(momentLabels(list[3])).toEqual([]);
  expect(momentLabels(inst("A", 1, { period: 2 }), true)).toEqual([{ group: "Half", text: "2nd half" }]);
});

test("tagStats keeps the order of the first tag and splits outcomes", () => {
  expect(tagStats(list)).toEqual([
    { code: "SHOT", color: "#fff", total: 3, good: 1, bad: 1, starred: 1 },
    { code: "FOUL", color: "#fff", total: 1, good: 0, bad: 0, starred: 0 },
  ]);
});

test("playerStats groups by player, most involved first", () => {
  expect(playerStats(list)).toEqual([
    { player: arda, total: 2, ballSec: 0, codes: [["SHOT", 2]] },
    { player: kenan, total: 1, ballSec: 0, codes: [["SHOT", 1]] },
  ]);
});

test("matchSummary is a short chat message", () => {
  expect(matchSummary({ instances: list, teamA: "Türkiye", teamB: " ", elapsedMs: 45 * 60000 })).toBe(
    [
      "Türkiye vs Away · 45:00",
      "",
      "SHOT 3 (1 good, 1 bad)",
      "FOUL 1",
      "",
      "Players",
      "10 Arda Güler: SHOT 2",
      "11 Kenan Yıldız: SHOT 1",
      "",
      "Key moments",
      "★ 2' SHOT, 10 Arda Güler",
    ].join("\n")
  );
});

test("matchSummary leaves out empty sections", () => {
  expect(matchSummary({ instances: [list[3]], teamA: "", teamB: "", elapsedMs: 0 })).toBe("Match · 00:00\n\nFOUL 1");
});

test("labelsChanged notices label edits but not missing fields in old saves", () => {
  expect(labelsChanged(inst("A", 1), inst("A", 1, { starred: false, outcome: null, player: null }))).toBe(false);
  expect(labelsChanged(inst("A", 1), inst("A", 1, { starred: true }))).toBe(true);
  expect(labelsChanged(inst("A", 1, { player: arda }), inst("A", 1, { player: kenan }))).toBe(true);
});

test("filterMoments selects by half and star; moments from older versions count as first half", () => {
  const all = [inst("A", 1), inst("B", 2, { period: 1, starred: true }), inst("C", 3, { period: 2, starred: true })];
  const codes = (filter) => filterMoments(all, filter).map((i) => i.code).join("");
  expect(codes()).toBe("ABC");
  expect(codes({ half: 1 })).toBe("AB");
  expect(codes({ half: 2, starredOnly: true })).toBe("C");
});

test("closeTouches gives the ball to a player until the next tap or the stop", () => {
  const taps = [{ player: arda, at: 10 }, { player: kenan, at: 14.5 }, { player: arda, at: 20 }];
  expect(closeTouches(taps, 23)).toEqual([
    { player: arda, start: 10, end: 14.5 },
    { player: kenan, start: 14.5, end: 20 },
    { player: arda, start: 20, end: 23 },
  ]);
  expect(closeTouches(undefined, 23)).toEqual([]);
});

test("closeTouches drops stretches without length and survives a clock set back", () => {
  expect(closeTouches([{ player: arda, at: 10 }, { player: kenan, at: 10 }], 12)).toEqual([{ player: kenan, start: 10, end: 12 }]);
  expect(closeTouches([{ player: arda, at: 10 }, { player: kenan, at: 5 }], 12)).toEqual([{ player: kenan, start: 5, end: 12 }]);
});

test("shiftTouches moves with the clip and cuts at zero", () => {
  const touches = [{ player: arda, start: 1, end: 3 }, { player: kenan, start: 3, end: 8 }];
  expect(shiftTouches(touches, -4)).toEqual([{ player: kenan, start: 0, end: 4 }]);
});

test("touches count each player once per moment and add up the time on the ball", () => {
  const touches = closeTouches([{ player: arda, at: 65 }, { player: kenan, at: 69 }, { player: arda, at: 72 }], 75);
  const buildUp = inst("BUILD-UP", 65, { continuous: true, touches });
  expect(playerStats([buildUp])).toEqual([
    { player: arda, total: 1, ballSec: 7, codes: [["BUILD-UP", 1]] },
    { player: kenan, total: 1, ballSec: 3, codes: [["BUILD-UP", 1]] },
  ]);
  expect(momentLabels(buildUp).map((l) => `${l.group}: ${l.text}`)).toEqual([
    "Player: 10 Arda Güler",
    "Player: 11 Kenan Yıldız",
  ]);
  expect(matchSummary({ instances: [buildUp], elapsedMs: 0 })).toContain("10 Arda Güler: BUILD-UP 1 (7s on the ball)");
});

test("players added by hand join those tapped on the ball, each once", () => {
  const touches = closeTouches([{ player: arda, at: 65 }], 75);
  const moment = inst("BUILD-UP", 65, { touches, players: [kenan, arda] });
  expect(momentLabels(moment).map((l) => l.text).sort()).toEqual(["10 Arda Güler", "11 Kenan Yıldız"]);
  expect(labelsChanged(moment, { ...moment, players: [] })).toBe(true);
});

test("a tap without a player ends the spell and leaves the ball with nobody", () => {
  const taps = [{ player: arda, at: 10 }, { player: null, at: 13 }, { player: arda, at: 20 }];
  expect(closeTouches(taps, 23)).toEqual([
    { player: arda, start: 10, end: 13 },
    { player: arda, start: 20, end: 23 },
  ]);
  expect(closeTouches(taps.slice(0, 2), 23)).toEqual([{ player: arda, start: 10, end: 13 }]);
});

test("withPlayerClips puts all spells of a player under one code and merges doubles", () => {
  const spell = (player, start, end) => ({ player, start, end });
  const moments = [
    inst("BUILD-UP", 10, { touches: [spell(arda, 10, 13), spell(kenan, 13, 15)] }),
    inst("PRESS", 11, { touches: [spell(arda, 11, 14)] }),
    inst("BUILD-UP", 50, { touches: [spell(arda, 50, 52)] }),
    inst("FOUL", 60),
  ];
  const result = withPlayerClips(moments);
  expect(result.slice(0, 4)).toEqual(moments);
  expect(result.slice(4).map((c) => [c.code, c.start, c.end])).toEqual([
    ["10 Arda Güler", 10, 14],
    ["10 Arda Güler", 50, 52],
    ["11 Kenan Yıldız", 13, 15],
  ]);
});

test("renameMoment changes the code and the exported event label together", () => {
  const renamed = renameMoment(inst("SHOT", 65, { starred: true }), "Header");
  expect(renamed).toMatchObject({ code: "HEADER", tagName: "Header", label: { group: "Event", text: "HEADER" }, starred: true, start: 60 });
});

test("star, good and bad can all be set on one moment", () => {
  const moment = inst("SHOT", 65, { starred: true, outcome: "both" });
  expect(momentLabels(moment).map((l) => l.text)).toEqual(["Heart", "Smile", "Frown"]);
  expect(tagStats([moment])[0]).toMatchObject({ total: 1, good: 1, bad: 1, starred: 1 });
});
