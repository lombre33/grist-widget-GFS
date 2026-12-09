// Choisir plusieurs lignes en tirant un rectangle à la souris (demande du porteur, 08/12 ; cartes « Seulement dans le vide » et « Marge à droite », 09/12). Le
// rectangle ne part QUE du vide : la marge de 18 px à droite de la liste (css/explorer.css `.ex-list`), le dessous de la dernière ligne, l'espace entre les
// vignettes. Tirer une ligne déplace toujours le fichier (js/explorer/explorer-drag.js) : rien de ce module ne touche à une ligne. Les lignes que le rectangle
// couvre prennent le choix (js/explorer/explorer-pick.js, `lasso`) ; avec Ctrl, ⌘ ou Maj tenu au départ, elles s'ajoutent au choix d'avant ; un simple clic
// dans le vide vide le choix ; Échap pendant le tirage le rend tel qu'il était ; au bord haut ou bas de la liste, elle défile. Rien ne s'y écrit : un choix ne
// change aucun document.
//
// Deux morceaux : des fonctions sans effet de bord (`gridOf` lit les boîtes des lignes construites, `lassoHits` dit quelles lignes un rectangle touche : par la
// géométrie de la grille, pas par le DOM, donc aussi pour les lignes que la liste fenêtrée, js/explorer/explorer-window.js, n'a pas construites), et `Lasso`,
// qui écoute la souris. Les coordonnées sont celles du contenu de la liste qui défile (l'origine est son coin haut gauche, défilement compris) : elles ne
// changent pas quand la liste défile.

// Un clic qui bouge d'un cheveu reste un clic : le rectangle n'apparaît qu'au-delà de cette distance (en pixels).
export const SLOP = 4;
// La zone, au bord haut et bas de la liste, où le défilement part (en pixels), et sa vitesse la plus grande (pixels par image).
const EDGE = 28;
const MAX_STEP = 22;

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

// La grille que dessinent les lignes (une colonne en liste, plusieurs en vignettes), d'après les boîtes de celles qui sont construites :
//   boxes : [{ index, left, top, width, height }] dans l'ordre de la liste (index = le rang de la ligne), `count` : le nombre de lignes de la liste, `gap` :
//   l'espace
//   entre deux rangées de vignettes quand aucune boîte de la rangée suivante n'est construite.
// Rend { x0, y0 (le coin de la ligne 0), w, h, pitchX, pitchY, perRow, count }, ou null sans boîte. Toutes les lignes ont la même taille (c'est ce que suppose
// aussi la liste fenêtrée, qui le mesure) ; une liste fenêtrée commence toujours par un début de rangée.
export function gridOf(boxes, count, gap = 0) {
  const first = boxes[0];
  if (!first || count <= 0) return null;
  const perRow = Math.max(1, boxes.filter(box => Math.abs(box.top - first.top) < 1).length);
  const pitchX = perRow > 1 ? boxes[1].left - first.left : 0;
  const below = boxes.find(box => box.index === first.index + perRow);
  const pitchY = below ? below.top - first.top : first.height + gap;
  return {
    x0: first.left - (first.index % perRow) * pitchX, y0: first.top - Math.floor(first.index / perRow) * pitchY,
    w: first.width, h: first.height, pitchX, pitchY, perRow, count,
  };
}

// Les rangs des lignes que touche le rectangle `{ left, top, right, bottom }` : celles dont la boîte le coupe, ni celles à son bord exact, ni l'espace entre
// deux rangées ou deux vignettes. Dans l'ordre de la liste. Un rectangle sans surface ne touche rien.
export function lassoHits(rect, grid) {
  if (!grid || grid.pitchY <= 0 || rect.right <= rect.left || rect.bottom <= rect.top) return [];
  const { x0, y0, w, h, pitchX, pitchY, perRow, count } = grid;
  const rows = Math.ceil(count / perRow);
  const from = clamp(Math.floor((rect.top - y0) / pitchY), 0, rows - 1);
  const to = clamp(Math.floor((rect.bottom - y0) / pitchY), 0, rows - 1);
  const hits = [];
  for (let row = from; row <= to; row++) {
    const top = y0 + row * pitchY;
    if (rect.bottom <= top || rect.top >= top + h) continue;
    for (let column = 0; column < perRow && row * perRow + column < count; column++) {
      const left = x0 + column * pitchX;
      if (rect.right > left && rect.left < left + w) hits.push(row * perRow + column);
    }
  }
  return hits;
}

