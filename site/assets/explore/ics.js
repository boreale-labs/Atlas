// A calendar's file made in the browser: a game's release, or those of the visitor's own stars. tools/game_pages.py makes
// the ones to subscribe to; an event of both has the same id, so a calendar keeps one. No page's element is asked for here.
const icsText = (s) => String(s).replace(/([\\;,])/g, "\\$1").replace(/\s+/g, " ");
const icsDay = (iso, more = 0) => new Date(Date.parse(`${iso}T00:00:00Z`) + more * 864e5).toISOString().slice(0, 10).replace(/-/g, "");
// A line cut at 75 bytes, never inside a letter (RFC 5545, 3.1).
export function icsLine(line) {
  const out = [""], bytes = new TextEncoder();
  let size = 0;
  for (const c of line) {
    const n = bytes.encode(c).length;
    if (size + n > 74) { out.push(" "); size = 1; }
    out[out.length - 1] += c;
    size += n;
  }
  return out.join("\r\n");
}
// `events`: [{ day: "2027-03-04", key, name, url }], a whole day each.
export const icsOf = (events, now = new Date()) => `${["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Atlas//Releases//EN", "CALSCALE:GREGORIAN",
  ...events.flatMap((e) => ["BEGIN:VEVENT", `UID:${e.key}.atlas.boreale.dev`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, "")}`, `DTSTART;VALUE=DATE:${icsDay(e.day)}`,
    `DTEND;VALUE=DATE:${icsDay(e.day, 1)}`, `SUMMARY:${icsText(e.name)}`, `URL:${e.url}`, "TRANSP:TRANSPARENT", "END:VEVENT"]), "END:VCALENDAR"].map(icsLine).join("\r\n")}\r\n`;
export function saveIcs(name, events) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([icsOf(events)], { type: "text/calendar" }));
  a.download = `${name.normalize("NFD").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "atlas"}.ics`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
