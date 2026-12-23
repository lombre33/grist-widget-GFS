// La vue « Plan » de l'annuaire (module Annuaire, demande du porteur du 27/11 : « une cartographie des bâtiments liée à l'annuaire ») : on part de tous les
// lieux et on descend d'un cran à chaque clic (le bâtiment et ses étages, l'étage et ses locaux, le local et ses occupants) ; le fil d'Ariane remonte. Une
// carte par lieu, avec son genre, son adresse et le nombre de personnes qu'il accueille ; un lieu de passage ou de service (couloir, escalier, sanitaires) est
// grisé et le dit au clic. Les décomptes sont ceux des personnes que l'annuaire montre (la recherche, les filtres et « Ma présence » les ont déjà réduites).
// Des fonctions qui construisent des nœuds ; les clics se lisent par délégation, d'après les attributs `data-act` (js/annuaire/annuaire-window.js). Un lieu qui
// porte l'image de son plan la montre dans un cadre qu'on agrandit et qu'on déplace (js/annuaire/annuaire-plan-map.js) ; les boutons qui choisissent,
// remplacent ou retirent cette image sont ici (le geste d'écrire est à js/annuaire/annuaire-plan-image.js) : grisés, avec leur raison, pour qui ne peut pas les
// presser. Les lieux tracés sur l'image se cliquent comme leurs cartes ; un local sans image à lui se montre sur le plan de son étage, cadré (lot 3). La vue
// marche sans image ni tracé.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/empty.js';
import { childrenOf, pathOf, kindAt, occupancy, mapOf, NO_SEATS, seatsText } from './annuaire-plan.js';
import { personRow } from './annuaire-panes.js';
import { PlanMap } from './annuaire-plan-map.js';
import { siblingsBar, geoLink, geoToggle } from './annuaire-plan-nav.js';
import { GeoMap } from './annuaire-geo-map.js';
import { geoPoints, geoWhy } from './annuaire-geo.js';
import { syncChildren } from '../ui/sync-children.js';
import { layerOf } from './annuaire-plan-shapes.js';
import { imagesReady } from './annuaire-images.js';

// L'icône de chaque genre de lieu : une icône = une fonction.
const GLYPHS = Object.freeze({ site: 'pin', building: 'building', floor: 'stack', room: 'door' });

export class PlanView {
  #refs;
  #map = new PlanMap();
  // le fond de carte OpenStreetMap (lot 5) : un cadre isolé, créé au premier « Carte » et retiré quand la carte n'est plus montrée
  #geo = new GeoMap({ escape: () => this.#focusToggle() });
  #geoOn = false; // la personne a pressé « Carte » (le volet ne la montre que si le cran et les coordonnées le permettent)
  #last = null; // le dernier état montré : « Carte » redessine le volet sans attendre la fenêtre
  // { image(lieu, fichier | null), trace(lieu), places() } : ce que le volet demande quand on choisit ou retire une image, ou qu'on veut tracer les locaux
  #send = null;
  #target = 0;

