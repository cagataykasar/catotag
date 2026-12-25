import { withPlayerClips } from "./moments";
import { generateXmlFromInstances, shareFormat, shareText, shareXml } from "./xml";

const goal = { uid: 1, code: "GOAL", start: 10, end: 20, label: { group: "Event", text: "GOAL" } };
const parse = (xml) => new DOMParser().parseFromString(xml, "application/xml");
const labels = (xml) =>
  [...parse(xml).querySelectorAll("label")].map((l) => [l.querySelector("group").textContent, l.querySelector("text").textContent]);

const setNavigator = (props) =>
  Object.entries(props).forEach(([key, value]) => Object.defineProperty(navigator, key, { value, configurable: true }));

const setTouch = (matches) => {
  window.matchMedia = () => ({ matches });
};

beforeEach(() => setTouch(true));
afterEach(() => setNavigator({ share: undefined, canShare: undefined, userAgentData: undefined, clipboard: undefined }));

test("a moment without extra labels exports exactly one event label", () => {
  expect(labels(generateXmlFromInstances([goal]))).toEqual([["Event", "GOAL"]]);
});

test("extra labels follow the event label and are escaped", () => {
  const xml = generateXmlFromInstances([
    { ...goal, player: { id: "a", number: 10, name: "O'Neil <b> & Co" }, starred: true, outcome: "bad", period: 2 },
  ]);
  expect(parse(xml).querySelector("parsererror")).toBeNull();
  expect(labels(xml)).toEqual([
    ["Event", "GOAL"],
    ["Player", "10 O'Neil <b> & Co"],
    ["Highlight", "Starred"],
    ["Outcome", "Bad"],
    ["Half", "2nd half"],
  ]);
});

test("Chromium gets a .txt file, other browsers .xml", async () => {
  const share = jest.fn().mockResolvedValue();
  setNavigator({ share, canShare: () => true, userAgentData: { brands: [{ brand: "Chromium" }] } });
  expect(shareFormat()).toBe("txt");
  expect(await shareXml([goal], "A", "B")).toBe("shared");
  expect(share.mock.calls[0][0].files[0].name).toMatch(/^A_vs_B_.*\.txt$/);

  setNavigator({ userAgentData: undefined });
  expect(shareFormat()).toBe("xml");
  await shareXml([goal], "A", "B");
  expect(share.mock.calls[1][0].files[0].name).toMatch(/\.xml$/);
});

test("a computer with Chromium downloads instead of sharing a .txt", () => {
  setTouch(false);
  setNavigator({ share: jest.fn(), canShare: () => true, userAgentData: { brands: [{ brand: "Chromium" }] } });
  expect(shareFormat()).toBeNull();
});

test("no file sharing means no share format", () => {
  expect(shareFormat()).toBeNull();
  setNavigator({ share: jest.fn(), canShare: () => false });
  expect(shareFormat()).toBeNull();
});

test("closing the share sheet is not a failure, and text falls back to the clipboard", async () => {
  setNavigator({ share: jest.fn().mockRejectedValue(Object.assign(new Error(), { name: "AbortError" })) });
  expect(await shareText("x")).toBe("cancelled");
  const writeText = jest.fn().mockResolvedValue();
  setNavigator({ share: undefined, clipboard: { writeText } });
  expect(await shareText("x")).toBe("copied");
  expect(writeText).toHaveBeenCalledWith("x");
  setNavigator({ clipboard: undefined });
  expect(await shareText("x")).toBe("failed");
});

test("a first-half export of a match with two halves still names the half", () => {
  expect(labels(generateXmlFromInstances([goal], 0, true))).toEqual([["Event", "GOAL"], ["Half", "1st half"]]);
});

test("a moment with ball possession names each player once, without times", () => {
  const player = { id: "a", number: 10, name: "Arda" };
  const touches = [{ player, start: 12, end: 15 }, { player, start: 16, end: 18 }];
  expect(labels(generateXmlFromInstances([{ ...goal, touches }]))).toEqual([["Event", "GOAL"], ["Player", "10 Arda"]]);
});

test("player clips are coded with the player as written, in video time", () => {
  const player = { id: "y", number: 8, name: "Yiğit" };
  const xml = generateXmlFromInstances(withPlayerClips([{ ...goal, touches: [{ player, start: 12, end: 15 }], starred: true }]), 60);
  const clip = parse(xml).querySelectorAll("instance")[1];
  expect(["code", "start", "end"].map((tag) => clip.querySelector(tag).textContent)).toEqual(["8 Yiğit", "72.000", "75.000"]);
  expect([...clip.querySelectorAll("label text")].map((t) => t.textContent)).toEqual(["8 Yiğit", "8 Yiğit"]);
});
