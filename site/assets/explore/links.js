// A store's link pasted in any search box of the explorer opens its game (storelink.js reads it).
import { get } from "./core.js";
import { linkHash, parseLink } from "./storelink.js";

// Opens the game a text links to, in place of the search it was; false when it is no link, or of a game Atlas has not.
export async function openLink(text) {
  const link = parseLink(text), hash = link ? await linkHash(link, get) : "";
  if (hash) location.replace(hash);
  return !!hash;
}
document.addEventListener("paste", (e) => {
  const box = e.target;
  if (!(box instanceof HTMLInputElement) || box.type !== "search") return;
  const text = (e.clipboardData ? e.clipboardData.getData("text") : "").trim(), link = parseLink(text);
  // An id alone may be the start of a longer search: only a whole link, or an item, is followed at once.
  if (!link || !text.includes("/")) return;
  e.preventDefault();
  linkHash(link, get).then((hash) => {
    if (!hash) { box.value = text; box.dispatchEvent(new Event("input", { bubbles: true })); return; }
    const dialog = box.closest("dialog");
    if (dialog) dialog.close();
    location.hash = hash;
  }, () => { box.value = text; });
});
