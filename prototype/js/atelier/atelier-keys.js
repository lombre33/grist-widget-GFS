// Le clavier de l'atelier PDF (demande du porteur du 08/12) : tout ce que la souris fait se fait aussi au clavier (charte). Les flèches vont d'une vignette à
// l'autre (celle du haut et du bas à la vignette la plus proche dans la ligne voisine), Maj étend le choix, Ctrl déplace le clavier sans toucher au choix,
// Espace ajoute ou retire la vignette du choix, Alt + flèche déplace les pages choisies d'un cran, Suppr les retire, R les tourne (Maj + R à gauche), E les
// modifie (lot 4 : texte, formes, surlignage posés sur la page), Ctrl + A choisit toute la ligne, Ctrl + C et Ctrl + V copient des pages et les collent après
// celle qui a le clavier (d'une ligne à l'autre sans glisser), Ctrl + Z annule, Ctrl + Y (ou Ctrl + Maj + Z) rétablit. Échap et Tab sont à la fenêtre
// (js/atelier/atelier-window.js). Ce module lit la touche et appelle les gestes que lui donne le contrôle.

import { PAGE_CLASS } from './atelier-grid.js';
import * as gestures from './atelier-gestures.js';

const ARROWS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] });

const center = rect => ({ x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 });

// La vignette voisine de `node` dans la direction `dir` ([dx, dy]) : à gauche ou à droite, la précédente ou la suivante dans l'ordre de lecture (d'une ligne à
// l'autre aussi) ; en haut ou en bas, dans la rangée voisine, celle dont le centre est le plus proche en largeur. Rend null au bout.
export function neighbour(tiles, node, dir) {
  const at = tiles.indexOf(node);
  if (at < 0) return null;
  if (dir[0]) return tiles[at + dir[0]] || null;
  const here = center(node.getBoundingClientRect());
  const rows = tiles.map(tile => ({ tile, c: center(tile.getBoundingClientRect()) })).filter(one => (dir[1] < 0 ? one.c.y < here.y - 1 : one.c.y > here.y + 1));
  if (!rows.length) return null;
  const rowY = dir[1] < 0 ? Math.max(...rows.map(one => one.c.y)) : Math.min(...rows.map(one => one.c.y));
  const row = rows.filter(one => Math.abs(one.c.y - rowY) < 2);
  return row.reduce((best, one) => (Math.abs(one.c.x - here.x) < Math.abs(best.c.x - here.x) ? one : best)).tile;
}

// La flèche : le clavier va à la voisine ; sans Ctrl, elle devient le choix seul (avec Maj, le choix s'étend jusqu'à elle).
function arrow(event, { S, grid, paint }) {
  const node = event.target.closest && event.target.closest(`.${PAGE_CLASS}`);
  if (!node) return false;
  const tiles = [...grid.element.querySelectorAll(`.${PAGE_CLASS}`)];
  const next = neighbour(tiles, node, ARROWS[event.key]);
  event.preventDefault();
  if (!next) return true;
  if (event.ctrlKey || event.metaKey) {
    S.active = next.dataset.uid; paint(); } else gestures.click(S, next.dataset.line, next.dataset.uid, { range: event.shiftKey });
  S.active = next.dataset.uid;
  paint();
  grid.focusPage(next.dataset.uid);
  next.scrollIntoView({ block: 'nearest' });
  return true;
}

// Les touches sans flèche, une table : [la touche est-elle celle-ci ?, ce qu'elle fait]. `k` = { key (en minuscule), mod (Ctrl ou Cmd), shift, node (la
// vignette qui a le clavier) }.
const SHORTCUTS = Object.freeze([
  [k => k.mod && k.key === 'z', (k, ctx) => (k.shift ? ctx.redo() : ctx.undo())],
  [k => k.mod && k.key === 'y', (k, ctx) => ctx.redo()],
  [(k, ctx) => k.mod && k.key === 'c' && ctx.S.selection.size > 0, (k, ctx) => ctx.copy()],
  [k => k.mod && k.key === 'v', (k, ctx) => ctx.paste()],
  [(k, ctx) => k.mod && k.key === 'a' && Boolean(ctx.S.selLine), (k, ctx) => { gestures.selectAll(ctx.S, ctx.S.selLine); ctx.paint(); }],
  [(k, ctx) => k.key === 'Delete' && ctx.S.selection.size > 0, (k, ctx) => ctx.tool('remove')],
  [(k, ctx) => k.key === 'r' && !k.mod && ctx.S.selection.size > 0, (k, ctx) => ctx.tool(k.shift ? 'rotateLeft' : 'rotateRight')],
  [(k, ctx) => k.key === 'e' && !k.mod && ctx.S.selection.size > 0, (k, ctx) => ctx.tool('edit')],
  [(k, ctx) => k.key === 't' && !k.mod && ctx.S.selection.size > 0, (k, ctx) => ctx.tool('retext')],
  [(k, ctx) => k.key === 'f' && !k.mod && ctx.S.selection.size > 0, (k, ctx) => ctx.tool('form')],
  [k => k.key === ' ' && Boolean(k.node), (k, ctx) => choose(k, ctx, { toggle: true })],
  [k => k.key === 'Enter' && Boolean(k.node), (k, ctx) => choose(k, ctx, {})],
]);

function choose(k, ctx, how) {
  gestures.click(ctx.S, k.node.dataset.line, k.node.dataset.uid, how);
  ctx.paint();
  ctx.grid.focusPage(k.node.dataset.uid);
}

// Les touches sans flèche : rend vrai quand elle a servi.
function shortcut(event, ctx) {
  const k = { key: event.key.length === 1 ? event.key.toLowerCase() : event.key, mod: event.ctrlKey || event.metaKey, shift: event.shiftKey,
    node: event.target.closest && event.target.closest(`.${PAGE_CLASS}`) };
  const found = SHORTCUTS.find(([matches]) => matches(k, ctx));
  if (!found) return false;
  event.preventDefault();
  found[1](k, ctx);
  return true;
}

// Le clavier de la fenêtre : `event` (la touche), `ctx` = { S, grid, tool(nom), nudge(delta), undo(), redo(), paint() }. Une touche tapée dans un champ (la
// recherche d'une liste posée
// par-dessus : la fenêtre n'écoute alors pas) n'arrive jamais ici.
export function atelierKeys(event, ctx) {
  if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
    event.preventDefault();
    ctx.nudge(event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1);
    return true;
  }
  if (ARROWS[event.key] && !event.altKey) return arrow(event, ctx);
  return shortcut(event, ctx);
}
