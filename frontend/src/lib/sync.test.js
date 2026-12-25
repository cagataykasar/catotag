import { api } from "./api";
import { readArchive, writeArchive } from "./archive";
import { SQUAD_KEY } from "./squad";
import { createEngine, MATCH_KEY } from "./sync";
import { TAGS_KEY } from "./tags";
import { readStored, writeStored } from "./useStoredState";

jest.mock("./api");

const META_KEY = "catotag.syncMeta";
const squad = [{ id: "p1", number: 10, name: "Arda", onPitch: true }];
const legacy = { tags: ["Goal"], layout: null, defaults: null, presets: null };
const meta = () => readStored(META_KEY, {});
let settings, engine, report, stop;

beforeEach(() => {
  localStorage.clear();
  jest.spyOn(window, "confirm").mockReturnValue(true);
  settings = null;
  api.mockImplementation(async (path, { method, body } = {}) => {
    if (path === "/sync/matches") return [];
    if (path !== "/sync/settings") throw new Error(path);
    if (method === "PUT") settings = { data: body.data, version: body.base_version + 1 };
    return settings;
  });
  report = jest.fn();
  engine = createEngine(report);
  stop = engine.start();
});

afterEach(() => {
  stop();
  jest.restoreAllMocks();
});

test("a squad alone uploads on first sign-in and subsequent edits", async () => {
  writeStored(SQUAD_KEY, squad);
  await engine.setUser("coach");
  expect(settings?.data.squad).toEqual(squad);
  writeStored(SQUAD_KEY, []);
  await engine.syncAll();
  expect(settings.data.squad).toEqual([]);
  expect(window.confirm).not.toHaveBeenCalled();
});

test("a squad-only account restores to an empty device", async () => {
  settings = { data: { squad }, version: 1 };
  await engine.setUser("coach");
  expect(readStored(SQUAD_KEY)).toEqual(squad);
  expect(window.confirm).not.toHaveBeenCalled();
});

test("upgrading a synced client restores a missing squad even at the same version", async () => {
  writeStored(TAGS_KEY, legacy.tags);
  writeStored(META_KEY, { user: "coach", settingsVersion: 2, settingsDirty: false });
  settings = { data: { ...legacy, squad }, version: 2 };
  await engine.setUser("coach");
  expect(readStored(SQUAD_KEY)).toEqual(squad);
  writeStored(TAGS_KEY, ["Shot"]);
  await engine.syncAll();
  expect(settings.data.squad).toEqual(squad);
  expect(window.confirm).not.toHaveBeenCalled();
});

test("a tag-only device omits a never-stored squad from its upload", async () => {
  writeStored(TAGS_KEY, ["Goal"]);
  await engine.setUser("coach");
  expect(settings.data).not.toHaveProperty("squad");
});

test("upgrading with offline tag edits leaves the server squad untouched", async () => {
  writeStored(TAGS_KEY, ["Shot"]);
  writeStored(META_KEY, { user: "coach", settingsVersion: 2, settingsDirty: true });
  settings = { data: { ...legacy, squad }, version: 2 };
  await engine.setUser("coach");
  const put = api.mock.calls.find(([, options]) => options?.method === "PUT");
  expect(put[1].body.data).toEqual({ ...legacy, tags: ["Shot"] });
  expect(readStored(SQUAD_KEY)).toEqual(squad);
  expect(meta().settingsDirty).toBe(false);
});

test.each([{}, { squad: null }, { squad: [] }])("empty squad %j causes no first sign-in conflict", async (extra) => {
  writeStored(TAGS_KEY, ["Goal"]);
  settings = { data: { ...legacy, ...extra }, version: 2 };
  await engine.setUser("coach");
  expect(window.confirm).not.toHaveBeenCalled();
  expect(settings.version).toBe(2);
});