// Ce qui est vide dans la liste : ni une ligne, ni l'en-tête collé, ni un bouton, ni le message d'une liste vide ; et pas la barre de défilement (la souris y
// tombe sur le conteneur lui-même).
const NOT_EMPTY = '[data-key], .ls-head, button, a, input, select, textarea, .empty';

// x : { scroll() (le conteneur qui défile), list() (la grille des lignes : elle garde le clavier), keys() (la clé de chaque ligne, dans l'ordre), choice() (un
//   choix
//   de fichier pour une app : une seule ligne), notice(texte), t, current() (les lignes choisies, dans l'ordre), apply(lignes touchées, lignes gardées) (le
//   choix
//   prend ces lignes) }
export class Lasso {
  #x;
  #drag = null;
  #node = null;
  #frame = 0;

  constructor(x) { this.#x = x; }

  bind(scroll) { scroll.addEventListener('mousedown', event => this.#down(event)); }

  get active() { return this.#drag !== null; }

  #down(event) {
    const scroll = this.#x.scroll();
    if (event.button !== 0 || event.defaultPrevented || this.#drag || !this.#empty(event, scroll)) return;
    event.preventDefault(); // ni texte surligné, ni focus qui part ailleurs : le clavier revient à la liste à la fin
    const doc = scroll.ownerDocument;
    const at = this.#point(event.clientX, event.clientY);
    this.#drag = { x0: at.x, y0: at.y, cx: event.clientX, cy: event.clientY, additive: event.ctrlKey || event.metaKey || event.shiftKey, moved: false,
      seen: '' };
    this.#drag.base = this.#drag.additive ? this.#x.current() : [];
    this.#drag.listeners = [['mousemove', e => this.#move(e), true], ['mouseup', e => this.#up(e), true], ['keydown', e => this.#key(e), true],
      ['contextmenu', () => this.#end(), true], ['blur', () => this.#end(), false]];
    for (const [name, handler, capture] of this.#drag.listeners) (name === 'blur' ? doc.defaultView : doc).addEventListener(name, handler, capture);
  }

  #empty(event, scroll) {
    const { target } = event;
    if (!target || typeof target.closest !== 'function' || target.closest(NOT_EMPTY)) return false;
    const box = scroll.getBoundingClientRect();
    return event.clientX - box.left < scroll.clientWidth && event.clientY - box.top < scroll.clientHeight;
  }

  // Un point de l'écran, dans le contenu de la liste qui défile.
  #point(clientX, clientY) {
    const scroll = this.#x.scroll();
    const box = scroll.getBoundingClientRect();
    return { x: clientX - box.left + scroll.scrollLeft, y: clientY - box.top + scroll.scrollTop };
  }

  #move(event) {
    const drag = this.#drag;
    if (!drag) return;
    if (event.buttons === 0) { this.#up(event); return; } // le bouton a été lâché hors de la fenêtre
    drag.cx = event.clientX;
    drag.cy = event.clientY;
    this.#update();
  }

  // Le rectangle d'après le point de départ et la souris (la liste a pu défiler depuis) ; les lignes touchées ne changent le choix que si elles ont changé.
  #update() {
    const drag = this.#drag;
    const to = this.#point(drag.cx, drag.cy);
    if (!drag.moved && Math.hypot(to.x - drag.x0, to.y - drag.y0) < SLOP) return;
    if (!drag.moved && !this.#begin()) return;
    const scroll = this.#x.scroll();
    const rect = { left: Math.min(drag.x0, to.x), right: Math.max(drag.x0, to.x), top: Math.min(drag.y0, to.y), bottom: Math.max(drag.y0, to.y) };
    this.#draw(clamp(rect.left, 0, scroll.scrollWidth), clamp(rect.top, 0, scroll.scrollHeight), clamp(rect.right, 0, scroll.scrollWidth),
      clamp(rect.bottom, 0, scroll.scrollHeight));
    const keys = this.#x.keys();
    const hits = lassoHits(rect, drag.grid);
    const seen = `${hits.length}:${hits[0]}:${hits[hits.length - 1]}:${hits.reduce((sum, index) => sum + index, 0)}`;
    if (seen === drag.seen) return;
    drag.seen = seen;
    this.#x.apply(hits.map(index => keys[index]), drag.base);
  }

  // Le premier mouvement au-delà de `SLOP` : mesurer la grille, poser le rectangle, lancer le défilement. Faux (le tirage s'arrête) pendant un choix de fichier
  // pour une app (une seule ligne : la phrase le dit) et dans une liste sans ligne.
  #begin() {
    const drag = this.#drag;
    const x = this.#x;
    if (x.choice()) { x.notice(x.t('multi.choiceOne')); this.#end(); return false; }
    drag.grid = this.#measure();
    if (!drag.grid) { this.#end(); return false; }
    drag.moved = true;
    const doc = x.scroll().ownerDocument;
    this.#node = doc.createElement('div');
    this.#node.className = 'ex-lasso';
    this.#node.setAttribute('aria-hidden', 'true');
    x.scroll().append(this.#node);
    this.#frame = this.#raf(() => this.#tick());
    return true;
  }

  // Les boîtes des lignes construites, dans le repère du contenu, et la grille qu'elles dessinent.
  #measure() {
    const x = this.#x;
    const keys = x.keys();
    const index = new Map(keys.map((key, at) => [key, at]));
    const origin = this.#point(0, 0);
    const boxes = [...x.list().querySelectorAll('[data-key]')].map(node => {
      const box = node.getBoundingClientRect();
      return { index: index.get(node.dataset.key), left: box.left + origin.x, top: box.top + origin.y, width: box.width, height: box.height };
    }).filter(box => box.index !== undefined).sort((a, b) => a.index - b.index);
    const grid = x.list().querySelector('.th-grid');
    const gap = grid ? parseFloat(grid.ownerDocument.defaultView.getComputedStyle(grid).rowGap) || 0 : 0;
    return gridOf(boxes, keys.length, gap);
  }

  #draw(left, top, right, bottom) {
    const style = this.#node.style;
    style.setProperty('left', `${left}px`);
    style.setProperty('top', `${top}px`);
    style.setProperty('width', `${right - left}px`);
    style.setProperty('height', `${bottom - top}px`);
  }

  // À chaque image : la liste défile quand la souris est près de son bord haut ou bas (de plus en plus vite), et le rectangle suit le défilement, molette
  // comprise.
  #tick() {
    const drag = this.#drag;
    if (!drag) return;
    const scroll = this.#x.scroll();
    const box = scroll.getBoundingClientRect();
    const over = drag.cy < box.top + EDGE ? drag.cy - (box.top + EDGE) : (drag.cy > box.bottom - EDGE ? drag.cy - (box.bottom - EDGE) : 0);
    if (over) scroll.scrollTop += Math.sign(over) * clamp(Math.abs(over) / 2, 2, MAX_STEP);
    this.#update();
    this.#frame = this.#raf(() => this.#tick());
  }

  #raf(run) {
    const win = this.#x.scroll().ownerDocument.defaultView;
    return typeof win.requestAnimationFrame === 'function' ? win.requestAnimationFrame(run) : win.setTimeout(run, 16);
  }

