import { cleanNumber, mergeSquad, normalizeSquad, parseSquadText, playerKeyText, playerLabel, shortPlayerLabel, sortPlayers } from "./squad";

const pick = (list) => list.map(({ number, name }) => [number, name]);

describe("parseSquadText", () => {
  test("reads one player per line in the usual notations", () => {
    const text = "1 Uğurcan Çakır\n10. Arda Güler\n#7 Kerem\n5- Hakan\n11\tKenan Yıldız\nMerih Demiral 3\n• 22 Kaan Ayhan";
    expect(pick(parseSquadText(text))).toEqual([
      [1, "Uğurcan Çakır"],
      [10, "Arda Güler"],
      [7, "Kerem"],
      [5, "Hakan"],
      [11, "Kenan Yıldız"],
      [3, "Merih Demiral"],
      [22, "Kaan Ayhan"],
    ]);
  });

  test("splits a comma separated line only when every part is a player with a number", () => {
    expect(pick(parseSquadText("1 Uğurcan, 2 Zeki; 4 Çağlar"))).toEqual([[1, "Uğurcan"], [2, "Zeki"], [4, "Çağlar"]]);
    expect(pick(parseSquadText("10, Arda Güler"))).toEqual([[10, "Arda Güler"]]);
  });

  test("keeps players without a number and numbers without a name, skips headings and blank lines", () => {
    expect(pick(parseSquadText("İlk 11:\n\n  Arda  \n23\n"))).toEqual([[null, "Arda"], [23, ""]]);
  });
});

describe("normalizeSquad", () => {
  test("drops broken entries and repairs fields", () => {
    const list = normalizeSquad([null, {}, { id: "a", number: "9", name: "  Icardi " }, { id: "b", number: 1000, name: "X" }]);
    expect(list).toEqual([
      { id: "a", number: 9, name: "Icardi", onPitch: false },
      { id: "b", number: null, name: "X", onPitch: false },
    ]);
    expect(normalizeSquad("nope")).toEqual([]);
  });

  test("gives entries without an id, or with a repeated one, a unique id", () => {
    const ids = normalizeSquad([{ name: "A" }, { id: "x", name: "B" }, { id: "x", name: "C" }]).map((p) => p.id);
    expect(new Set(ids).size).toBe(3);
  });
});

describe("mergeSquad", () => {
  test("puts the first eleven on the pitch and the rest on the bench", () => {
    const text = Array.from({ length: 13 }, (_, i) => `${i + 1} P${i + 1}`).join("\n");
    const { players, added } = mergeSquad([], parseSquadText(text));
    expect(added).toBe(13);
    expect(players.filter((p) => p.onPitch).map((p) => p.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  test("updates a player with the same number instead of adding a duplicate", () => {
    const squad = normalizeSquad([{ id: "a", number: 10, name: "Arda", onPitch: false }]);
    const { players, added, updated } = mergeSquad(squad, parseSquadText("10 Arda Güler\n10 Arda Güler"));
    expect(players).toEqual([{ id: "a", number: 10, name: "Arda Güler", onPitch: false }]);
    expect([added, updated]).toEqual([0, 1]);
  });

  test("matches a player without a number by name, ignoring case and accents", () => {
    const squad = normalizeSquad([{ id: "a", number: null, name: "Arda Güler", onPitch: true }]);
    expect(mergeSquad(squad, parseSquadText("10 ARDA GULER")).players).toEqual([
      { id: "a", number: 10, name: "ARDA GULER", onPitch: true },
    ]);
  });
});

test("sortPlayers orders by number with unnumbered players last", () => {
  const list = [{ number: null, name: "B" }, { number: 10, name: "X" }, { number: null, name: "A" }, { number: 2, name: "Y" }];
  expect(sortPlayers(list).map((p) => p.name)).toEqual(["Y", "X", "A", "B"]);
});

test("labels fall back to whatever is known about the player", () => {
  expect(playerLabel({ number: 10, name: "Arda Güler" })).toBe("10 Arda Güler");
  expect(playerLabel({ number: null, name: "Arda" })).toBe("Arda");
  expect(playerLabel({ number: 10, name: "" })).toBe("10");
  expect(playerLabel(null)).toBe("");
  expect(shortPlayerLabel({ number: 10, name: "Arda Güler" })).toBe("10 Güler");
  expect(playerKeyText({ number: 10, name: "Arda Güler" })).toEqual({ big: "10", small: "Güler" });
  expect(playerKeyText({ number: null, name: "Arda Güler" })).toEqual({ big: "AG", small: "Güler" });
});

test("cleanNumber treats blank text as no number and keeps 0", () => {
  expect([" ", "", null, undefined, "x", 1.5, 1000].map(cleanNumber)).toEqual(Array(7).fill(null));
  expect([0, "0", "07"].map(cleanNumber)).toEqual([0, 0, 7]);
});