test("matching legacy settings gain the device squad without a conflict", async () => {
  writeStored(TAGS_KEY, ["Goal"]);
  writeStored(SQUAD_KEY, squad);
  settings = { data: legacy, version: 2 };
  await engine.setUser("coach");
  expect(window.confirm).not.toHaveBeenCalled();
  expect(settings.data.squad).toEqual(squad);
});

test.each([undefined, 1])("restoring legacy tags at version %s keeps the local squad", async (settingsVersion) => {
  writeStored(SQUAD_KEY, squad);
  if (settingsVersion) writeStored(META_KEY, { user: "coach", settingsVersion, settingsDirty: false });
  settings = { data: legacy, version: 2 };
  await engine.setUser("coach");
  expect(readStored(TAGS_KEY)).toEqual(["Goal"]);
  expect(readStored(SQUAD_KEY)).toEqual(squad);
  expect(settings.data.squad).toEqual(squad);
  expect(window.confirm).not.toHaveBeenCalled();
});

test("an explicit remote squad clear reaches a clean device even without tags", async () => {
  writeStored(SQUAD_KEY, squad);
  writeStored(META_KEY, { user: "coach", settingsVersion: 1, settingsDirty: false });
  settings = { data: { squad: [] }, version: 2 };
  await engine.setUser("coach");
  expect(readStored(SQUAD_KEY, [])).toEqual([]);
});

test("a remote squad clear conflicts with offline edits on a squad-only device", async () => {
  settings = { data: { squad }, version: 1 };
  await engine.setUser("coach");
  writeStored(SQUAD_KEY, [{ ...squad[0], number: 11 }]);
  settings = { data: { squad: [] }, version: 2 };
  await engine.syncAll();
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(readStored(SQUAD_KEY)).toEqual([]);
  expect(settings.version).toBe(2);
});

test("an empty legacy account still cannot wipe previously synced device tags", async () => {
  writeStored(TAGS_KEY, ["Goal"]);
  writeStored(META_KEY, { user: "coach", settingsVersion: 1, settingsDirty: false });
  settings = { data: {}, version: 2 };
  await engine.setUser("coach");
  expect(readStored(TAGS_KEY)).toEqual(["Goal"]);
  expect(settings.data.tags).toEqual(["Goal"]);
});

test("keeping a squad does not bypass the tag deletion guard", async () => {
  settings = { data: { ...legacy, squad }, version: 1 };
  await engine.setUser("coach");
  writeStored(TAGS_KEY, []);
  window.confirm.mockReturnValue(false);
  await engine.syncAll();
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(readStored(TAGS_KEY)).toEqual(["Goal"]);
  expect(settings.version).toBe(1);
});

test("cancelling tag deletion restores the tags and uploads offline squad edits", async () => {
  settings = { data: { ...legacy, squad }, version: 1 };
  await engine.setUser("coach");
  const changed = [{ ...squad[0], number: 11 }];
  writeStored(SQUAD_KEY, changed);
  writeStored(TAGS_KEY, []);
  window.confirm.mockReturnValue(false);
  await engine.syncAll();
  expect(readStored(TAGS_KEY)).toEqual(legacy.tags);
  expect(readStored(SQUAD_KEY)).toEqual(changed);
  expect(settings.data).toEqual({ ...legacy, squad: changed });
  expect(meta().settingsDirty).toBe(false);
});

test("failed local settings write reports failure and leaves sync pending", async () => {
  settings = { data: { ...legacy, squad }, version: 2 };
  const setItem = Storage.prototype.setItem;
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(function (key, value) {
    if (key === SQUAD_KEY) throw new Error("quota");
    setItem.call(this, key, value);
  });
  await engine.setUser("coach");
  expect(report).toHaveBeenLastCalledWith(expect.objectContaining({ status: "error" }));
  expect(meta().settingsDirty).toBe(true);
  expect(meta().settingsVersion).toBeUndefined();
});