  // Le bouton est lâché : le rectangle part, le choix reste ; sans mouvement, c'était un clic dans le vide, qui vide le choix (sauf avec Ctrl, ⌘ ou Maj).
  #up(event) {
    const drag = this.#drag;
    if (!drag) return;
    drag.cx = event.clientX;
    drag.cy = event.clientY;
    if (drag.moved) this.#update();
    else if (!drag.additive) this.#x.apply([], []);
    this.#end();
  }

  // Échap pendant le tirage : le choix redevient ce qu'il était, sans fermer l'explorateur.
  #key(event) {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (this.#drag.moved) this.#x.apply([], this.#drag.base);
    this.#end();
  }

  #end() {
    const drag = this.#drag;
    if (!drag) return;
    this.#drag = null;
    const scroll = this.#x.scroll();
    const doc = scroll.ownerDocument;
    for (const [name, handler, capture] of drag.listeners) (name === 'blur' ? doc.defaultView : doc).removeEventListener(name, handler, capture);
    if (this.#node) { this.#node.remove(); this.#node = null; }
    const win = doc.defaultView;
    if (this.#frame) {
      if (typeof win.cancelAnimationFrame === 'function') win.cancelAnimationFrame(this.#frame); else win.clearTimeout(this.#frame);
      this.#frame = 0;
    }
    this.#x.list().focus({ preventScroll: true });
  }
}
