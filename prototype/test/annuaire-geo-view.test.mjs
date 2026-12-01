// Le bouton « Carte » du plan des bâtiments et ce qu'il fait au volet (lot 5 ; choix du porteur du 01/12 : « une case dans le réglage de l'annuaire »). Sans la case du
// réglage, ou sans lieu positionné, ou à un cran que l'image du plan couvre mieux (étage, local), le bouton est grisé avec sa raison, jamais masqué. Pressé, il met la
// carte à la place de l'image du plan ; le cadre n'existe que tant que la carte est montrée, et un volet qui se redessine (la recherche) ne le retire pas : un cadre
// qu'on déplace se recharge. Sans navigateur : le cadre isolé, Leaflet et les tuiles se mesurent dans le vrai Grist (labo/run-annuaire-plan.mjs, section 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';

installFakeDocument();

const { readConfig, mapOn } = await import('../js/annuaire/annuaire-config.js');
const { planOf } = await import('../js/annuaire/annuaire-plan.js');
const { PlanView } = await import('../js/annuaire/annuaire-plan-view.js');

const { t } = createI18n('fr');
const places = (extra = {}) => ({
  id: [1, 2, 3, 4, 5, 6, 7],
  Name: ['Siège', 'Bâtiment A', 'Étage 1', 'Bureau 101', 'Bâtiment B', 'Lyon', 'Annexe'],
  Kind: ['Site', 'Building', 'Floor', 'Room', 'Building', 'Site', 'Site'],
  Parent: [0, 1, 2, 3, 1, 0, 0],
  Lat: [0, 45.75, 0, 0, 45.76, 45.7, 0],
  Lng: [0, 4.85, 0, 0, 4.86, 4.8, 0],
  ...extra,
});
const planOn = extra => planOf(readConfig({ name: 'Nom', plan: { table: 'Directory_Places', office: 'Bureau', map: true } }), 'Personnes',
  { Personnes: { id: [1, 2], Nom: ['A', 'B'], Bureau: [4, 5] }, Directory_Places: places(extra) });
const people = [{ row: 1, name: 'A', levels: [], title: '', avatar: 0 }, { row: 2, name: 'B', levels: [], title: '', avatar: 0 }];

const walk = (node, found = []) => { found.push(node); for (const child of node.children || []) if (typeof child !== 'string') walk(child, found); return found; };
const byClass = (node, name) => walk(node).filter(each => (each.className || '').split(' ').includes(name));
const button = view => byClass(view.element, 'an-pl-mapbtn')[0];
const frames = view => walk(view.element).filter(each => each.tag === 'iframe' || each.tagName === 'iframe' || each.className === 'an-pl-geoframe');
const state = (extra = {}) => ({ t, plan: planOn(), people, current: 0, here: 0, selected: null, masked: new Set(), imageWhy: '', geoOption: true, send: { image: () => {}, trace: () => {}, go: () => {} }, ...extra });
// Un clic à la vraie manière du volet : par délégation, depuis le bouton.
const click = (view, target) => view.element.children.find(child => child.className.split(' ').includes('an-pl-body')).listeners.click.forEach(fn => fn({ target: { closest: () => target } }));

test('la case du réglage : « plan.map » se lit dans la configuration, éteinte par défaut, et seule la valeur vraie l\'allume', () => {
  assert.equal(mapOn(readConfig({ name: 'Nom', plan: { table: 'Directory_Places' } })), false);
  assert.equal(mapOn(readConfig({ name: 'Nom', plan: { table: 'Directory_Places', map: true } })), true);
  assert.equal(mapOn(readConfig({ name: 'Nom', plan: { table: 'Directory_Places', map: 'oui' } })), false, 'ni un texte ni un nombre ne valent « vrai »');
  assert.equal(mapOn(readConfig({ name: 'Nom', plan: { table: 'Directory_Places', map: 1 } })), false);
  assert.equal(mapOn(readConfig({ name: 'Nom' })), false);
});

