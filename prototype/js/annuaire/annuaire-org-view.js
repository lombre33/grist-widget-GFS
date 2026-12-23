// L'organigramme de l'annuaire, à l'écran (module Annuaire, demande du porteur du 25/11 : « super important ») : une carte par élément, posée par la mise en
// page de js/annuaire/annuaire-org.js, des traits en équerre en SVG, le repli d'une branche, le zoom, « Tout voir » et le glissé pour déplacer le dessin. Les
// cartes sont des boutons (Tab les parcourt) ; un clic désigne un élément, que la fenêtre de l'annuaire montre. Le dessin ne lit rien : les éléments viennent
// de js/annuaire/annuaire-items.js. Aucun attribut `style` (la politique de sécurité le refuse) : les positions passent par des variables du CSSOM.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { layoutOrg, defaultOpen, allOpen, step, fitZoom, ZOOMS } from './annuaire-org.js';
import { wheelFactor } from './annuaire-plan-zoom.js';
import { revealScroll, below, autoZoom } from './annuaire-org-reveal.js';
import { structureCard, personCard, lineageOf } from './annuaire-org-card.js';
import { ORG_DEFAULT, ORG_BOXES, ORG_SCALE, orgGeometry, shown, tintOf } from './annuaire-org-look.js';
import { needsEdges, edgePaths } from './annuaire-org-edges.js';
import { linkPaths } from './annuaire-org-link-paths.js';
import { onScrollbar } from './annuaire-org-pan.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export class OrgView {
  #t;
  #opts;
  #refs;
  #roots = [];
  #key = null;
  #open = new Set();
  #zoom = 1;
  #manual = false; // la personne a réglé le zoom elle-même : il ne s'adapte plus tout seul (`autoZoom`), jusqu'à « Tout voir » ou un autre organigramme
  #selected = '';
  #modes = [];
  #mode = '';
  #size = { width: 0, height: 0 };
  #layout = null;
  #geo = orgGeometry(ORG_DEFAULT);
  #measured = { card: 0, head: 0, person: 0 }; // les hauteurs mesurées des cartes (structures, structures qui montrent leurs personnes, personnes)
  #look = ORG_DEFAULT;
  #full = false; // le plein écran est allumé (js/annuaire/annuaire-org-full.js) : le bouton dit « Quitter le plein écran »
  #show = shown(ORG_DEFAULT);
  #fieldLabel = '';
  #lift = 0; // combien d'étages la carte de l'annuaire cache au-dessus de `#roots` (js/annuaire/annuaire-org.js, `liftRoot`)
  #links = [];
  #groups = [];
  #expand = '';
  #emptyText = '';

  // opts : { t, onPick(item), onMode(id), onTool(geste, données) } ; `item` est l'élément dont la carte a reçu le clic ; `onTool` reçoit les clics des boutons
  //   que la fenêtre a mis dans `tools`.
  constructor(opts) {
    this.#opts = opts;
    this.#t = opts.t;
    const button = (act, glyph) => h('button', { type: 'button', class: 'an-ib', dataset: { act, fk: act } }, icon(glyph));
    this.#refs = {
      modes: h('div', { class: 'an-seg', role: 'group' }),
      out: button('org-out', 'minus'), zoom: h('span', { class: 'an-zoom', 'aria-live': 'polite' }), in: button('org-in', 'plus'),
      fit: button('org-fit', 'fit'), all: button('org-all', 'plus'), full: button('org-full', 'expand'),
      tools: h('div', { class: 'an-org-tools' }), filters: h('div', { class: 'an-org-fbar' }),
      canvas: h('div', { class: 'an-org-canvas' }),
      empty: h('p', { class: 'an-org-none', hidden: true }),
      legend: h('div', { class: 'an-org-legend', hidden: true, role: 'group' }),
    };
    this.#refs.sheet = h('div', { class: 'an-org-sheet' }, this.#refs.canvas);
    this.#refs.scroll = h('div', { class: 'an-org-scroll', tabindex: '0', role: 'group' }, this.#refs.sheet, this.#refs.empty);
    this.element = h('div', { class: 'an-org' },
      h('div', { class: 'an-org-bar' }, this.#refs.modes, this.#refs.tools, h('span', { class: 'an-grow' }),
        h('div', { class: 'an-zoombar', role: 'group' }, this.#refs.out, this.#refs.zoom, this.#refs.in, this.#refs.fit, this.#refs.all, this.#refs.full)),
      this.#refs.filters, this.#refs.scroll, this.#refs.legend);
    this.#refs.canvas.style.setProperty('--ow', `${ORG_BOXES.classic.w}px`);
    this.#refs.canvas.style.setProperty('--oh', `${ORG_BOXES.classic.h}px`);
    this.element.addEventListener('click', event => this.#click(event));
    this.#refs.scroll.addEventListener('pointerdown', event => this.#pan(event));
    this.#refs.scroll.addEventListener('wheel', event => this.#wheel(event), { passive: false });
  }

  relabel(t) {
    this.#t = t;
    this.#labels();
  }

  // Le plein écran est allumé ou éteint (par la fenêtre) : le bouton de la barre change d'icône et dit comment sortir.
  setFull(on) {
    this.#full = on;
    this.#labels();
  }

  // Le plein écran change la place (`change` la change) : le zoom s'adapte à la nouvelle, sauf réglé à la main, et ce qu'on regardait reste là : de haut en
  // bas, le même milieu en largeur et le même haut ; de gauche à droite, le même bord gauche et le même milieu en hauteur.
  resize(change) {
    const { scroll } = this.#refs;
    const right = this.#look.flow === 'right';
    const half = () => ({ x: right ? 0 : scroll.clientWidth / 2, y: right ? scroll.clientHeight / 2 : 0 });
    const kept = { x: (scroll.scrollLeft + half().x) / this.#zoom, y: (scroll.scrollTop + half().y) / this.#zoom };
    change();
    if (!this.#manual) { this.#zoom = autoZoom(this.#size, this.#room(28)); this.#paintZoom(); }
    scroll.scrollLeft = kept.x * this.#zoom - half().x;
    scroll.scrollTop = kept.y * this.#zoom - half().y;
  }

  // L'endroit des boutons que la fenêtre ajoute à la barre (les filtres, les personnes) : elle les dessine, l'organigramme ne fait que leur donner la place.
  get tools() { return this.#refs.tools; }

  // L'endroit de la barre des filtres, sous la barre d'outils, quand l'annuaire montre ses filtres en barre.
  get filters() { return this.#refs.filters; }

  // Montre `roots` ([{ id, ch, card, pick, people }]). `key` : change quand ce sont d'autres éléments (un autre annuaire, l'autre organigramme) : les branches
  // repliées et le zoom repartent de zéro, sinon ils restent comme la personne les a laissés. `expand` : change quand ce qu'on voit change de fond (les
  // filtres, la recherche, les personnes) : tout se déplie de nouveau (jusqu'au niveau le plus bas) et le dessin se recentre. `modes` : [{ id, label, greyed,
  // why }] ;
  // `selected` : l'identifiant de l'élément choisi ; `empty` : ce que le dessin dit quand il n'a rien à montrer (le texte par défaut : l'annuaire est vide) ;
  //   `look` : l'apparence (js/annuaire/annuaire-org-look.js, `readOrgLook` ; sans elle, la carte « Classique ») ; `fieldLabel` : le libellé du champ que les
  //   cartes écrivent ; `groups` et `links` : les liens fonctionnels
  //   (js/annuaire/annuaire-org-links.js :
  //   les groupes, avec leur trait et leur nom, et les traits entre cartes de personnes) ; la légende dit ceux qui se voient ; `lift` : 1 quand `roots` sont
  //   les
  //   enfants de la carte de l'annuaire, qu'on ne dessine pas (js/annuaire/annuaire-org.js, `liftRoot`).
  show(roots, { key, expand = '', selected = '', modes = [], mode = '', empty = '', look = ORG_DEFAULT, fieldLabel = '', groups = [], links = [],
    lift = 0 }) {
    const fresh = key !== this.#key;
    const changed = !fresh && expand !== this.#expand;
    this.#look = look;
    this.#show = shown(look);
    this.#fieldLabel = fieldLabel;
    this.#groups = groups;
    this.#links = links;
    this.#roots = roots;
    this.#lift = lift;
    this.#selected = selected;
    this.#modes = modes;
    this.#mode = mode;
    this.#expand = expand;
    this.#emptyText = empty;
    if (fresh) { this.#key = key; this.#manual = false; }
    if (fresh || changed) this.#open = defaultOpen(roots, undefined, lift);
    this.#render();
    if (fresh || changed) this.start();
  }

  // Le premier regard : tout l'organigramme quand il tient à un zoom lisible, sinon le plus grand zoom lisible (`autoZoom`), sauf si la personne a réglé le
  // zoom elle-même ; le dessin est au milieu de la zone (de haut en bas : à son milieu en largeur et en haut ; de gauche à droite : à gauche et à son milieu en
  // hauteur).
  start() {
    if (!this.#manual) this.#setZoom(autoZoom(this.#size, this.#room(28)));
    this.#centre();
  }

  // La place où le dessin doit tenir (la zone visible moins `margin` pixels).
  #room(margin) {
    const { scroll } = this.#refs;
    return { width: scroll.clientWidth - margin, height: scroll.clientHeight - margin };
  }

  // Quand le dessin dépasse la zone : de haut en bas, on le voit au milieu (en largeur) et en haut ; de gauche à droite, en haut et à gauche, là où la lecture
  // commence (quand il est plus petit que la zone, c'est la feuille de style qui le centre : `.an-org-sheet`).
  #centre() {
    const { scroll } = this.#refs;
    scroll.scrollLeft = this.#look.flow === 'right' ? 0 : Math.max(0, (scroll.scrollWidth - scroll.clientWidth) / 2);
    scroll.scrollTop = 0;
  }

  // Le zoom qui fait tenir tout l'organigramme dans la place (jamais plus de 100 %).
  fit() {
    const { scroll } = this.#refs;
    this.#manual = false;
    this.#setZoom(fitZoom(this.#size, this.#room(24)));
    scroll.scrollTo(0, 0);
  }

  #labels() {
    const t = this.#t;
    const { modes, out, in: zoomIn, fit, all, full, scroll } = this.#refs;
    const name = (button, key) => { button.title = t(key); button.setAttribute('aria-label', t(key)); };
    name(out, 'an.org.out');
    name(zoomIn, 'an.org.in');
    name(fit, 'an.org.fit');
    name(all, this.#allOpen() ? 'an.org.foldAll' : 'an.org.openAll');
    all.replaceChildren(icon(this.#allOpen() ? 'minus' : 'plus'));
    name(full, this.#full ? 'an.org.fullExit' : 'an.org.full');
    full.setAttribute('aria-pressed', String(this.#full));
    full.classList.toggle('is-wide', this.#full);
    full.replaceChildren(icon(this.#full ? 'shrink' : 'expand'), ...(this.#full ? [h('span', { class: 'an-ib-t' }, t('an.org.fullExit'))] : []));
    scroll.setAttribute('aria-label', t('an.org.label'));
    modes.setAttribute('aria-label', t('an.org.modes'));
    this.#refs.empty.textContent = this.#emptyText || t('an.org.none');
  }

  #allOpen() {
    return [...allOpen(this.#roots)].every(id => this.#open.has(id));
  }

  #render(again = false) {
    const { canvas, empty, scroll } = this.#refs;
    const look = this.#look;
    this.#geo = orgGeometry(look, this.#measured);
    const { box, crew, head } = this.#geo;
    canvas.style.setProperty('--ow', `${box.w}px`);
    canvas.style.setProperty('--oh', `${box.h}px`);
    const layout = layoutOrg(this.#roots, { box, open: this.#open, crew, head, flow: look.flow, lift: this.#lift });
    this.#layout = layout;
    this.#size = { width: layout.width, height: layout.height };
    empty.hidden = layout.entries.length > 0;
    paintLook(canvas, scroll, look, this.#geo);
    const drawn = linkPaths(layout, this.#links, box, look.flow);
    const ctx = { t: this.#t, look, show: this.#show, selected: this.#selected, lineage: lineageOf(this.#roots, this.#selected), fieldLabel: this.#fieldLabel };
    canvas.replaceChildren(this.#linesNode(layout, drawn), ...[...layout.entries].reverse().map(entry => this.#card(entry, ctx)));
    this.#paintLegend(drawn);
    canvas.style.setProperty('--cw', `${layout.width}px`);
    canvas.style.setProperty('--ch', `${layout.height}px`);
    // les cartes ont leur hauteur naturelle : la mise en page se refait une fois avec elle
    if (!again && this.#measure()) { this.#render(true); return; }
    this.#paintModes();
    this.#paintZoom();
    this.#labels();
  }

  // La hauteur des cartes dans le dessin, sans la taille que la mise en page leur donne : la plus haute de chaque sorte (les cartes d'une sorte gardent toutes
  // la même hauteur, pour que les étages s'alignent). Un dessin caché (aucune mesure possible) garde ce qu'on savait. Rend vrai quand cela change.
  #measure() {
    const { canvas } = this.#refs;
    if (!canvas.offsetParent) return false;
    canvas.classList.add('is-measure');
    const tallest = selector => Math.max(0, ...[...canvas.querySelectorAll(selector)].map(node => node.offsetHeight));
    const next = { card: tallest('.an-ocw:not(.is-person):not(.has-crew) > .an-oc'), head: tallest('.an-ocw.has-crew > .an-oc'),
      person: tallest('.an-ocw.is-person > .an-oc') };
    canvas.classList.remove('is-measure');
    const same = Object.keys(next).every(key => next[key] === this.#measured[key]);
    this.#measured = next;
    return !same;
  }

  // Les traits : ceux de la mise en page (en équerre, un trait commun et une barre), ou un chemin par lien quand l'apparence les veut courbes, droits ou
  // teintés.
  #linesNode(layout, links) {
    const lines = document.createElementNS(SVG_NS, 'svg');
    lines.setAttribute('class', 'an-lines');
    lines.setAttribute('width', String(layout.width));
    lines.setAttribute('height', String(layout.height));
    lines.setAttribute('aria-hidden', 'true');
    const drawn = needsEdges(this.#look) ? edgePaths(layout.edges, this.#geo.box, this.#look, this.#look.flow) : layout.paths.map(d => ({ d, tint: '' }));
    for (const { d, tint } of drawn) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      if (tint) path.setAttribute('data-tint', tint);
      lines.append(path);
    }
    for (const link of links) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', link.d);
      path.setAttribute('class', 'an-fl');
      path.setAttribute('data-line', link.line);
      lines.append(path);
    }
    return lines;
  }

  // La légende des liens qui se voient : un petit trait (pointillés ou plein) et le nom du lien, dans l'ordre des liens du réglage ; rien quand aucun ne se
  // voit.
  #paintLegend(drawn) {
    const used = new Set(drawn.map(link => link.group));
    const shown = this.#groups.filter(group => used.has(group.id));
    const sample = line => {
      const svg = document.createElementNS(SVG_NS, 'svg');
      const path = document.createElementNS(SVG_NS, 'path');
      svg.setAttribute('class', 'an-lg-s');
      svg.setAttribute('width', '30');
      svg.setAttribute('height', '8');
      svg.setAttribute('aria-hidden', 'true');
      path.setAttribute('d', 'M1 4H29');
      path.setAttribute('class', 'an-fl');
      path.setAttribute('data-line', line);
      svg.append(path);
      return svg;
    };
    this.#refs.legend.replaceChildren(...shown.map(group => h('span', { class: 'an-lg', dataset: { group: group.id } }, sample(group.line), group.label)));
    this.#refs.legend.hidden = shown.length === 0;
    this.#refs.legend.setAttribute('aria-label', this.#t('an.org.link.legend'));
  }

  // Une carte placée : celle d'une structure (ou d'une personne de l'organigramme des responsables), son bouton de repli, ou la petite carte d'une personne.
  #card(entry, ctx) {
    const { item } = entry;
    const vars = { '--x': `${entry.x}px`, '--y': `${entry.y}px` };
    if (entry.person) {
      return h('div', { class: `an-ocw is-person${entry.side ? ' is-side' : ''}`,
        dataset: { ...this.#tint(entry), ...(entry.side ? { line: entry.line } : {}) },
        vars: { ...vars, '--oh': `${entry.h}px` } }, personCard(entry, ctx).body);
    }
    const { body, acts } = structureCard(entry, ctx);
    const framed = this.#show.inside && entry.stack > 0;
    return h('div', { class: `an-ocw${framed ? ' has-crew' : ''}${item.group ? ' is-group' : ''}`, dataset: this.#tint(entry),
      vars: { ...vars, ...(framed ? { '--oh': `${entry.h + entry.stack}px`, '--bh': `${entry.h}px` } : {}) } }, body, acts, this.#foldButton(item));
  }

  // Le bouton qui replie ou déplie la branche, ou rien pour une carte sans enfant.
  #foldButton(item) {
    if (!item.ch.length) return null;
    const opened = this.#open.has(item.id);
    const label = this.#t(opened ? 'an.org.fold' : 'an.org.unfold', { n: item.ch.length });
    return h('button', { type: 'button', class: 'an-fold', 'aria-expanded': String(opened), title: label, 'aria-label': label,
      dataset: { act: 'org-fold', id: item.id, fk: `of:${item.id}` } }, foldLabel(opened, item.ch.length));
  }

  // La teinte de la carte (un attribut `data-tint`, que la feuille de style lit) quand les couleurs sont « par étage » ou « par branche ».
  #tint(entry) {
    const look = this.#look;
    const tint = look.color === 'level' || look.color === 'branch' ? tintOf(look, entry) : '';
    return tint ? { tint } : {};
  }

  #paintModes() {
    this.#refs.modes.replaceChildren(...this.#modes.map(mode => h('button', { type: 'button', class: 'an-seg-b', 'aria-pressed': String(mode.id === this.#mode),
      'aria-disabled': mode.greyed ? 'true' : null, title: mode.greyed ? mode.why : null, dataset: { act: 'org-mode', mode: mode.id, fk: `om:${mode.id}` } },
    mode.label)));
    this.#refs.modes.hidden = this.#modes.length === 0;
  }

  #paintZoom() {
    const { canvas, sheet, zoom, out, in: zoomIn } = this.#refs;
    canvas.style.setProperty('--z', String(this.#zoom));
    sheet.style.setProperty('--sw', `${Math.ceil(this.#size.width * this.#zoom)}px`);
    sheet.style.setProperty('--sh', `${Math.ceil(this.#size.height * this.#zoom)}px`);
    zoom.textContent = `${Math.round(this.#zoom * 100)} %`;
    out.setAttribute('aria-disabled', String(step(this.#zoom, -1) === this.#zoom));
    zoomIn.setAttribute('aria-disabled', String(step(this.#zoom, 1) === this.#zoom));
  }

  // Un nouveau zoom, en gardant au centre ce qui y était.
  #setZoom(next) {
    const { scroll } = this.#refs;
    const centre = { x: (scroll.scrollLeft + scroll.clientWidth / 2) / this.#zoom, y: (scroll.scrollTop + scroll.clientHeight / 2) / this.#zoom };
    this.#zoom = next;
    this.#paintZoom();
    scroll.scrollLeft = Math.max(0, centre.x * next - scroll.clientWidth / 2);
    scroll.scrollTop = Math.max(0, centre.y * next - scroll.clientHeight / 2);
  }

  // Ctrl + molette (Cmd sur Mac ; le pincement du pavé tactile arrive comme tel) : le zoom change autour de la souris, sans que la page zoome ; le point sous
  // la souris reste où il est. La molette seule fait défiler, comme avant. Une fois réglé à la main, le zoom ne s'adapte plus tout seul (jusqu'à « Tout voir
  // »).
  #wheel(event) {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const next = Math.min(ZOOMS.at(-1), Math.max(ZOOMS[0], this.#zoom * wheelFactor(event.deltaY, event.deltaMode)));
    if (next === this.#zoom) return;
    const { scroll } = this.#refs;
    const zone = scroll.getBoundingClientRect();
    const mouse = { x: event.clientX - zone.left - scroll.clientLeft, y: event.clientY - zone.top - scroll.clientTop };
    const before = this.#origin();
    const point = { x: (scroll.scrollLeft + mouse.x - before.x) / this.#zoom, y: (scroll.scrollTop + mouse.y - before.y) / this.#zoom };
    this.#manual = true;
    this.#zoom = next;
    this.#paintZoom();
    const after = this.#origin();
    scroll.scrollLeft = after.x + point.x * next - mouse.x;
    scroll.scrollTop = after.y + point.y * next - mouse.y;
  }

  #click(event) {
    const button = event.target.closest('[data-act]');
    if (!button || !this.element.contains(button)) return;
    const { act, id, mode } = button.dataset;
    if (act === 'org-out' || act === 'org-in') { this.#manual = true; this.#setZoom(step(this.#zoom, act === 'org-in' ? 1 : -1)); }
    else if (act === 'org-fit') this.fit();
    else if (act === 'org-all') this.#toggleAll();
    else if (act === 'org-fold') this.#toggle(id);
    else if (act === 'org-mode') this.#opts.onMode(mode);
    else if (act === 'org-pick') this.#opts.onPick(this.#find(id));
    else this.#opts.onTool(act, button.dataset);
  }

  #find(id) {
    let found = null;
    const walk = item => {
      if (item.id === id) { found = item; return; }
      item.ch.forEach(walk);
      for (const each of [...(item.people || []), ...(item.sides || []).map(side => side.item)]) if (!found) walk(each);
    };
    this.#roots.forEach(walk);
    return found;
  }

  // Replie ou déplie une branche, en gardant le clavier sur son bouton. Replier replie aussi tout ce qui est dessous : déplier ne rouvre qu'un étage à la fois.
  // La vue suit le geste (`#reveal`).
  #toggle(id) {
    const before = this.#screenCorner(id);
    const opened = !this.#open.delete(id);
    if (opened) this.#open.add(id);
    else below(this.#find(id)).forEach(each => this.#open.delete(each));
    this.#render();
    this.#reveal(id, before, opened);
    const again = [...this.#refs.canvas.querySelectorAll('[data-fk]')].find(node => node.dataset.fk === `of:${id}`);
    if (again) again.focus({ preventScroll: true });
  }

  // Tout déplier quand une branche est repliée, sinon tout replier sauf la racine (qui n'est pas dessinée quand `lift` : alors tout est replié).
  #toggleAll() {
    if (this.#allOpen()) this.#open = new Set(this.#lift ? [] : this.#roots.map(root => root.id));
    else this.#open = allOpen(this.#roots);
    this.#render();
    this.start();
  }

  // Où est la carte `id` dans la zone visible (le coin en haut à gauche de sa carte), avant un geste.
  #screenCorner(id) {
    const entry = this.#entryOf(id);
    if (!entry) return { x: 0, y: 0 };
    const at = this.#origin();
    const { scroll } = this.#refs;
    return { x: at.x + entry.x * this.#zoom - scroll.scrollLeft, y: at.y + entry.y * this.#zoom - scroll.scrollTop };
  }

  #entryOf(id) {
    return this.#layout && this.#layout.entries.find(entry => entry.item.id === id && !entry.person);
  }

  // Le coin de la feuille dans la zone qui défile, en pixels de cette zone (la feuille a une marge, et se centre quand elle est plus petite que la zone).
  #origin() {
    const { scroll, sheet } = this.#refs;
    const sheetBox = sheet.getBoundingClientRect();
    const zone = scroll.getBoundingClientRect();
    return { x: sheetBox.left - zone.left - scroll.clientLeft + scroll.scrollLeft, y: sheetBox.top - zone.top - scroll.clientTop + scroll.scrollTop };
  }

  // Après un dépliage ou un repli : le zoom s'adapte à ce qui se voit, puis la carte reste où elle était (repli) ou se place au milieu avec ses enfants
  // (dépliage), sans que la rangée de ses enfants sorte de la zone (js/annuaire/annuaire-org-reveal.js).
  #reveal(id, anchor, opened) {
    const entry = this.#entryOf(id);
    const { scroll } = this.#refs;
    if (!entry) return;
    if (!this.#manual) {
      const next = autoZoom(this.#size, this.#room(28));
      if (next !== this.#zoom) { this.#zoom = next; this.#paintZoom(); }
    }
    const at = this.#origin();
    const rect = each => ({ x: at.x + each.x * this.#zoom, y: at.y + each.y * this.#zoom, w: this.#geo.box.w * this.#zoom, h: each.h * this.#zoom });
    const kids = opened ? this.#layout.entries.filter(each => !each.person && entry.item.ch.includes(each.item)).map(rect) : [];
    const to = revealScroll({ flow: this.#look.flow, view: { w: scroll.clientWidth, h: scroll.clientHeight }, card: rect(entry), kids, anchor,
      max: { x: scroll.scrollWidth - scroll.clientWidth, y: scroll.scrollHeight - scroll.clientHeight } });
    scroll.scrollLeft = to.left;
    scroll.scrollTop = to.top;
  }

  // Le glissé à la souris : le dessin suit la main (un clic sur une carte, sur un bouton ou sur une barre de défilement n'est pas un glissé : la barre se tire
  // toute seule).
  #pan(event) {
    const { scroll } = this.#refs;
    if (event.button !== 0 || event.target.closest('button, a') || onScrollbar(scroll, event)) return;
    const from = { x: event.clientX, y: event.clientY, left: scroll.scrollLeft, top: scroll.scrollTop };
    scroll.classList.add('is-pan');
    if (scroll.setPointerCapture) scroll.setPointerCapture(event.pointerId);
    const move = moved => { scroll.scrollLeft = from.left - (moved.clientX - from.x); scroll.scrollTop = from.top - (moved.clientY - from.y); };
    const end = () => {
      scroll.classList.remove('is-pan');
      scroll.removeEventListener('pointermove', move);
      scroll.removeEventListener('pointerup', end);
      scroll.removeEventListener('pointercancel', end);
    };
    scroll.addEventListener('pointermove', move);
    scroll.addEventListener('pointerup', end);
    scroll.addEventListener('pointercancel', end);
  }
}

// Ce que le bouton de repli porte (14/12 : « des boutons +/− pour re/dé plier ») : un « − » qui replie une branche ouverte, ou « + » et combien d'enfants une
// branche repliée cache.
const foldLabel = (opened, count) => (opened ? icon('minus') : `+${count}`);

// Les classes du dessin : le style, les coins, le relief, les cases et l'épaisseur du trait.
function canvasClasses(look) {
  const colored = look.color !== 'none';
  const vitrine = look.style === 'vitrine';
  const banner = vitrine && look.banner;
  return ['an-org-canvas', `is-${look.style}`, `w-${look.weight}`, `c-${look.corners}`, `r-${look.relief}`, colored && 'is-tinted',
    colored && look.lineColor && 'has-lc', colored && look.nameInk && 'has-ink', look.flow === 'right' && 'flow-right', banner && 'has-banner',
    vitrine && look.inside && 'has-inside', banner && look.center && 'is-ctr', look.names && 'is-names'].filter(Boolean).join(' ');
}

// L'apparence sur le dessin : les classes, la taille et la teinte unique en variable et en attribut (aucun attribut `style` : la politique de sécurité le
// refuse), le fond en points sur la zone qui défile.
function paintLook(canvas, scroll, look, geo) {
  canvas.className = canvasClasses(look);
  canvas.style.setProperty('--ks', String(ORG_SCALE[look.size] || 1));
  if (geo.personWidth) canvas.style.setProperty('--pw', `${geo.personWidth}px`);
  else canvas.style.removeProperty('--pw');
  if (look.color === 'single') canvas.dataset.tint = look.tint;
  else delete canvas.dataset.tint;
  scroll.classList.toggle('is-dots', look.dots);
  scroll.classList.toggle('is-right', look.flow === 'right');
}
