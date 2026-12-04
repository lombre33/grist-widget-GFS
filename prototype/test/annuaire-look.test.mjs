// L'apparence de l'annuaire (04/12, lot 1 : « que l'annuaire ressemble à celui du PUI », maquette validée) : ce que la configuration garde (`look`, `card`, `tint`), la teinte
// de chaque champ, le liseré, et ce qu'une carte « Vitrine » écrit pour une personne (js/annuaire/annuaire-look.js, annuaire-vitrine.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOOK_DEFAULT, LOOK_STYLES, TINTS, TINT_TOKEN, readLook, isVitrine, fieldTints, ribbonOf } from '../js/annuaire/annuaire-look.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { cardSections, cardFactory, rowFactory, listClass } from '../js/annuaire/annuaire-vitrine.js';
import { personCard, personRow } from '../js/annuaire/annuaire-panes.js';
import { searchKeys } from '../js/annuaire/annuaire-keys.js';
import { createI18n, STRING_TABLES as STRINGS } from '../js/i18n/i18n.js';

const t = createI18n('fr').t;
const en = createI18n('en').t;

test('sans rien choisi, l’apparence est « Classique » : la carte d’aujourd’hui, rien d’allumé que le liseré et la pastille', () => {
  assert.deepEqual(readLook(undefined), { style: 'classic', colors: false, ribbon: true, pills: true });
  assert.deepEqual(readLook(null), readLook({}));
  assert.deepEqual(readLook([1, 2]), readLook({}), 'une liste n’est pas une apparence');
  assert.deepEqual(readLook('vitrine'), readLook({}));
  assert.equal(readConfig({ name: 'Nom' }).look.style, 'classic');
  assert.equal(isVitrine(readConfig({ name: 'Nom' })), false);
});

test('une valeur inconnue (une version plus récente) reprend le défaut, jamais d’exception', () => {
  assert.equal(readLook({ style: 'mosaique' }).style, 'classic');
  assert.deepEqual(readLook({ style: 'vitrine', colors: 'oui', ribbon: 0, pills: null }), { style: 'vitrine', colors: false, ribbon: true, pills: true });
  assert.deepEqual(readLook({ style: 'vitrine', colors: true, ribbon: false, pills: false }), { style: 'vitrine', colors: true, ribbon: false, pills: false });
  assert.ok(LOOK_STYLES.includes(LOOK_DEFAULT.style));
});

test('l’apparence se garde telle quelle : lue, écrite, relue donne la même chose', () => {
  const source = { name: 'Nom', look: { style: 'vitrine', colors: true, ribbon: false, pills: true },
    fields: [{ col: 'Service', filter: true, card: true, tint: 'green' }, { col: 'Ville', card: true }] };
  const first = readConfig(source);
  assert.equal(first.look.style, 'vitrine');
  assert.equal(isVitrine(first), true);
  assert.deepEqual(readConfig(JSON.parse(JSON.stringify(first))), first);
  assert.deepEqual(readConfig(JSON.stringify(first)), first, 'la configuration vient de la table en texte');
});

test('« Carte » et « Teinte » ne s’écrivent que réglés : une configuration d’avant se réécrit à l’identique', () => {
  const old = readConfig({ name: 'Nom', fields: [{ col: 'Service', filter: true }, { col: 'Ville', list: true }] });
  for (const field of old.fields) {
    assert.equal(Object.hasOwn(field, 'card'), false);
    assert.equal(Object.hasOwn(field, 'tint'), false);
  }
  const set = readConfig({ name: 'Nom', fields: [{ col: 'Service', card: true, tint: 'purple' }, { col: 'Ville', card: false, tint: 'rose' }, { col: 'Poste', card: 'oui' }] });
  assert.deepEqual([set.fields[0].card, set.fields[0].tint], [true, 'purple']);
  assert.equal(Object.hasOwn(set.fields[1], 'card'), false, '« Carte » éteinte ne s’écrit pas');
  assert.equal(Object.hasOwn(set.fields[1], 'tint'), false, 'une teinte inconnue est ignorée');
  assert.equal(Object.hasOwn(set.fields[2], 'card'), false, 'seul « vrai » allume la carte');
});

test('chaque champ de la carte prend sa teinte : celle qu’on a choisie, sinon la suivante que les autres n’ont pas prise', () => {
  const fields = [{ col: 'A', card: true }, { col: 'B', card: true, tint: 'blue' }, { col: 'C', card: true }, { col: 'D' }];
  const tints = fieldTints(fields);
  assert.deepEqual([...tints.keys()], ['A', 'B', 'C'], 'un champ hors carte n’a pas de teinte');
  assert.equal(tints.get('B'), 'blue');
  assert.equal(tints.get('A'), 'purple', 'le bleu est pris par B : « Auto » saute au violet');
  assert.equal(tints.get('C'), 'orange');
  assert.deepEqual([...fieldTints([{ col: 'A', card: true }, { col: 'B', card: true }, { col: 'C', card: true }]).values()], ['blue', 'purple', 'orange']);
  assert.equal(fieldTints(undefined).size, 0);
});

