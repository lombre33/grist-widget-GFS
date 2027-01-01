// La carte du plan des bâtiments (module Annuaire, lot 5 ; choix du porteur du 01/12 : « une case dans le réglage de l'annuaire »). Un volet qui prend la place
// de l'image du plan quand la personne appuie sur « Carte » : un cadre isolé (js/annuaire/annuaire-geo-frame.js, carte/) qui dessine OpenStreetMap et les
// repères des lieux, chacun avec son décompte de personnes. Rien ne se charge avant ce geste : le cadre n'existe que tant que la carte est montrée, et sa page,
// Leaflet et les tuiles ne sont demandés qu'alors. Un clic (ou Entrée) sur un repère va au lieu, comme la carte du lieu ; la mention « © OpenStreetMap » ouvre
// la page d'OpenStreetMap dans un nouvel onglet. Une carte qui ne se charge pas le dit (le plan reste utilisable : le bouton « Carte » se presse de nouveau
// pour revenir).

import { h } from '../ui/dom.js';
import { GeoFrame, FRAME_PAGE } from './annuaire-geo-frame.js';
import { geoKey } from './annuaire-geo.js';

export const COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright';
// Les jetons de la charte (css/gfs.css) que le cadre reprend, tels que la page les résout (thème clair ou sombre).
const TOKENS = Object.freeze(['--surface', '--surface-sunken', '--text', '--text-muted', '--border', '--border-strong', '--accent', '--accent-solid',
  '--on-accent']);

// Les couleurs de GFS, résolues pour le thème courant : { '--text': '#1b2430', … } (rien quand la page ne sait pas les lire).
export function tokensOf(doc) {
  const view = doc && doc.defaultView;
  if (!view || typeof view.getComputedStyle !== 'function') return {};
  const style = view.getComputedStyle(doc.documentElement);
  return Object.fromEntries(TOKENS.map(name => [name, String(style.getPropertyValue(name) || '').trim()]).filter(([, value]) => value));
}

// Un repère tel que le cadre le reçoit. `bare` : un lieu seul, sans décompte de personnes (la carte d'un annuaire des lieux,
// js/annuaire/annuaire-places-map.js) ; son nom dit tout.
export const pointMessage = (point, t) => ({ id: point.id, name: point.name, n: point.n, lat: point.lat, lng: point.lng, dim: point.dim, here: point.here,
  ...(point.bare ? { bare: true } : {}), label: point.bare ? point.name : `${point.name} · ${t('an.count', { n: point.n })}` });

const openTab = url => { globalThis.open(url, '_blank', 'noopener,noreferrer'); };

export class GeoMap {
  #o;
  #frame = null;
  #refs;
  #key = '';
  #points = new Map();
  #go = null;
  #status = 'loading'; // 'loading', 'ready' ou 'fail'
  #t = null;

  // opts : { doc, url (la page du cadre), channel, tiles, open(adresse), escape() (le clavier revient à la page : sur le bouton « Carte ») }
  constructor(opts = {}) {
    this.#o = { doc: globalThis.document, url: new URL(FRAME_PAGE, import.meta.url).href, open: openTab, escape: () => {}, ...opts };
    const note = h('p', { class: 'an-note an-pl-mapnote', role: 'status' });
    const view = h('div', { class: 'an-pl-vp an-pl-geovp', dataset: { fk: 'plan-geo-map' } }, note);
    this.#refs = { view, note };
    this.element = h('figure', { class: 'an-pl-map an-pl-geomap' }, view);
  }

  get status() { return this.#status; }

  // Montre les repères `points` (js/annuaire/annuaire-geo.js : `geoPoints`). `t` : les textes ; `go(id)` : aller au lieu d'un repère choisi.
  show({ t, points, go }) {
    this.#t = t;
    this.#go = go;
    this.#points = new Map(points.map(point => [point.id, point]));
    const key = geoKey(points);
    const fit = key !== this.#key;
    this.#key = key;
    if (!this.#frame) this.#open();
    this.#refs.view.setAttribute('aria-label', t('an.geo.label'));
    this.#paintNote();
    this.#frame.post({ type: 'show', points: points.map(point => pointMessage(point, t)), fit,
    labels: { map: t('an.geo.label'), zoomIn: t('an.plan.zoomIn'), zoomOut: t('an.plan.zoomOut'), attribution: t('an.geo.attribution'),
      tiles: t('an.geo.tilesFail') },
    tokens: tokensOf(this.#o.doc) });
  }

  // La carte n'est plus montrée : le cadre est retiré (la page, Leaflet et les tuiles ne se chargent plus), le prochain affichage en refait un.
  release() {
    if (this.#frame) this.#frame.close();
    this.#frame = null;
    this.#key = '';
    this.#status = 'loading';
  }

  #open() {
    const { doc, url, channel, tiles } = this.#o;
    this.#status = 'loading';
    this.#frame = new GeoFrame({ doc, url, channel, tiles, title: this.#t('an.geo.frame'), on: event => this.#event(event) });
    this.#refs.view.prepend(this.#frame.element); // avant la note : celle-ci se voit par-dessus tant qu'elle n'est pas masquée
  }

  #event(event) {
    if (event.type === 'ready') this.#set('ready');
    else if (event.type === 'fail') this.#set('fail');
    else if (event.type === 'pick') { if (this.#points.has(event.id) && this.#go) this.#go(event.id); }
    else if (event.type === 'link') this.#o.open(COPYRIGHT_URL);
    else if (event.type === 'escape') this.#o.escape(); // Échap n'est pas vu depuis le cadre, et un cadre qu'on focalise garde le clavier : la page le reprend
  }

  #set(status) {
    this.#status = status;
    this.#paintNote();
  }

  #paintNote() {
    const { note } = this.#refs;
    note.hidden = this.#status === 'ready';
    note.textContent = this.#status === 'fail' ? this.#t('an.geo.failed') : this.#t('an.geo.loading');
  }
}