  constructor() {
    this.#refs = { crumb: h('nav', { class: 'an-pl-crumb' }), tools: h('div', { class: 'an-org-tools' }), filters: h('div', { class: 'an-org-fbar' }),
      body: h('div', { class: 'an-pl-body', tabindex: '-1' }),
      file: h('input', { type: 'file', accept: 'image/*', hidden: true, tabindex: '-1', 'aria-hidden': 'true', dataset: { fk: 'plan-file' } }) };
    this.element = h('div', { class: 'an-plan' }, h('div', { class: 'an-org-bar' }, this.#refs.crumb, h('span', { class: 'an-grow' }), this.#refs.tools),
      this.#refs.filters,
      this.#refs.body, this.#refs.file);
    this.#refs.body.addEventListener('click', event => this.#press(event));
    this.#refs.file.addEventListener('change', () => this.#picked());
  }

  // L'endroit des boutons que la fenêtre ajoute à la barre (les filtres, « Ajouter », « Écrire ») et celui de la barre des filtres.
  get tools() { return this.#refs.tools; }

  get filters() { return this.#refs.filters; }

  // Un autre annuaire : la carte s'éteint (le cadre est retiré).
  reset() {
    this.#geoOn = false;
    this.#geo.release();
  }

  // Les repères de la carte et ce qui la permet : { points, why (la raison du bouton grisé, ou ''), on, show }.
  #geoState(state, count) {
    const { plan, current, here, filtered } = state;
    const points = geoPoints(plan, current, count, { here, filtered });
    const why = geoWhy({ option: state.geoOption, plan, current, points });
    return { points, why, on: this.#geoOn, show: this.#geoOn && !why };
  }

  // Montre le lieu `current` (0 : tous les lieux). `state` : { t, plan, people (celles que l'annuaire montre), current, here (le lieu à repérer : le bureau de
  // la personne dont la fiche s'ouvre), selected (la ligne de la personne dont la fiche est ouverte), masked (Set), imageWhy (la phrase qui grise les boutons
  // de l'image, ou ''), traceWhy (celle qui grise « Tracer les locaux », ou ''), filtered (l'annuaire a réduit les personnes), geoOption (la case « Fond de
  // carte » du réglage), send (voir `#send`, plus `go(lieu)`) }.
  show(state) {
    const { plan, people, current } = state;
    this.#send = state.send || null;
    this.#last = state;
    const count = occupancy(plan, people);
    this.#paintCrumb(state);
    const place = current ? plan.byId.get(current) : null;
    const geo = this.#geoState(state, count);
    const area = this.#paintArea(state, count, geo);
    this.#refs.body.className = area ? 'an-pl-body has-map' : 'an-pl-body';
    // Les enfants qui restent ne sont pas retirés (un cadre qu'on retire recharge sa page) : le cadre de la carte garde sa vue quand le volet se redessine.
    syncChildren(this.#refs.body, [head(state, place, count.total.get(current) || 0, place ? siblingsBar(state, place, count) : null, geo), area,
      side(state, count)].filter(Boolean));
  }

  // Le fil d'Ariane : « Tous les lieux » puis chaque lieu au-dessus de celui où l'on est.
  #paintCrumb({ t, plan, current }) {
    const trail = pathOf(plan, current);
    this.#refs.crumb.setAttribute('aria-label', t('an.plan.crumb'));
    this.#refs.crumb.replaceChildren(h('ol', { class: 'an-pl-trail' }, h('li', null, step(t('an.plan.all'), 0, trail.length === 0)),
      ...trail.map((place, i) => h('li', null, step(place.name, place.id, i === trail.length - 1)))));
  }

  // Ce qui prend la place du cadre du volet : la carte quand elle est montrée, sinon l'image du plan du lieu (avec ses tracés). Rend le nœud, ou null quand il
  // n'y a ni l'un ni l'autre ; le cadre de la carte n'existe que tant qu'elle est montrée.
  #paintArea(state, count, geo) {
    const { t, plan, current } = state;
    if (geo.show) {
      this.#geo.show({ t, points: geo.points, go: id => this.#send && this.#send.go && this.#send.go(id) });
      return this.#geo.element;
    }
    this.#geo.release();
    const map = current ? mapOf(plan, current) : null;
    if (!map || !imagesReady()) return null;
    const trace = { id: map.host.id, why: state.traceWhy ? t(state.traceWhy) : '', go: id => this.#send && this.#send.trace(id) };
    this.#map.show({ t, place: map.host, layer: layerOf({ plan, map, count, state }), focus: map.focus, trace });
    return this.#map.element;
  }

  // Choisir, remplacer ou retirer l'image du plan : le sélecteur de fichiers du système s'ouvre au geste ; le fichier choisi part vers `send` (jamais avant).
  #press(event) {
    const button = event.target.closest('[data-pl]');
    if (button && button.dataset.pl === 'geo-toggle' && button.getAttribute('aria-disabled') !== 'true') { this.#toggleGeo(); return; }
    if (!button || button.getAttribute('aria-disabled') === 'true' || !this.#send) return;
    if (button.dataset.pl === 'places-add') { if (this.#send.places) this.#send.places(); return; }
    if (button.dataset.pl === 'img-clear') { this.#send.image(Number(button.dataset.id), null); return; }
    if (button.dataset.pl !== 'img-pick') return;
    this.#target = Number(button.dataset.id);
    this.#refs.file.value = '';
    this.#refs.file.click();
  }

  // « Carte » : la carte se montre ou s'éteint ; le clavier reste sur le bouton (le volet vient de se redessiner).
  #toggleGeo() {
    this.#geoOn = !this.#geoOn;
    if (this.#last) this.show(this.#last);
    this.#focusToggle();
  }

  // Le clavier sur le bouton « Carte » (après l'avoir pressé, ou en sortant de la carte par Échap : un cadre qu'on focalise garde les touches, la page doit les
  // reprendre).
  #focusToggle() {
    const again = this.#refs.body.querySelector?.('[data-fk="plan-geomap"]');
    if (again && again.focus) again.focus();
  }

  #picked() {
    const file = this.#refs.file.files && this.#refs.file.files[0];
    if (file && this.#send && this.#target) this.#send.image(this.#target, file);
  }
}

// Le côté du volet : les cartes des lieux, les personnes dont c'est le bureau, ce que le volet dit quand il n'a rien à montrer.
function side(state, count) {
  const { plan, current } = state;
  const kids = childrenOf(plan, current);
  const direct = count.direct.get(current) || [];
  const grid = kids.length ? h('div', { class: 'an-pl-grid' }, ...kids.map(kid => tile(kid, state, count))) : null;
  return h('div', { class: 'an-pl-side' }, ...[grid, direct.length ? occupants(state, direct, kids.length > 0) : null,
    empty(state, kids.length + direct.length), current ? null : unplacedNote(state, count.unplaced)].filter(Boolean));
}

// Une étape du fil d'Ariane : un bouton, sauf la dernière (le lieu où l'on est).
function step(label, id, last) {
  return h('button', { type: 'button', class: `an-pl-step${last ? ' is-last' : ''}`, 'aria-current': last ? 'location' : null,
    'aria-disabled': last ? 'true' : null,
    dataset: { act: 'plan-go', id: String(id), fk: `plan-at:${id}` } }, label);
}

// Le titre du volet : le lieu où l'on est (son genre, son adresse, combien de personnes il accueille), ou « Tous les lieux ».
function head(state, place, total, sibs, geo) {
  const { t } = state;
  const toggle = geoToggle(state, geo);
  if (!place) return h('div', { class: 'an-pl-head' }, h('h3', null, t('an.plan.all')), toggle,
    h('span', { class: 'an-count' }, t('an.count', { n: total || state.people.length })));
  const sub = [t(`an.plan.kind.${kindAt(place)}`), place.use ? t(`an.plan.use.${place.use}`) : '', place.address].filter(Boolean).join(' · ');
  return h('div', { class: 'an-pl-head' }, icon(GLYPHS[kindAt(place)], 'an-pl-ic'), h('h3', null, place.name), imageButtons(state, place),
    geoLink(state, place), toggle, h('span', { class: 'an-count' }, t('an.count', { n: total })),
    h('p', { class: 'an-pe-sub an-pl-sub' }, sub), sibs);
}

// Les boutons de l'image du plan du lieu : « Image du plan… » (ou « Remplacer l'image… » et « Retirer »). Jamais masqués : grisés avec leur raison, un clic la
// dit.
function imageButtons(state, place) {
  const { t, imageWhy } = state;
  const button = (act, glyph, label) => h('button', { type: 'button', class: 'btn sm an-pl-img-b', title: imageWhy || null,
    'aria-disabled': imageWhy ? 'true' : null,
    dataset: imageWhy ? { act: 'plan-note', why: t(imageWhy), fk: `plan-${act}` } : { pl: act, id: String(place.id), fk: `plan-${act}` } }, icon(glyph), label);
  return h('div', { class: 'an-pl-imgacts' }, ...(place.plan ? [button('img-pick', 'import', t('an.img.replace')),
    button('img-clear', 'trash', t('an.img.remove'))]
    : [button('img-pick', 'import', t('an.plan.imgPick'))]));
}

// La carte d'un lieu : l'icône de son genre, son nom, ce qui le décrit (genre, adresse) et combien de personnes y travaillent. Grisée sans poste de travail.
function tile(place, state, count) {
  const { t } = state;
  const grey = NO_SEATS.includes(place.use);
  const n = count.total.get(place.id) || 0;
  const meta = [t(`an.plan.kind.${kindAt(place)}`), place.use ? t(`an.plan.use.${place.use}`) : '', place.address].filter(Boolean).join(' · ');
  const seats = seatsText(place, n, t);
  const dim = state.filtered && !n && !grey;
  return h('button', { type: 'button', class: `an-pl-tile${grey ? ' is-grey' : ''}${place.id === state.here ? ' is-here' : ''}${dim ? ' is-dim' : ''}`,
    'aria-disabled': grey ? 'true' : null,
    title: grey ? t('an.plan.noSeats') : null, dataset: { act: grey ? 'plan-note' : 'plan-go', id: String(place.id),
      ...(grey ? { why: t('an.plan.noSeats') } : {}), fk: `pl:${place.id}` } },
  icon(GLYPHS[kindAt(place)], 'an-pl-ic'), h('span', { class: 'an-pl-name' }, place.name), h('span', { class: 'an-pe-sub an-pl-meta' }, meta),
  grey || !seats ? null : h('span', { class: 'an-pill' }, seats));
}

// Les personnes dont c'est le bureau : les mêmes lignes que la liste (un clic ouvre la fiche).
function occupants(state, people, below) {
  const { t, selected, masked } = state;
  return h('div', { class: 'an-pl-people' }, h('h4', { class: 'an-fs-h' }, t(below ? 'an.plan.here' : 'an.plan.occupants')),
    ...people.map((person, i) => personRow(person, { selected: person.row === selected, tabStop: i === 0, masked: Boolean(masked && masked.has(person.row)),
      t })));
}

// Ce que le volet dit quand il n'a rien à montrer : aucun lieu dans la table, ou un lieu sans occupant.
function empty(state, shown) {
  const { t, plan } = state;
  if (shown) return null;
  if (plan.places.length) return h('p', { class: 'an-note' }, t('an.plan.emptyPlace', { table: plan.table }));
  // Aucun lieu : jamais une impasse, le bouton « Ajouter un lieu… » ouvre l'annuaire des lieux sur « Ajouter des lieux » (js/annuaire/annuaire-control.js,
  // `#planPlaces`).
  return h('div', { class: 'an-pl-none' }, emptyState({ glyph: 'plan', title: t('an.plan.noPlaces', { table: plan.table }), text: t('an.plan.noPlaces.text'),
    actions: [h('button', { type: 'button', class: 'btn', dataset: { pl: 'places-add', fk: 'plan-places-add' } }, icon('plus'), t('imp.place.add'))] }));
}

// Les personnes montrées qui n'ont pas de bureau (ou dont le bureau n'existe plus) : une ligne en bas du premier cran, pas une carte.
function unplacedNote(state, people) {
  return people.length ? h('p', { class: 'an-note an-pl-unplaced' }, state.t('an.plan.unplaced', { n: people.length })) : null;
}
