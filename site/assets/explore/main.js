// The explorer's entry (a module): it loads every screen, then draws the view the address asks for.
import { bridgeAddress, bridgeLink, bridges, gamesOn, keepBridges, onMyBridge, switchIds } from "./bridge.js";
import { listFrom, shareLink } from "./bridgelist.js";
import { sorted } from "./browse.js";
import { ROOT, fold, keyOf, realDay, shard } from "./core.js";
import "./favorites.js";
import { countFavs, decodeShare, encodeShare, favs, listNames } from "./favs.js";
import { copyDue, joinLibrary, library, libraryFile, libraryTable, ownedOn, renameGames, setGame } from "./library.js";
import { matchGames, readList } from "./readlist.js";
import { firstNames, fits, near, within, worded } from "./names.js";
import { seriesNamed } from "./seriesfind.js";
import { nextOf, placed, startedOf } from "./seriesnext.js";
import { show } from "./show.js";
import { icsOf } from "./ics.js";
import { choiceIn } from "./asked.js";
import { keepPlatforms, myChoice, myPlatforms } from "./myplatforms.js";
import { sift } from "./skybrowse.js";
import { askedOf, linkHash, parseLink } from "./storelink.js";
import { sayingOf } from "./skylooks.js";
import { bareRef, besideText, choose, counts, editionAsked, joinPlaces, lengthCounts, sky } from "./skydata.js";
import { saidLength, saidTime } from "./length.js";
import "./router.js";
import "./tiles.js";
import "./home.js";
import "./facts.js";
import { pictures, unpacked } from "./media.js";
import { asChoice, choiceName } from "./platforms.js";
import "./sheetnav.js";
import "./chrome.js";
import "./sheet.js";
import { figures, whereToPlay } from "./sheetparts.js";
import "./stats.js";
import { sideBySide } from "./editions.js";
import { factsOf, pickVersionBy, picksNow, versionsOf, weigh } from "./versions.js";
import "./game.js";
import "./play.js";
import "./controls.js";

// The tests (tests/js) read the pure helpers through this, when they ask for it before the script runs.
if (window.__ATLAS_TEST__) window.__ATLAS_TEST__.api = { nextOf, placed, startedOf, seriesNamed, sideBySide, besideText, editionAsked, factsOf, pickVersionBy, picksNow, versionsOf, weigh, favs, listNames, library, setGame, renameGames, bareRef, ownedOn, joinLibrary, libraryFile, libraryTable, copyDue, readList, matchGames, sorted, encodeShare, decodeShare, within, bridgeAddress, bridges, keepBridges, bridgeLink, onMyBridge, switchIds, gamesOn, listFrom, shareLink, near, worded, fits, keyOf, fold, shard, realDay, figures, whereToPlay, choose, counts, lengthCounts, saidTime, saidLength, sayingOf, sift, asChoice, choiceIn, choiceName, joinPlaces, myPlatforms, keepPlatforms, myChoice, unpacked, firstNames, pictures, icsOf, parseLink, askedOf, linkHash, setSky: (v) => Object.assign(sky, v) };
window.addEventListener("hashchange", show);
countFavs();
show();
// Offline: the worker keeps what has been seen (sw.js at the site's root) so it opens again without a network.
if ("serviceWorker" in navigator && window.isSecureContext) {
  navigator.serviceWorker.register(new URL(`${ROOT}sw.js`, location.href)).catch(() => {});
}
