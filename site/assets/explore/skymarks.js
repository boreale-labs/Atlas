// What a place of the sky draws under its stars (skyplaces.js, `lookOf()`): a trail below each game that rises, the
// longer the more it does, with a spark going up it; the visitor's own stars joined into a constellation; a glint on
// the games most waited for. Flat shapes, one small canvas, drawn again only while something moves.
const TRAILS = 60;

// A star with four points, `r` from its heart to a point.
function glint(pen, x, y, r) {
  const k = r * 0.16;
  pen.beginPath();
  pen.moveTo(x, y - r);
  pen.quadraticCurveTo(x + k, y - k, x + r, y);
  pen.quadraticCurveTo(x + k, y + k, x, y + r);
  pen.quadraticCurveTo(x - k, y + k, x - r, y);
  pen.quadraticCurveTo(x - k, y - k, x, y - r);
  pen.fill();
}

export function marksDrawing(canvas) {
  const pen = canvas.getContext("2d");
  let drawn = false, strip = null, stripOf = null;
  // The trail once, stretched for each: a gradient a star would cost as much as all the rest.
  function trail(color) {
    if (stripOf !== color) {
      strip = document.createElement("canvas");
      strip.width = 1; strip.height = 64;
      const p = strip.getContext("2d"), g = p.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, `rgba(${color},.85)`);
      g.addColorStop(1, `rgba(${color},0)`);
      p.fillStyle = g;
      p.fillRect(0, 0, 1, 64);
      stripOf = color;
    }
    return strip;
  }
  // The constellation, traced from its first game to its last as `grown` goes to 1.
  function line(points, grown) {
    const long = points.slice(1).map((p, k) => Math.hypot(p[0] - points[k][0], p[1] - points[k][1]));
    let left = long.reduce((a, v) => a + v, 0) * grown;
    pen.beginPath();
    pen.moveTo(...points[0]);
    for (let k = 0; k < long.length && left > 0; k++) {
      const [a, b] = [points[k], points[k + 1]], part = Math.min(1, left / (long[k] || 1));
      pen.lineTo(a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part);
      left -= long[k];
    }
    pen.stroke();
  }
  return {
    alive: (choice) => !!choice && !!(choice.trails || choice.path || choice.bright),
    // `o`: the sizes, `at(i)` where a star stands, `time` in seconds (null: nothing moves), `grown` 0 to 1.
    draw(choice, o) {
      const any = this.alive(choice);
      if (!any && !drawn) return;
      pen.setTransform(o.dpr, 0, 0, o.dpr, 0, 0);
      pen.clearRect(0, 0, o.w, o.h);
      drawn = any;
      if (!any || !o.grown) return;
      const mint = o.dawn ? "0,122,98" : "63,224,189", warm = o.dawn ? "176,92,0" : "255,201,131";
      const seen = (x) => x > o.box.left - 9 && x < o.box.right + 9, breath = (i) => (o.time === null ? 1 : 0.72 + 0.28 * Math.sin(o.time * 1.6 + i * 2.4));
      if (choice.trails) {
        const strip1 = trail(mint), most = o.small ? 38 : 120;
        let n = 0;
        for (const [i, rise] of choice.trails) {
          const [x, y] = o.at(i);
          if (!seen(x) || ++n > TRAILS) continue;
          const tall = Math.min(most, most * (0.14 + rise / 320)) * o.grown;
          pen.drawImage(strip1, x - 1, y, 2, tall);
          if (o.time === null || o.grown < 1) continue;
          const p = (o.time / 2.2 + i * 0.37) % 1;
          pen.fillStyle = `rgba(${mint},${(Math.sin(p * Math.PI) * 0.95).toFixed(2)})`;
          pen.beginPath();
          pen.arc(x, y + tall * (1 - p), o.small ? 1.3 : 1.9, 0, 7);
          pen.fill();
        }
      }
      if (choice.path && choice.path.length) {
        const points = choice.path.map(o.at);
        pen.strokeStyle = `rgba(${warm},.62)`;
        pen.lineWidth = o.small ? 1.2 : 1.6;
        pen.lineJoin = "round";
        line(points, o.grown);
        points.forEach(([x, y], k) => {
          const come = Math.min(1, Math.max(0, o.grown * points.length - k + 0.6));
          if (!seen(x) || !come) return;
          pen.fillStyle = `rgba(${warm},${breath(k).toFixed(2)})`;
          glint(pen, x, y, (o.small ? 6 : 9) * come * (0.8 + o.renown[choice.path[k]] / 160));
        });
      }
      if (choice.bright) for (const i of choice.bright) {
        const [x, y] = o.at(i);
        if (!seen(x)) continue;
        pen.fillStyle = `rgba(${warm},${breath(i).toFixed(2)})`;
        glint(pen, x, y, (o.small ? 6 : 9) * o.grown);
      }
    },
  };
}
