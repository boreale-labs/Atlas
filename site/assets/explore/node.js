// An element with its attributes and what is in it, for what is drawn on the explorer and on the pages beside it alike (a
// game's, a series'): it stands alone, as core.js, whose el() is the explorer's, does not.
export const node = (tag, attrs, ...inside) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v);
  e.append(...inside.flat().filter((x) => x !== null && x !== undefined && x !== ""));
  return e;
};
