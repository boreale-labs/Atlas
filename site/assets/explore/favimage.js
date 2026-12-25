// The favourites as a picture, loaded when it is asked for.
import { el, t } from "./core.js";
import { hueOf, proxied } from "./media.js";
import { tileOrigin } from "./tiles.js";

// The five latest favourites as a picture to keep or send (a canvas drawn here, nothing leaves the page): a cover
// where the store's picture can be read (wsrv.nl allows it), else a colour from the name.
export async function favImage(list, button) {
  const top = list.slice().reverse().slice(0, 5), W = 1080, H = 1350, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#17142b"); bg.addColorStop(1, "#0b2a3a");
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.fillStyle = "#fff"; g.font = "700 64px system-ui, sans-serif"; g.textBaseline = "alphabetic";
  g.fillText(t("x_favorites"), 70, 140);
  const load = (src) => new Promise((ok) => {
    const i = new Image();
    i.crossOrigin = "anonymous"; i.referrerPolicy = "no-referrer";
    const done = setTimeout(() => ok(null), 5000);
    i.onload = () => { clearTimeout(done); ok(i); };
    i.onerror = () => { clearTimeout(done); ok(null); };
    i.src = src;
  });
  const covers = await Promise.all(top.map((f) => { const at = f.k.indexOf("/"), o = tileOrigin(f.k.slice(0, at), f.k.slice(at + 1), ""); return o ? load(proxied(o, 460, 215)) : null; }));
  top.forEach((f, i) => {
    const y = 200 + i * 220, name = f.name || f.k.slice(f.k.indexOf("/") + 1);
    g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(70, y, W - 140, 190);
    if (covers[i]) g.drawImage(covers[i], 70, y, 405, 190);
    else { g.fillStyle = `hsl(${hueOf(name)} 55% 38%)`; g.fillRect(70, y, 405, 190); g.fillStyle = "#fff"; g.font = "700 90px system-ui, sans-serif"; g.fillText(name.trim()[0] ? name.trim()[0].toUpperCase() : "?", 240, y + 125); }
    g.fillStyle = "#ffd166"; g.font = "700 56px system-ui, sans-serif"; g.fillText(String(i + 1), 505, y + 75);
    g.fillStyle = "#fff"; g.font = "600 42px system-ui, sans-serif";
    let line = name;
    while (line.length > 3 && g.measureText(line).width > 440) line = line.slice(0, -2);
    g.fillText(line === name ? line : `${line.trimEnd()}…`, 505, y + 135);
  });
  g.fillStyle = "rgba(255,255,255,.7)"; g.font = "500 32px system-ui, sans-serif";
  g.fillText(location.host || "Atlas", 70, H - 60);
  const blob = await new Promise((ok) => { try { c.toBlob(ok, "image/png"); } catch (e) { ok(null); } });
  if (!blob) { button.textContent = t("x_fav_image_fail"); setTimeout(() => { button.textContent = t("x_fav_image"); }, 2500); return; }
  const file = new File([blob], "atlas-favorites.png", { type: "image/png" });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: t("x_favorites") }); return; }
  } catch (e) { return; /* cancelled */ }
  const url = URL.createObjectURL(blob), a = el("a", { href: url, download: "atlas-favorites.png" });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
