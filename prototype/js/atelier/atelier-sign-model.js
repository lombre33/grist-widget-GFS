// Le tracé d'une signature (lot 4b de l'atelier PDF), sans écran : la boîte qui l'entoure (l'image posée sur la page est rognée sur le tracé, sans le blanc
// autour) et le chemin lissé de chaque trait. La fenêtre (js/atelier/atelier-sign-window.js) ne fait que dessiner ce que ce module décrit.

export const SIGN_SCALE = 2; // les pixels de l'image par pixel de l'écran : une signature reste nette à l'agrandissement
export const PEN = 2.4; // l'épaisseur du stylo, en pixels de l'écran
const MARGIN = 3; // le blanc gardé autour du tracé, en pixels de l'écran

// Les traits : [[{ x, y }]], en pixels du dessin. Rend la boîte qui les entoure, stylo compris et dans `limit` ({ w, h }), ou null quand il n'y a rien.
export function boundsOfStrokes(strokes, limit, pen = PEN * SIGN_SCALE) {
  const points = strokes.flat();
  if (!points.length) return null;
  const around = pen / 2 + MARGIN * SIGN_SCALE;
  const x0 = Math.max(0, Math.floor(Math.min(...points.map(point => point.x)) - around));
  const y0 = Math.max(0, Math.floor(Math.min(...points.map(point => point.y)) - around));
  const x1 = Math.min(limit.w, Math.ceil(Math.max(...points.map(point => point.x)) + around));
  const y1 = Math.min(limit.h, Math.ceil(Math.max(...points.map(point => point.y)) + around));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

// Les gestes de dessin d'un trait, comme une liste : ['dot', x, y, r] pour un point (un seul appui), ou ['move', x, y] puis des ['curve', cx, cy, x, y] (des
// courbes qui passent par le milieu de deux points voisins : le tracé de la souris n'a pas d'angles) et un dernier ['line', x, y] jusqu'au dernier point.
export function pathOf(stroke, pen = PEN * SIGN_SCALE) {
  if (!stroke.length) return [];
  if (stroke.length === 1) return [['dot', stroke[0].x, stroke[0].y, pen / 2]];
  const steps = [['move', stroke[0].x, stroke[0].y]];
  for (let at = 1; at < stroke.length - 1; at++) {
    const a = stroke[at];
    const b = stroke[at + 1];
    steps.push(['curve', a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2]);
  }
  const last = stroke[stroke.length - 1];
  steps.push(['line', last.x, last.y]);
  return steps;
}
