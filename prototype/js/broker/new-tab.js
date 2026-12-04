// Un fichier ou un dossier dans un nouvel onglet du navigateur (demande du porteur, 04/12 : « un clic molette dans l'explorateur et dans la barre flottante » ;
// étude et mesures : faits vérifiés 248). GFS est un widget dans la page de Grist : un nouvel onglet rouvre tout le document Grist, et c'est le GFS de ce
// nouvel onglet qui doit ouvrir le fichier. Deux choses passent d'un onglet à l'autre :
//   - l'adresse de la page de Grist qui porte GFS : celle du jeton (`…/o/<équipe>/api/docs/<document>`, bâtie sur l'adresse d'accueil du serveur) devient
//     `…/o/<équipe>/doc/<document>/p/<page>`, où `<page>` est la vue de la section de GFS (`_grist_Views_section.parentId`, le `/p/N` de la page : mesuré) ;
//     sans `/p/N`, Grist ouvre la première page, où GFS n'est pas ;
//   - ce qu'il faut ouvrir : un souvenir court dans le `localStorage` de GFS (clé `gfs.ouvrir.<document>.<table>`, la même forme que le souvenir de la reprise,
//     js/broker/resume-place.js, avec l'heure `at`). Le cadre de GFS est dans la même partition du navigateur dans les deux onglets (même page de Grist),
//     donc le nouvel onglet le lit ; il le jette dès qu'il l'a lu et refuse un souvenir de plus d'une minute (`takeHandoff`, appelé par js/broker/resume.js
//     avant tout autre départ : il passe avant le souvenir de l'onglet, le réglage de la vue et la racine, même quand « Rouvrir au rechargement » est coupé).
// L'onglet s'ouvre avec `noopener` : sans lui, le navigateur lui copie le `sessionStorage` de celui-ci, donc le souvenir de « Rouvrir au rechargement », et le
// nouvel onglet relancerait tout seul le fichier de l'onglet d'origine (mesuré). Avec `noopener`, `window.open` rend `null` : un blocage par le navigateur ne
// se voit pas, le souvenir expire alors tout seul.
//
// L'ouverture doit partir dans le geste de la personne (un navigateur refuse une fenêtre qui n'en vient pas) : l'adresse est lue une fois (dix minutes), le
// premier geste attend cette lecture, les suivants ouvrent sans rien attendre. Du code sans accès à la page : le contrôleur donne ce qu'il sait (`c`), la
// fenêtre est donnée à la construction.
//
// c : le contrôleur (js/controller.js) : `fullAccess`, `identity`, `viewOptions.locate()`, `port.doc.fetchTable`, `transfer.baseUrl()`, `resume.handoff()`,
//   `lockOf`, `unlock`, `notice`, `t`.

import { slotKey, parseMemory, serializeMemory } from './resume-place.js';
import { earlyFields } from './resume-early.js';

export const HANDOFF_PREFIX = 'gfs.ouvrir.';
export const HANDOFF_MAX_AGE_MS = 60000;
const CLOCK_SKEW_MS = 5000; // un souvenir « du futur » de quelques secondes : l'horloge n'a pas bougé d'un onglet à l'autre, mais on ne s'y fie pas plus
const ADDRESS_MAX_AGE_MS = 10 * 60 * 1000;
const SECTIONS = '_grist_Views_section';

export const handoffKey = (doc, table) => slotKey(doc, table, HANDOFF_PREFIX);

// L'adresse de la page `view` du document que désigne l'adresse REST `base`, ou `null` (adresse inattendue, page inconnue).
export function pageAddress(base, view) {
  if (typeof base !== 'string' || !Number.isInteger(view) || view < 1) return null;
  let url;
  try { url = new URL(base); } catch (error) { return null; }
  const found = /^https?:$/.test(url.protocol) ? /^(.*)\/api\/docs\/([^/]+)\/?$/.exec(url.pathname) : null;
  if (!found) return null;
  url.pathname = `${found[1]}/doc/${found[2]}/p/${view}`;
  url.search = '';
  url.hash = '';
  return url.href;
}