test('après la septième, « Auto » reprend au début ; deux champs qui veulent la même teinte l’ont tous les deux', () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ col: `C${i}`, card: true }));
  assert.deepEqual([...fieldTints(many).values()], [...TINTS, 'blue', 'purple']);
  const same = fieldTints([{ col: 'A', card: true, tint: 'red' }, { col: 'B', card: true, tint: 'red' }]);
  assert.deepEqual([...same.values()], ['red', 'red']);
});

test('le liseré prend la teinte de chaque champ de la carte, de gauche à droite ; une seule : unie ; aucune : rien', () => {
  assert.equal(ribbonOf(new Map()), '');
  assert.equal(ribbonOf(new Map([['A', 'green']])), 'var(--t-grid)');
  assert.equal(ribbonOf(new Map([['A', 'blue'], ['B', 'purple'], ['C', 'orange']])), 'linear-gradient(90deg, var(--t-doc), var(--t-email), var(--t-slides))');
  assert.equal(ribbonOf(new Map([['A', 'blue'], ['B', 'blue']])), 'var(--t-doc)', 'une teinte en double ne se répète pas dans le dégradé');
  for (const tint of TINTS) assert.ok(TINT_TOKEN[tint], `un jeton pour ${tint}`);
});

const CTX = (over = {}) => ({ t, locale: 'fr', genres: { Service: 'choice', Ville: 'text', Actif: 'bool', Notes: 'text' }, filters: {},
  look: readLook({ style: 'vitrine', colors: true }),
  config: readConfig({ name: 'Nom', fields: [{ col: 'Service', filter: true, card: true }, { col: 'Ville', filter: true, card: true }, { col: 'Actif', filter: true, card: true },
    { col: 'Notes', card: false }] }), ...over });
const withTints = ctx => ({ ...ctx, tints: fieldTints(ctx.config.fields) });
const PERSON = { row: 7, name: 'Camille Durand', fields: { Service: ['Finances'], Ville: ['Lyon', 'Paris'], Actif: ['true'], Notes: ['à voir'] } };

test('une carte Vitrine a une section par champ « Carte » qui a une valeur chez la personne, avec sa teinte', () => {
  const sections = cardSections(PERSON, withTints(CTX()));
  assert.deepEqual(sections.map(section => section.col), ['Service', 'Ville', 'Actif'], '« Notes » n’est pas sur la carte');
  assert.deepEqual(sections.map(section => section.tint), ['blue', 'purple', 'orange']);
  assert.deepEqual(sections[1].pills.map(pill => pill.text), ['Lyon', 'Paris']);
  assert.equal(sections[2].pills[0].text, 'Oui', 'un booléen se dit dans la langue');
  const empty = cardSections({ ...PERSON, fields: { Service: [], Ville: ['Lyon'] } }, withTints(CTX()));
  assert.deepEqual(empty.map(section => section.col), ['Ville'], 'un champ sans valeur n’a pas de section');
});

test('une pastille filtre d’un clic seulement si son champ est réglé « Filtre », d’un genre qui s’y prête, et si la case est allumée', () => {
  const [service, city, active] = cardSections(PERSON, withTints(CTX()));
  assert.equal(service.pills[0].clickable, true);
  assert.equal(city.pills[0].clickable, false, 'le texte libre ne filtre pas');
  assert.equal(active.pills[0].clickable, true, 'un booléen se filtre');
  const off = cardSections(PERSON, withTints(CTX({ look: readLook({ style: 'vitrine', pills: false }) })));
  assert.equal(off[0].pills[0].clickable, false, 'la case « pastille qui filtre » éteinte');
  const noFilter = CTX({ config: readConfig({ name: 'Nom', fields: [{ col: 'Service', card: true }] }) });
  assert.equal(cardSections(PERSON, withTints(noFilter))[0].pills[0].clickable, false, 'un champ qui n’est pas « Filtre »');
});

test('une pastille dont le filtre est déjà choisi se dit active', () => {
  const ctx = withTints(CTX({ filters: { Service: new Set(['Finances']), Ville: new Set(['Paris']) } }));
  const [service, city] = cardSections(PERSON, ctx);
  assert.equal(service.pills[0].active, true);
  assert.deepEqual(city.pills.map(pill => pill.active), [false, true]);
  assert.equal(cardSections(PERSON, withTints(CTX({ filters: undefined })))[0].pills[0].active, false, 'aucun filtre');
});

test('sans « une couleur par champ », les sections n’ont pas de teinte : tout garde la couleur d’accent', () => {
  const ctx = CTX({ look: readLook({ style: 'vitrine', colors: false }) });
  const sections = cardSections(PERSON, { ...ctx, tints: new Map() });
  assert.deepEqual(sections.map(section => section.tint), ['', '', '']);
});