test('sans la case du réglage, « Carte » est grisé avec sa raison, gardé à sa place ; un clic ne montre aucune carte et ne crée aucun cadre', () => {
  const view = new PlanView();
  view.show(state({ geoOption: false }));
  const grey = button(view);
  assert.ok(grey, 'grisé, jamais masqué');
  assert.deepEqual([grey.attrs['aria-disabled'], grey.dataset.act, grey.dataset.why, grey.attrs['aria-pressed']], ['true', 'plan-note', t('an.geo.off'), 'false']);
  assert.equal(grey.dataset.pl, undefined, 'rien à presser');
  click(view, grey);
  assert.equal(byClass(view.element, 'an-pl-geomap').length, 0);
  assert.equal(frames(view).length, 0, 'aucun cadre : ni la page, ni Leaflet, ni les tuiles ne sont demandés');
  view.reset();
});

test('à un étage ou un local, ou quand aucun lieu n\'a de position, « Carte » est grisé avec la raison qui convient', () => {
  const view = new PlanView();
  view.show(state({ current: 3 }));
  assert.equal(button(view).dataset.why, t('an.geo.deep'), 'l\'étage se voit sur son plan');
  view.show(state({ current: 4 }));
  assert.equal(button(view).dataset.why, t('an.geo.deep'));
  view.show(state({ current: 7, plan: planOn() }));
  assert.equal(button(view).dataset.why, t('an.geo.none'), 'un site sans coordonnées, sans lieu positionné au-dessus ni dessous');
  view.show(state({ plan: planOn({ Lat: [0, 0, 0, 0, 0, 0, 0], Lng: [0, 0, 0, 0, 0, 0, 0] }) }));
  assert.equal(button(view).dataset.why, t('an.geo.none'));
  view.reset();
});

test('ouvert, « Carte » se presse : la carte prend la place du plan (un seul cadre), se presse de nouveau pour revenir et retire le cadre', () => {
  const view = new PlanView();
  view.show(state());
  const open = button(view);
  assert.deepEqual([open.dataset.pl, open.attrs['aria-pressed'], open.dataset.act], ['geo-toggle', 'false', undefined]);
  assert.notEqual(open.attrs['aria-disabled'], 'true');
  assert.equal(frames(view).length, 0, 'la carte n\'est pas montrée avant le geste');
  click(view, open);
  assert.equal(button(view).attrs['aria-pressed'], 'true');
  assert.equal(byClass(view.element, 'an-pl-geomap').length, 1);
  assert.equal(frames(view).length, 1);
  assert.ok(byClass(view.element, 'an-pl-body')[0].className.includes('has-map'));
  click(view, button(view));
  assert.equal(button(view).attrs['aria-pressed'], 'false');
  assert.equal(byClass(view.element, 'an-pl-geomap').length, 0);
  assert.equal(frames(view).length, 0, 'revenue au plan : le cadre est retiré');
  view.reset();
});

test('un volet qui se redessine pendant que la carte est montrée garde le même cadre (un cadre déplacé se recharge) ; un lieu sans carte possible la retire', () => {
  const view = new PlanView();
  view.show(state());
  click(view, button(view));
  const [frame] = frames(view);
  view.show(state({ people: people.slice(0, 1), filtered: true }));
  assert.equal(frames(view)[0], frame, 'même nœud : la page du cadre n\'est pas rechargée');
  view.show(state({ current: 3 }));
  assert.equal(frames(view).length, 0, 'un étage : la carte ne s\'y montre plus, le cadre part');
  assert.equal(button(view).attrs['aria-pressed'], 'false', 'grisé, il ne se dit pas pressé');
  view.show(state({ current: 0 }));
  assert.equal(frames(view).length, 1, 'la personne n\'a pas éteint la carte : elle revient avec le cran qui la permet');
  view.reset();
  assert.equal(frames(view).length, 0);
  view.show(state());
  assert.equal(frames(view).length, 0, 'un autre annuaire : la carte repart éteinte');
  view.reset();
});

test('sans fonction d\'envoi (`send`), la vue montre et éteint la carte sans rien casser', () => {
  const view = new PlanView();
  view.show(state({ send: null }));
  assert.doesNotThrow(() => click(view, button(view)));
  assert.equal(frames(view).length, 1);
  assert.doesNotThrow(() => click(view, button(view)));
  assert.equal(frames(view).length, 0);
  view.reset();
});