const entry = { id: "match-123", archivedAt: "2026-12-20T12:00:00Z", instances: [{ code: "Goal", start: 1 }] };
const summary = {
  match_id: entry.id, title: "", team_a: "", team_b: "", tag_count: 1, archived: true,
  created_at: entry.archivedAt, updated_at: "2026-12-20T13:00:00Z",
};
const edited = { ...entry, instances: [{ code: "Goal", start: 2, starred: true, player: squad[0], outcome: "good" }] };

function seedArchive(dirty = false) {
  writeArchive([entry]);
  writeStored(META_KEY, { user: "coach", archiveDirty: dirty ? [entry.id] : [] });
}

test("a pending half-time archive cannot overwrite a finished match when reconnecting", async () => {
  await engine.setUser("coach");
  const title = "Cup final";
  const instances = [...entry.instances, { code: "Shot", start: 3000, period: 2, starred: true }];
  writeStored(MATCH_KEY, entry);
  writeArchive([{ ...entry, title }]);
  writeStored(MATCH_KEY, { id: entry.id, instances, accumulatedMs: 5400000 });
  writeStored(MATCH_KEY, { id: "match-456", instances: [] });
  const full = { title, instances, archivedAt: entry.archivedAt, accumulatedMs: 5400000 };
  expect(readArchive()[0]).toMatchObject(full);

  let uploaded;
  const info = () => ({ ...summary, title: uploaded.title, tag_count: uploaded.instances.length });
  api.mockImplementation(async (path, { method, body } = {}) => {
    if (path === "/sync/settings") return null;
    if (path === "/sync/matches") return [info()];
    if (path !== "/sync/matches/match-123") throw new Error(path);
    if (method === "PUT") uploaded = body.data;
    return { ...info(), data: uploaded };
  });
  await engine.syncAll();
  expect(uploaded).toMatchObject(full);
  expect(readArchive()[0]).toMatchObject(full);
  expect(meta().archiveDirty).toEqual([]);
  expect(report).toHaveBeenLastCalledWith({ status: "synced" });
});

test("old metadata downloads once, then only a changed server timestamp refreshes same-count clips", async () => {
  seedArchive();
  api.mockResolvedValueOnce(null).mockResolvedValueOnce([summary]).mockResolvedValueOnce({ ...summary, data: edited });
  await engine.setUser("coach");
  expect(readArchive()[0].instances).toEqual(edited.instances);
  expect(window.confirm).not.toHaveBeenCalled();

  api.mockClear().mockResolvedValueOnce(null).mockResolvedValueOnce([summary]);
  await createEngine(report).setUser("coach");
  expect(api).not.toHaveBeenCalledWith("/sync/matches/match-123");

  const next = { ...summary, updated_at: "2026-12-20T14:00:00Z" };
  api.mockResolvedValueOnce(null).mockResolvedValueOnce([next]).mockResolvedValueOnce({ ...next, data: entry });
  await engine.syncAll();
  expect(readArchive()[0].instances).toEqual(entry.instances);
});

test("a dirty archive uploads first and its PUT timestamp prevents an immediate re-download", async () => {
  seedArchive(true);
  api.mockResolvedValueOnce(null).mockResolvedValueOnce(summary).mockResolvedValueOnce([summary]);
  await engine.setUser("coach");
  expect(api).toHaveBeenCalledWith("/sync/matches/match-123", expect.objectContaining({ method: "PUT" }));
  expect(api).not.toHaveBeenCalledWith("/sync/matches/match-123");
  expect(meta().archiveDirty).toEqual([]);
});

test("a device edit during an archive download stays local and pending", async () => {
  seedArchive();
  api.mockResolvedValueOnce(null).mockResolvedValueOnce([summary]).mockImplementationOnce(async () => {
    writeArchive([{ ...entry, title: "Local edit" }]);
    return { ...summary, data: edited };
  });
  await engine.setUser("coach");
  expect(readArchive()[0].title).toBe("Local edit");
  expect(meta().archiveDirty).toEqual([entry.id]);
});