// Le souvenir qu'un autre onglet a laissé : un fichier ou une place de l'explorateur, de moins d'une minute ; `null` sinon.
export function readHandoff(raw, now) {
  const memory = parseMemory(raw);
  if (!memory || memory.lieu === 'app' || !Number.isFinite(memory.at)) return null;
  const age = now - memory.at;
  return age >= -CLOCK_SKEW_MS && age <= HANDOFF_MAX_AGE_MS ? memory : null;
}

// Lit le souvenir et le jette (quoi qu'il vaille : un souvenir trop vieux ne doit pas attendre une autre arrivée). `store` : { read(), write(valeur | null) }.
export function takeHandoff(store, now) {
  const raw = store.read();
  if (raw === null) return null;
  store.write(null);
  return readHandoff(raw, now);
}

export class NewTab {
  #c;
  #win;
  #now;
  #ready = null; // { address, store, at } : ce qu'il faut pour ouvrir, tant qu'il est frais
  #reading = null;

  constructor(c, win = window, now = Date.now) {
    this.#c = c;
    this.#win = win;
    this.#now = now;
  }

  // Le fichier `file` dans un nouvel onglet. Rend vrai (ou la promesse de vrai) quand l'onglet est parti, faux quand rien ne s'ouvre ; la phrase dit pourquoi.
  openFile(file) {
    const c = this.#c;
    const lock = c.lockOf(file);
    if (lock) { void c.unlock(lock); return false; }
    const name = file.name || c.t('ex.untitled');
    return this.#launch({ lieu: 'fichier', key: file.key, name: file.name || '', ...earlyFields(file) }, name);
  }

  // Un endroit de l'explorateur (`{ view, path }`) dans un nouvel onglet.
  openPlace(place, name) {
    return this.#launch({ lieu: 'explorateur', view: place.view, path: place.path }, name);
  }

  #launch(record, name) {
    const ready = this.#fresh();
    if (ready) return this.#go(ready, record, name);
    return this.#read().then(found => (found ? this.#go(found, record, name) : false));
  }

  #fresh() {
    return this.#ready && this.#now() - this.#ready.at < ADDRESS_MAX_AGE_MS ? this.#ready : null;
  }

  // Lit l'adresse de la page et le lieu du souvenir (une lecture à la fois) ; dit pourquoi quand ce n'est pas possible.
  #read() {
    this.#reading = this.#reading || this.#gather().finally(() => { this.#reading = null; });
    return this.#reading;
  }

  async #gather() {
    const c = this.#c;
    if (!c.fullAccess) { c.notice(c.t('gfs.needsFullAccess')); return null; }
    try {
      const store = await c.resume.handoff();
      const address = store ? await this.#address() : null;
      if (!store || !address) { c.notice(c.t(store ? 'otab.noPage' : 'otab.noStorage')); return null; }
      this.#ready = { address, store, at: this.#now() };
      return this.#ready;
    } catch (error) {
      c.notice(c.t('otab.noAddress'));
      return null;
    }
  }

  // La page de GFS : sa section (`viewOptions.locate`, qui ne dit que ce dont elle est sûre), la vue de cette section, et l'adresse REST du jeton.
  async #address() {
    const c = this.#c;
    const found = await c.viewOptions.locate();
    if (!found.id) return null;
    const [sections, base] = await Promise.all([c.port.doc.fetchTable(SECTIONS), c.transfer.baseUrl()]);
    const at = sections.id.indexOf(found.id);
    return at < 0 ? null : pageAddress(base, sections.parentId[at]);
  }

  #go({ address, store }, record, name) {
    const c = this.#c;
    const text = serializeMemory({ v: 1, who: c.identity || '', ...record, at: this.#now() });
    if (!store.write(text) || store.read() !== text) { c.notice(c.t('otab.noStorage')); return false; }
    try {
      this.#win.open(address, '_blank', 'noopener');
    } catch (error) {
      store.write(null);
      c.notice(c.t('otab.blocked'));
      return false;
    }
    c.notice(c.t('otab.done', { name }));
    return true;
  }
}