test('l’annuaire garde la carte d’aujourd’hui tant que le style Vitrine n’est pas choisi', () => {
  const classic = readConfig({ name: 'Nom', fields: [{ col: 'Service', card: true }] });
  assert.equal(cardFactory({ t, locale: 'fr', config: classic, genres: {}, filters: {} }), personCard);
  const vitrine = readConfig({ name: 'Nom', look: { style: 'vitrine' }, fields: [{ col: 'Service', card: true }] });
  const make = cardFactory({ t, locale: 'fr', config: vitrine, genres: {}, filters: {} });
  assert.notEqual(make, personCard);
  assert.equal(typeof make, 'function');
});

test('la liste dit sa forme : la grille des cartes, celle de la Vitrine, les colonnes réglées, les lieux ; une ligne n’est jamais une carte', () => {
  const classic = readConfig({ name: 'Nom' });
  const vitrine = readConfig({ name: 'Nom', look: { style: 'vitrine' } });
  assert.equal(listClass({ cards: false, config: classic, columns: [], places: false }), 'an-list');
  assert.equal(listClass({ cards: true, config: classic, columns: [], places: false }), 'an-list an-grid');
  assert.equal(listClass({ cards: true, config: vitrine, columns: [], places: false }), 'an-list an-grid is-vitrine');
  assert.equal(listClass({ cards: false, config: vitrine, columns: [{}], places: true }), 'an-list has-cols is-places', 'la liste garde ses lignes même en Vitrine');
  assert.equal(rowFactory(false, { config: vitrine }), personRow);
  assert.equal(rowFactory(true, { t, locale: 'fr', config: classic, genres: {}, filters: {} }), personCard);
});

test('↓ depuis la recherche va à la première personne, que ce soit une ligne, une carte ou le nom d’une carte Vitrine ; rien quand la liste est cachée', () => {
  const calls = [];
  const first = { focus: () => calls.push('focus') };
  const list = { hidden: false, querySelector: selector => (/\.an-vc-open/.test(selector) && /\.an-person/.test(selector) ? first : null) };
  const event = key => ({ key, preventDefault: () => calls.push('prevent') });
  searchKeys(event('ArrowDown'), list);
  assert.deepEqual(calls, ['prevent', 'focus']);
  calls.length = 0;
  searchKeys(event('ArrowUp'), list);
  searchKeys(event('ArrowDown'), { ...list, hidden: true });
  assert.deepEqual(calls, []);
});

const css = name => readFileSync(new URL(`../css/${name}`, import.meta.url), 'utf8');
const rule = (text, selector) => (text.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`)) || [])[1] || '';

test('la grille de la Vitrine donne à chaque rangée la hauteur de sa carte : la carte coupe ses coins (minimum automatique 0), sans cela les cartes s’écrasent puis se recouvrent', () => {
  const look = css('annuaire-look.css');
  assert.match(rule(look, '.an-grid.is-vitrine'), /grid-auto-rows:\s*max-content/, 'mesuré dans un vrai Grist (04/12) : cartes à 2 px, puis posées les unes sur les autres');
  assert.match(rule(look, '.an-vcard'), /overflow:\s*hidden/, 'la garde n’est pas vide : la carte coupe bien ses coins');
});

test('« Champs de la fiche » a deux colonnes de plus (Carte, Teinte) : la ligne fixe « Nom, e-mail, téléphone, poste » passe à la ligne au lieu d’être coupée', () => {
  const base = css('annuaire.css');
  assert.match(rule(base, '.an-frow.is-locked .an-f-name'), /white-space:\s*normal/);
  const columns = rule(base, '.an-frow').match(/grid-template-columns:([^;]*);/)[1].trim().split(/\s+/);
  assert.equal(columns.length, 9, 'le nom, le type, Colonne, Liste, Filtre, Carte, Teinte, les gestes : huit colonnes (« minmax(0, 1fr) » compte pour deux mots)');
});

test('les textes de l’apparence existent dans les deux langues, avec les mêmes clés, et les noms des sept teintes', () => {
  const keys = lang => Object.keys(STRINGS[lang]).filter(key => /^an\.(look|tint|vc)\.|^an\.tab\.look$|^an\.fld\.(col\.(card|tint)|card|tint)/.test(key)).sort();
  assert.ok(keys('fr').length >= 20, 'les clés sont là');
  assert.deepEqual(keys('en'), keys('fr'));
  for (const key of keys('fr')) assert.ok(String(STRINGS.fr[key]).trim() && String(STRINGS.en[key]).trim(), key);
  for (const tint of TINTS) {
    assert.notEqual(t(`lk.c.${tint}`), `lk.c.${tint}`, `un nom français pour ${tint}`);
    assert.notEqual(en(`lk.c.${tint}`), `lk.c.${tint}`, `un nom anglais pour ${tint}`);
  }
  assert.equal(t('an.look.vitrine'), 'Vitrine');
  assert.equal(en('an.look.vitrine'), 'Showcase');
});
