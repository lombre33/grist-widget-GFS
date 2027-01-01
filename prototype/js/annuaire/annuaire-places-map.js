// La vue « Carte » d'un annuaire des lieux (module Annuaire, demande du porteur du 01/01/2027 : « inventorier des lieux à la fois sur une carte et dans un
// tableur » ; choix du même jour : « Carte, puis export My Maps »). La même liste que le tableau, recherche et filtres compris, posée sur OpenStreetMap : un
// repère par lieu qui a une position, un clic ouvre sa fiche. C'est un cinquième bouton de la barre des vues (`map`, js/annuaire/annuaire-tools.js), grisé dans
// un annuaire de personnes ; le « Plan » reste où il était (grisé dans un annuaire de lieux).
//
// Rien ne se charge avant le geste : la vue dit d'abord ce qui sortira du navigateur (la bibliothèque de carte depuis cdn.jsdelivr.net, les tuiles depuis
// tile.openstreetmap.org) et « Afficher la carte » le lance ; le cadre (js/annuaire/annuaire-geo-map.js) n'existe que tant que la carte est montrée. Le choix
// vaut pour la page ouverte : rien n'est écrit dans le document ni gardé dans le navigateur. Les lieux sans position ne disparaissent pas : ils se disent, un
// bouton ouvre la fiche de chacun (jamais une impasse). Les repères : js/annuaire/annuaire-places-points.js. Le bouton « Exporter pour My Maps » est dans la
// barre, avant comme après le geste (le fichier ne demande aucun réseau) : js/annuaire/annuaire-places-export.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/empty.js';
import { syncChildren } from '../ui/sync-children.js';
import { GeoMap } from './annuaire-geo-map.js';
import { placesMapPoints, placesMapWhy, UNPLACED_SHOWN } from './annuaire-places-points.js';

let accepted = false; // la personne a pressé « Afficher la carte » dans cette page : la carte se montre tout de suite les fois suivantes

export class PlacesMap {
  #geo = new GeoMap({ escape: () => this.#focusBody() });
  #refs;
  #last = null; // le dernier état montré : « Afficher la carte » redessine le volet sans attendre la fenêtre

