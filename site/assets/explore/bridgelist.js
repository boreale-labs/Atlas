// The list of the games on the visitor's own Bridge (Lantern spec § 24.2 and 24.3): a page of the Bridge, opened here by a
// click, asks them whether to send it, and hands it to this window in one message. Atlas asks the server nothing itself.
const MOST = 50000;

// A Switch game's own id: neither an update's nor an add-on's.
export const switchId = (id) => typeof id === "string" && /^[\dA-F]{12}[02468ACE]000$/.test(id);

export const shareLink = (url, origin, state) => `${url}/.well-known/lantern-share?platform=switch&origin=${encodeURIComponent(origin)}&state=${state}`;

// What a message brings, or null for one to drop: only the page that was opened, from its server, for this very time, and
// the whole of it when a single id is wrong. What it says besides is passed over.
export function listFrom(event, { url, page, state }) {
  const m = event.data;
  if (event.origin !== url || !page || event.source !== page || !m || typeof m !== "object") return null;
  if (m.schema !== 1 || m.lantern !== "titles" || m.state !== state || m.platform !== "switch" || typeof m.complete !== "boolean") return null;
  const ids = m.title_ids;
  if (!Array.isArray(ids) || ids.length > MOST || !ids.every(switchId) || new Set(ids).size !== ids.length) return null;
  return { ids: [...ids], complete: m.complete };
}

// Opens the page (false when the browser did not let it), then `took(list)` once, or `left()` when it was closed without a
// word: the visitor changed their mind, or the page could not do it. One page at a time: a second takes the first's place.
let stop = () => {};
export function askList(url, took, left) {
  stop();
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, "0")).join("");
  // The only window here that keeps its opener: the message comes back by it.
  const page = window.open(shareLink(url, location.origin, state), "_blank");
  if (!page) return false;
  let closed = 0;
  const heard = (event) => {
    const list = listFrom(event, { url, page, state });
    if (list) { stop(); took(list); }
  };
  // The page closes as it sends: its message may still be on its way the first time it is seen closed.
  const watch = setInterval(() => { if (page.closed && ++closed > 1) { stop(); left(); } }, 700);
  stop = () => { window.removeEventListener("message", heard); clearInterval(watch); stop = () => {}; };
  window.addEventListener("message", heard);
  return true;
}
