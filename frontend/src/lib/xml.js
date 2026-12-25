import { hasSecondHalf, momentLabels, withPlayerClips } from "./moments";
import { readStored } from "./useStoredState";

// Whether an XML also gets a clip per spell on the ball; chosen in the export sheet, kept on the device
export const BALL_CLIPS_KEY = "catotag.ballClips";

// Helper to safely encode text for XML
const escapeXml = (str) =>
  str.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));

// Shift every clip by the video offset (seconds the camera started before the clock; negative = after).
// Clips that end before the recording starts are dropped; starts are clamped to 0.
export const alignToVideo = (instances, offsetSec = 0) =>
  instances
    .map((inst) => ({
      ...inst,
      start: Math.max(0, Number(inst.start ?? 0) + offsetSec),
      end: Number(inst.end ?? 0) + offsetSec,
    }))
    .filter((inst) => inst.end > 0);

// Build the XML string in the exact schema the editing software imports; IDs are sequential
// `withHalf` adds the half of every moment; pass it for a filtered list, which may hold only one half.
export const generateXmlFromInstances = (instancesList, offsetSec = 0, withHalf = hasSecondHalf(instancesList)) => {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += "<file>\n";
  xml += "  <SORT_INFO>\n";
  xml += "    <sort_type>sort order</sort_type>\n";
  xml += "  </SORT_INFO>\n";
  xml += "  <ALL_INSTANCES>\n";

  alignToVideo(instancesList, offsetSec).forEach((inst, id) => {
    // Player names keep their case: upper case would turn a Turkish "i" into "I"
    const codeText = (value) => escapeXml(inst.keepCase ? value.toString() : value.toString().toUpperCase());
    const code = codeText(inst.code ?? "");
    const start = Number(inst.start ?? 0).toFixed(3);
    const end = Number(inst.end ?? 0).toFixed(3);
    const labelText = codeText(inst.label?.text ?? inst.code ?? "");

    xml += "    <instance>\n";
    xml += `      <ID>${id}</ID>\n`;
    xml += `      <code>${code}</code>\n`;
    xml += `      <start>${start}</start>\n`;
    xml += `      <end>${end}</end>\n`;
    xml += "      <label>\n";
    xml += "        <group>Event</group>\n";
    xml += `        <text>${labelText}</text>\n`;
    xml += "      </label>\n";
    // Players, star, outcome and half follow the event label, so importers that read one label see no change
    momentLabels(inst, withHalf).forEach(({ group, text }) => {
      xml += "      <label>\n";
      xml += `        <group>${group}</group>\n`;
      xml += `        <text>${escapeXml(text)}</text>\n`;
      xml += "      </label>\n";
    });
    xml += "    </instance>\n";
  });

  xml += "  </ALL_INSTANCES>\n";
  xml += "</file>";
  return xml;
};

const downloadText = (filename, text, mime = "application/xml;charset=utf-8") => {
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.style.display = "none";
    a.href = url;
    a.setAttribute("download", filename);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Revoking immediately cancels the download on iOS Safari and some Android browsers
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return true;
  } catch {
    return false;
  }
};

const dateStamp = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

// Filesystem-safe name (quotes and slashes break downloads on Android/Windows)
export const buildFileName = (teamA, teamB, date = new Date()) => {
  const clean = (s, fallback) =>
    ((s || "").trim() || fallback).toUpperCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "") || fallback;
  return `${clean(teamA, "TEAM_A")}_vs_${clean(teamB, "TEAM_B")}_${dateStamp(date)}.xml`;
};

// Chromium refuses to share .xml files even where canShare() accepts them, so it gets the same
// content as .txt: https://chromium.googlesource.com/chromium/src/+/HEAD/third_party/blink/renderer/modules/webshare/FILE_TYPES.md
const isChromium = () =>
  navigator.userAgentData
    ? navigator.userAgentData.brands.some((b) => b.brand === "Chromium")
    : /Chrome\//.test(navigator.userAgent);

const shareFile = (text, filename, ext) =>
  ext === "xml"
    ? new File([text], filename, { type: "application/xml" })
    : new File([text], filename.replace(/\.xml$/, ".txt"), { type: "text/plain" });

const isTouch = () => !!window.matchMedia?.("(pointer: coarse)").matches;

// "xml" or "txt": the file type to offer for the system share sheet; null when it takes no files.
// On a computer a .txt that needs renaming is no help over a plain download.
export const shareFormat = () => {
  if (!navigator.share || !navigator.canShare) return null;
  const ext = isChromium() ? "txt" : "xml";
  if (ext === "txt" && !isTouch()) return null;
  try {
    return navigator.canShare({ files: [shareFile("", "match.xml", ext)] }) ? ext : null;
  } catch {
    return null;
  }
};

// Resolves to "shared", "cancelled" or "failed". Must run directly in a tap handler:
// browsers open the share sheet only right after a tap.
const share = async (data) => {
  try {
    await navigator.share(data);
    return "shared";
  } catch (err) {
    return err?.name === "AbortError" ? "cancelled" : "failed";
  }
};

export const shareXml = (instances, teamA, teamB, date, offsetSec = 0, withHalf) => {
  const text = generateXmlFromInstances(instances, offsetSec, withHalf);
  return share({ files: [shareFile(text, buildFileName(teamA, teamB, date), shareFormat() || "xml")] });
};

// Share sheet where there is one, clipboard otherwise. Resolves to "shared", "copied", "cancelled" or "failed".
export const shareText = async (text) => {
  if (navigator.share) {
    const result = await share({ text });
    if (result !== "failed") return result;
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "failed";
  }
};

// Resolves to true when the download was started
export const downloadXml = (instances, teamA, teamB, date, offsetSec = 0, withHalf) => {
  const text = generateXmlFromInstances(instances, offsetSec, withHalf);
  if (downloadText(buildFileName(teamA, teamB, date), text)) return true;
  window.alert("Download failed. If you opened this inside another app (WhatsApp, Instagram...), open it in Safari/Chrome instead.");
  return false;
};

// One button for both (archive and account lists): share sheet on phones that take .xml, download otherwise.
// Resolves to false when cancelled or failed.
export const exportXml = async (instances, ...rest) => {
  const args = [readStored(BALL_CLIPS_KEY, false) ? withPlayerClips(instances) : instances, ...rest];
  if (isTouch() && shareFormat() === "xml") {
    const result = await shareXml(...args);
    if (result !== "failed") return result === "shared";
  }
  return downloadXml(...args);
};