  constructor() {
    this.#refs = { status: h('span', { class: 'an-count' }), tools: h('div', { class: 'an-org-tools' }), saveLabel: h('span', { class: 'an-tb-t' }),
      filters: h('div', { class: 'an-org-fbar' }),
      body: h('div', { class: 'an-pl-body', tabindex: '-1', dataset: { fk: 'pmap-body' } }) };
    this.#refs.save = h('button', { type: 'button', class: 'btn an-tbtn', dataset: { pm: 'export', fk: 'pmap-export' } }, icon('download'),
      this.#refs.saveLabel);
    this.element = h('div', { class: 'an-plan an-pmap' }, h('div', { class: 'an-org-bar' }, this.#refs.status, h('span', { class: 'an-grow' }),
      h('div', { class: 'an-org-tools' }, this.#refs.save, this.#refs.tools)),
      this.#refs.filters, this.#refs.body);
    this.element.addEventListener('click', event => this.#press(event));
  }

  // L'endroit des boutons que la fenêtre ajoute à la barre (les filtres, « Écrire ») et celui de la barre des filtres.
  get tools() { return this.#refs.tools; }

  get filters() { return this.#refs.filters; }

  // Un autre annuaire, ou la vue quittée : le cadre est retiré (la page, Leaflet et les tuiles ne sont plus demandés).
  reset() { this.#geo.release(); }

  // Dessine les lieux que l'annuaire montre. `state` : { t, data (la lecture : `places.plan`, `people`), people (les lieux que l'annuaire montre), selected (la
  // ligne du lieu dont la fiche est ouverte, ou null), send: { go(lieu) : ouvrir la fiche d'un lieu } }.
  paint(state) {
    const { t, data, people, selected } = state;
    this.#last = state;
    const found = placesMapPoints(data.places && data.places.plan, people, selected || 0);
    const why = placesMapWhy(found, people.length, data.people.length);
    this.#refs.status.textContent = why || !accepted ? '' : t('an.pm.placed', { n: found.points.length });
    this.#exportButton(t, people.length);
    const area = this.#area(state, found, why);
    if (area !== this.#geo.element) this.#geo.release();
    syncChildren(this.#refs.body, [area, more(t, found.more), unplacedNote(t, found.unplaced)].filter(Boolean));
  }

  // Le bouton d'export : son nom, et grisé avec sa raison quand la liste est vide (jamais masqué).
  #exportButton(t, count) {
    const { save } = this.#refs;
    const label = t('an.pm.export');
    const why = count ? t('an.pm.exportTip') : t('an.pm.exportNone');
    this.#refs.saveLabel.textContent = label;
    save.title = why;
    save.setAttribute('aria-label', label);
    save.setAttribute('aria-disabled', count ? 'false' : 'true');
  }

  // Ce qui prend la place principale : la carte, ou ce qui explique qu'il n'y en a pas (rien à poser, ou pas encore le geste).
  #area({ t, send }, found, why) {
    if (why) return none(why === 'an.geo.none' ? t('an.pm.noneTitle') : t(why), why === 'an.geo.none' ? t(why) : '');
    if (!accepted) return this.#consent(t);
    this.#geo.show({ t, points: found.points, go: id => send && send.go && send.go(id) });
    return this.#geo.element;
  }

  // Avant le geste : ce qui sort du navigateur, puis le bouton qui le permet.
  #consent(t) {
    return h('div', { class: 'an-pm-none', dataset: { fk: 'pmap-consent' } }, emptyState({ glyph: 'map', title: t('an.pm.readyTitle'), text: t('an.pm.consent'),
      actions: h('button', { type: 'button', class: 'btn', dataset: { fk: 'pmap-accept' }, on: { click: () => this.#accept() } }, icon('map'),
        t('an.pm.show')) }));
  }

  // Le clavier sur le volet (après « Afficher la carte », ou en sortant de la carte par Échap : un cadre qu'on focalise garde les touches, la page doit les
  // reprendre).
  #focusBody() {
    const { body } = this.#refs;
    if (body.focus) body.focus();
  }

  // « Afficher la carte » : le choix vaut pour la page ouverte.
  #accept() {
    accepted = true;
    if (this.#last) this.paint(this.#last);
    this.#focusBody();
  }

  #press(event) {
    const button = event.target.closest('[data-pm]');
    if (!button || !this.#last) return;
    if (button.dataset.pm === 'export') {
      if (this.#last.people.length && this.#last.send && this.#last.send.myMaps) this.#last.send.myMaps(this.#last.people);
    } else if (button.dataset.pm === 'open' && this.#last.send && this.#last.send.go) this.#last.send.go(Number(button.dataset.id));
  }
}

// Rien à poser sur la carte : un écran vide, qui dit quoi faire.
const none = (title, text) => h('div', { class: 'an-pm-none', dataset: { fk: 'pmap-none' } }, emptyState({ glyph: 'map', title, text }));

// Les lieux que le cadre ne peut pas prendre (plus de 500 repères).
const more = (t, n) => (n ? h('p', { class: 'an-note', dataset: { fk: 'pmap-more' } }, t('an.pm.more', { n })) : null);

// Les lieux montrés qui n'ont pas de position : ce qui manque, puis un bouton par lieu (les premiers) qui ouvre sa fiche.
function unplacedNote(t, list) {
  if (!list.length) return null;
  const shown = list.slice(0, UNPLACED_SHOWN);
  return h('div', { class: 'an-pm-unplaced', dataset: { fk: 'pmap-unplaced' } }, h('p', { class: 'an-note' }, t('an.pm.unplaced', { n: list.length })),
    h('div', { class: 'an-pm-names' }, ...shown.map(place => h('button', { type: 'button', class: 'btn xs', title: place.name,
      dataset: { pm: 'open', id: String(place.id), fk: `pmap-un:${place.id}` } }, place.name)),
    list.length > shown.length ? h('span', { class: 'an-note' }, t('an.pm.unplacedMore', { n: list.length - shown.length })) : null));
}
