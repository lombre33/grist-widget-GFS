// L'apparence de l'annuaire (04/12, lot 1 : « que l'annuaire ressemble à celui du PUI », maquette validée) : ce que la configuration garde (`look`, `card`, `tint`), la teinte
// de chaque champ, le liseré, et ce qu'une carte « Vitrine » écrit pour une personne (js/annuaire/annuaire-look.js, annuaire-vitrine.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LOOK_DEFAULT, LOOK_STYLES, LAYOUTS, LOGO_SIZES, COLS_CHOICES, HEAD_MAX, TINTS, TINT_TOKEN, readLook, isVitrine, isWide, fieldTints, ribbonOf, barLook } from '../js/annuaire/annuaire-look.js';
import { readConfig } from '../js/annuaire/annuaire-config.js';
import { cardSections, cardFactory, rowFactory, frameList, asideText } from '../js/annuaire/annuaire-vitrine.js';
import { personCard, personRow } from '../js/annuaire/annuaire-panes.js';
import { searchKeys } from '../js/annuaire/annuaire-keys.js';
import { hasHead } from '../js/annuaire/annuaire-vitrine-head.js';
import { bandLogos, bandNodes, BAND_MAX } from '../js/annuaire/annuaire-vitrine-band.js';
import { logoFilter } from '../js/annuaire/annuaire-logo-filter.js';
import { isSwitch } from '../js/annuaire/annuaire-filter-panel.js';
import { createI18n, STRING_TABLES as STRINGS } from '../js/i18n/i18n.js';

const t = createI18n('fr').t;
const en = createI18n('en').t;

test('sans rien choisi, l’apparence est « Classique » : la carte d’aujourd’hui, rien d’allumé que le liseré et la pastille', () => {
  assert.deepEqual(readLook(undefined), { style: 'classic', layout: 'side', colors: false, ribbon: true, pills: true, title: '', subtitle: '', slogan: '', count: false, logos: false, aside: '', toggle: false, logoSize: 's', cols: 0 });
  assert.deepEqual(readLook(null), readLook({}));
  assert.deepEqual(readLook([1, 2]), readLook({}), 'une liste n’est pas une apparence');
  assert.deepEqual(readLook('vitrine'), readLook({}));
  assert.equal(readConfig({ name: 'Nom' }).look.style, 'classic');
  assert.equal(isVitrine(readConfig({ name: 'Nom' })), false);
});

test('une valeur inconnue (une version plus récente) reprend le défaut, jamais d’exception', () => {
  assert.equal(readLook({ style: 'mosaique' }).style, 'classic');
  assert.deepEqual(readLook({ style: 'vitrine', colors: 'oui', ribbon: 0, pills: null }), { ...LOOK_DEFAULT, style: 'vitrine' });
  assert.deepEqual(readLook({ style: 'vitrine', colors: true, ribbon: false, pills: false }), { ...LOOK_DEFAULT, style: 'vitrine', colors: true, ribbon: false, pills: false });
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

test('la disposition est « avec fiche » tant qu’on n’a pas choisi « Cartes larges » ; une valeur inconnue reprend « avec fiche »', () => {
  assert.deepEqual(LAYOUTS, ['side', 'wide']);
  assert.equal(readLook({}).layout, 'side');
  assert.equal(readLook({ layout: 'wide' }).layout, 'wide');
  assert.equal(readLook({ layout: 'mosaique' }).layout, 'side');
  assert.equal(readLook({ layout: true }).layout, 'side');
  assert.equal(isWide(readConfig({ name: 'Nom', look: { layout: 'wide' } })), true);
  assert.equal(isWide(readConfig({ name: 'Nom' })), false);
  assert.equal(isWide(null), false);
  assert.equal(isVitrine(readConfig({ name: 'Nom', look: { layout: 'wide' } })), false, 'style et disposition sont indépendants');
});

test('l’en-tête : trois textes libres rognés à leur longueur et vides au départ ; le nombre en pastille éteint ; un texte qui n’en est pas un est ignoré', () => {
  const look = readLook({ title: '  Collectif Horizon  ', subtitle: 'x'.repeat(500), slogan: 42, count: true });
  assert.equal(look.title, 'Collectif Horizon', 'les blancs de bord ne sont pas gardés');
  assert.equal(look.subtitle.length, HEAD_MAX.subtitle);
  assert.equal(look.slogan, '', 'un nombre n’est pas un slogan');
  assert.equal(look.count, true);
  assert.deepEqual([LOOK_DEFAULT.title, LOOK_DEFAULT.subtitle, LOOK_DEFAULT.slogan, LOOK_DEFAULT.count], ['', '', '', false]);
  const saved = readConfig(JSON.stringify(readConfig({ name: 'Nom', look: { style: 'vitrine', layout: 'wide', title: 'T', subtitle: 'S', slogan: 'G', count: true } })));
  assert.deepEqual([saved.look.layout, saved.look.title, saved.look.subtitle, saved.look.slogan, saved.look.count], ['wide', 'T', 'S', 'G', true], 'écrit, relu : la même chose');
});

test('la liste dit sa forme : la grille des cartes, celle de la Vitrine, les colonnes réglées, les lieux ; une ligne n’est jamais une carte', () => {
  const classic = readConfig({ name: 'Nom' });
  const vitrine = readConfig({ name: 'Nom', look: { style: 'vitrine' } });
  const framed = shape => { const list = { className: '', vars: {}, dataset: {}, style: { setProperty(name, value) { list.vars[name] = value; } } }; frameList(list, shape); return list; };
  assert.equal(framed({ cards: false, config: classic, columns: [], places: false }).className, 'an-list');
  assert.equal(framed({ cards: true, config: classic, columns: [], places: false }).className, 'an-list an-grid');
  assert.equal(framed({ cards: true, config: vitrine, columns: [], places: false }).className, 'an-list an-grid is-vitrine');
  const columns = framed({ cards: false, config: vitrine, columns: [{}], places: true });
  assert.equal(columns.className, 'an-list has-cols is-places', 'la liste garde ses lignes même en Vitrine');
  assert.equal(columns.vars['--n'], '1', 'le nombre de colonnes réglées');
  assert.deepEqual(framed({ cards: true, config: vitrine, columns: [], places: false }).dataset, { logo: 's' }, 'la taille des logos, sans nombre de colonnes réglé');
  const sized = readConfig({ name: 'Nom', look: { style: 'vitrine', logoSize: 'l', cols: 3 } });
  assert.deepEqual(framed({ cards: true, config: sized, columns: [], places: false }).dataset, { logo: 'l', cols: '3' }, 'au plus 3 cartes par ligne, logos grands');
  assert.deepEqual(framed({ cards: false, config: sized, columns: [], places: false }).dataset, {}, 'la liste et le Classique ne portent rien');
  assert.deepEqual(framed({ cards: true, config: readConfig({ name: 'Nom', look: { logoSize: 'l', cols: 3 } }), columns: [], places: false }).dataset, {}, 'Classique : rien');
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

test('l’en-tête n’existe que s’il a quelque chose à dire : un texte au moins, ou la pastille du nombre', () => {
  assert.equal(hasHead(readLook({ style: 'vitrine' })), false);
  assert.equal(hasHead(readLook({ title: 'T' })), true);
  assert.equal(hasHead(readLook({ slogan: 'G' })), true);
  assert.equal(hasHead(readLook({ count: true })), true);
});

test('« Cartes larges » : la hiérarchie s’efface, la fiche s’ouvre dans le volet de droite, à côté des cartes (retour du 14/12 : plein écran elle faisait vide)', () => {
  const look = css('annuaire-look.css');
  const views = ':is\\(\\[data-view="list"\\], \\[data-view="cards"\\]\\)';
  const find = tail => look.match(new RegExp(`\\.an-body\\[data-layout="wide"\\]${tail}\\s*\\{([^}]*)\\}`));
  assert.match(find(`${views} \\.an-tree`)[1], /display:\s*none/, 'la hiérarchie : ses niveaux restent des filtres');
  assert.match(find(`\\[data-side="true"\\]${views}`)[1], /grid-template-columns:\s*minmax\(0, 1fr\) minmax\(200px, 250px\)/, 'les cartes, puis la fiche à leur droite');
  assert.match(look, /@container an \(min-width: 781px\) \{\s*\.an-body\[data-layout="wide"\]\[data-side="true"\][^{]*\{[^}]*minmax\(300px, 380px\)/, 'plus large à grand cadre');
  assert.match(look, /@container an \(max-width: 540px\) \{\s*\.an-body\[data-layout="wide"\]\[data-side="true"\][^{]*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\);/,
    'un cadre étroit : la fiche prend la place des cartes, comme partout');
  assert.doesNotMatch(look, /\[data-layout="wide"\][^{]*\.an-main\s*\{[^}]*visibility:\s*hidden/, 'les cartes ne se cachent plus sous la fiche');
  assert.doesNotMatch(look, /\[data-layout="wide"\][^{]*:is\(\.an-main, \.an-side\)/, 'la fiche et les cartes ne se superposent plus');
  assert.match(look, /\.mod-body\.an-body\[data-layout="wide"\]/, 'la colonne unique l’emporte sur les règles du cadre étroit');
});

test('l’en-tête d’un cadre bas tient sur une ligne sans que la pastille du nombre soit recouverte par le sous-titre', () => {
  const look = css('annuaire-look.css');
  assert.match(look, /@media \(max-height: 520px\) \{[\s\S]*?\.an-vh-count \{ flex: none; \}/, 'mesuré dans un vrai Grist (09/12) : le sous-titre passait sur la pastille');
  assert.match(look, /@media \(max-height: 520px\) \{[\s\S]*?\.an-vh-t \{[^}]*overflow: hidden/);
});

const NODE = (name, logo, ch = []) => ({ id: name, name, level: 0, own: [], count: 0, ch, logo, logoAt: null });

test('le bandeau de logos : ceux de la hiérarchie dans son ordre, puis ceux des personnes, chaque image une seule fois', () => {
  const data = { tree: NODE('Racine', 0, [NODE('Direction A', 11, [NODE('Service A1', 12)]), NODE('Direction B', 13), NODE('Direction C', 0)]),
    people: [{ name: 'Camille', logo: 11 }, { name: 'Sacha', logo: 21 }, { name: 'Robin', logo: 0 }, { name: 'Alex', logo: 21 }] };
  assert.deepEqual(bandLogos(data), [{ id: 11, name: 'Direction A', level: 0 }, { id: 12, name: 'Service A1', level: 0 }, { id: 13, name: 'Direction B', level: 0 },
    { id: 21, name: 'Sacha', level: -1 }],
    'le logo que des personnes partagent avec leur structure n’est dit qu’une fois, sous le nom de la structure');
  assert.deepEqual(bandLogos({ tree: null, people: [] }), [], 'rien à montrer, rien d’écrit');
  assert.deepEqual(bandLogos({ people: [{ name: 'Camille', logo: 5 }] }), [{ id: 5, name: 'Camille', level: -1 }]);
  assert.ok(BAND_MAX >= 12, 'un bandeau de quelques logos, jamais un seul');
});

test('le bandeau n’existe que dans la vue « Cartes », en style Vitrine, case allumée ; sans image prête (ou sans logo), il ne s’écrit pas', () => {
  const data = { tree: NODE('Racine', 0, [NODE('Direction A', 11)]), people: [] };
  const on = { look: readLook({ style: 'vitrine', logos: true }) };
  assert.deepEqual(bandNodes({ cards: false, config: on, data, t }), [], 'pas en liste');
  assert.deepEqual(bandNodes({ cards: true, config: { look: readLook({ style: 'classic', logos: true }) }, data, t }), [], 'pas en Classique');
  assert.deepEqual(bandNodes({ cards: true, config: { look: readLook({ style: 'vitrine' }) }, data, t }), [], 'case éteinte');
  assert.deepEqual(bandNodes({ cards: true, config: on, data, t }), [], 'les images ne sont pas prêtes : aucune pastille blanche vide');
  assert.equal(readLook({ logos: true }).logos, true);
  assert.equal(readLook({ logos: 'oui' }).logos, false);
  assert.equal(readConfig(JSON.stringify(readConfig({ name: 'Nom', look: { style: 'vitrine', logos: true } }))).look.logos, true, 'écrit, relu : la même chose');
});

test('« Bandeau de logos » : à la fin de la liste, un filet au-dessus, les logos à la suite ; la case se grise avec sa raison et son bouton', () => {
  const look = css('annuaire-look.css');
  assert.match(rule(look, '.an-vb'), /grid-column:\s*1 \/ -1/, 'sur toute la largeur de la grille des cartes');
  assert.match(rule(look, '.an-vb'), /flex-wrap:\s*wrap/, 'les logos passent à la ligne, jamais coupés');
  assert.match(rule(look, '.an-vb'), /border-top:\s*1px solid var\(--border\)/);
  const source = readFileSync(new URL('../js/annuaire/annuaire-setup-look.js', import.meta.url), 'utf8');
  assert.match(source, /an\.look\.logosNeed/, 'sans logo réglé, la phrase dit quoi faire');
  assert.match(source, /an\.look\.logosNeedBtn/, 'et porte le bouton qui mène à « Personnes » (jamais d’impasse)');
  assert.match(t('an.look.logosMore', { n: 1 }), /1 autre logo$/);
  assert.match(t('an.look.logosMore', { n: 3 }), /3 autres logos$/);
  assert.match(en('an.look.logosMore', { n: 1 }), /1 more logo$/);
  assert.match(en('an.look.logosMore', { n: 3 }), /3 more logos$/);
});

test('la ligne à côté de l’e-mail : la clé d’un champ, vide au départ, rognée ; ce qui n’est pas un texte est ignoré ; écrite puis relue, la même', () => {
  assert.equal(LOOK_DEFAULT.aside, '');
  assert.equal(readLook({ aside: '  Bureau  ' }).aside, 'Bureau');
  assert.equal(readLook({ aside: 'x'.repeat(500) }).aside.length, HEAD_MAX.aside);
  assert.equal(readLook({ aside: 12 }).aside, '');
  assert.equal(readConfig(JSON.stringify(readConfig({ name: 'Nom', look: { style: 'vitrine', aside: 'Bureau' } }))).look.aside, 'Bureau');
  assert.equal(hasHead(readLook({ aside: 'Bureau' })), false, 'ce n’est pas un texte de l’en-tête');
});

test('la ligne libre s’écrit à côté de l’adresse, avec le nom du champ pour qui lit à voix haute ; rien sans valeur, sans champ ou sans réglage', () => {
  const config = readConfig({ name: 'Nom', look: { style: 'vitrine', aside: 'Ville' }, fields: [{ col: 'Ville', label: 'Site' }, { col: 'Service' }] });
  const ctx = { ...CTX({ config }), look: config.look };
  const person = { ...PERSON, email: 'camille@exemple.fr', fields: { ...PERSON.fields, Ville: ['Lyon', 'Paris'] } };
  assert.deepEqual(asideText(person, ctx), { label: 'Site', text: 'Lyon, Paris' }, 'le nom du champ (son libellé) puis les valeurs, séparées par une virgule');
  assert.deepEqual(asideText({ ...person, fields: { Ville: [] } }, ctx), null, 'une personne sans valeur : rien');
  assert.deepEqual(asideText(person, { ...ctx, look: { ...config.look, aside: '' } }), null, 'aucun réglage : rien');
  assert.deepEqual(asideText(person, { ...ctx, look: { ...config.look, aside: 'Disparu' } }), null, 'un champ qui n’est plus dans l’annuaire : rien, jamais d’exception');
  const booleans = { ...ctx, genres: { ...ctx.genres, Ville: 'bool' } };
  assert.deepEqual(asideText({ ...person, fields: { Ville: ['true'] } }, booleans), { label: 'Site', text: 'Oui' }, 'les valeurs s’écrivent comme celles des pastilles');
  const source = readFileSync(new URL('../js/annuaire/annuaire-vitrine.js', import.meta.url), 'utf8');
  assert.match(source, /mail, aside, tel/, 'la ligne libre est juste à côté de l’adresse, avant le numéro');
});

test('la barre des filtres reprend l’apparence : l’interrupteur éteint au départ, les points seulement en Vitrine avec « une couleur par champ »', () => {
  assert.equal(LOOK_DEFAULT.toggle, false);
  assert.equal(readLook({ toggle: true }).toggle, true);
  assert.equal(readLook({ toggle: 'oui' }).toggle, false, 'ce qui n’est pas un booléen reprend le défaut');
  const fields = [{ col: 'Service', card: true }, { col: 'Ville', card: true }, { col: 'Notes' }];
  const make = look => barLook(readConfig({ name: 'Nom', look, fields }));
  assert.deepEqual(make({ style: 'vitrine', toggle: true, colors: true }), { toggle: true, tints: new Map([['Service', 'blue'], ['Ville', 'purple']]) }, 'la teinte de chaque champ de la carte, pas des autres');
  assert.deepEqual([...make({ style: 'vitrine', toggle: true }).tints], [], 'sans « une couleur par champ » : pas de point');
  assert.deepEqual(make({ style: 'classic', toggle: true, colors: true }), { toggle: false, tints: new Map() }, 'le style Classique ne change rien à la barre');
  assert.equal(readConfig(JSON.stringify(readConfig({ name: 'Nom', look: { style: 'vitrine', toggle: true } }))).look.toggle, true, 'écrit, relu : la même chose');
});

test('un filtre est un interrupteur quand c’est un filtre de champ qui a exactement deux valeurs ; un niveau de la hiérarchie, un seuil ou trois valeurs : un menu', () => {
  const option = (genre, values) => ({ col: 'x', label: 'x', genre, values: values.map(value => ({ value, count: 1 })) });
  assert.equal(isSwitch(option('bool', ['true', 'false'])), true);
  assert.equal(isSwitch(option('choice', ['Titulaire', 'Contractuel'])), true);
  assert.equal(isSwitch(option('ref', ['A', 'B'])), true);
  assert.equal(isSwitch(option('bool', ['true'])), false, 'une seule valeur : un menu');
  assert.equal(isSwitch(option('choice', ['A', 'B', 'C'])), false, 'trois valeurs : un menu');
  assert.equal(isSwitch(option('text', ['Pôle A', 'Pôle B'])), false, 'un niveau de la hiérarchie n’est pas un interrupteur');
  assert.equal(isSwitch(option('min', ['5', '10'])), false, 'un seuil non plus');
});

test('l’interrupteur remplace l’autre valeur et se retire d’un second clic ; la case se grise avec sa raison et son bouton, comme les autres', () => {
  const window_ = readFileSync(new URL('../js/annuaire/annuaire-window-filters.js', import.meta.url), 'utf8'); // les gestes des filtres, sortis de la fenêtre le 17/12
  assert.match(window_, /switchFilter\(col, value\) \{[\s\S]*?only \? new Set\(\) : new Set\(\[value\]\)/, 'un seul segment choisi à la fois, le même clic le retire');
  assert.match(readFileSync(new URL('../js/annuaire/annuaire-actions.js', import.meta.url), 'utf8'), /'filter-switch': \(window_, data\) => window_\.filterGestures\.switchFilter\(data\.col, data\.value\)/);
  const source = readFileSync(new URL('../js/annuaire/annuaire-setup-look.js', import.meta.url), 'utf8');
  assert.match(source, /an\.look\.toggleNeed/, 'sans barre, la phrase dit pourquoi');
  assert.match(source, /an\.look\.toggleNeedBtn/, 'et porte le bouton qui met les filtres en barre (jamais d’impasse)');
  const look = css('annuaire-look.css');
  assert.match(css('controls.css'), /:is\([^)]*\.an-fseg-b[^)]*\)\[aria-pressed="true"\][^{]*\{ background: var\(--accent-soft\)/, 'le segment choisi prend l’accent (la forme commune des groupes)');
  assert.match(rule(look, '.an-fdot[data-tint="blue"]'), /var\(--t-doc\)/, 'les points reprennent les teintes de la charte par leurs jetons');
  assert.match(css('acces.css'), /renforcee"\] :is\([^)]*\.an-fseg,[^)]*\) \{ --seg-h: calc\(var\(--target\)/, 'l’ambiance renforcée agrandit aussi l’interrupteur');
});

test('la barre des filtres reste en haut d’une colonne étroite : le fil et la barre sont un seul bloc, qui colle en haut quand la colonne défile d’un bloc', () => {
  const main = css('annuaire.css');
  assert.match(rule(main, '.an-main-head'), /display:\s*contents/, 'à large, le bloc n’existe pas pour la mise en page : les deux rangées restent celles de la colonne');
  assert.match(main, /@container an \(max-width: 540px\) \{[\s\S]*?\.an-main:not\(\[data-view="org"\]\) \.an-main-head \{[^}]*position:\s*sticky;\s*top:\s*0/, 'à 540 px et moins : collé en haut');
  assert.match(main, /\.an-main > \[hidden\], \.an-main-head > \[hidden\] \{ display: none; \}/, 'le fil se cache toujours en organigramme et en plan (le blocage `hidden` vaut aussi dans le bloc)');
  const refs = readFileSync(new URL('../js/annuaire/annuaire-window-refs.js', import.meta.url), 'utf8');
  assert.match(refs, /head: h\('div', \{ class: 'an-main-head' \}, crumb, fbar\)/, 'le bloc porte le fil puis la barre');
  assert.match(readFileSync(new URL('../js/annuaire/annuaire-window.js', import.meta.url), 'utf8'), /refs\.main\.append\(refs\.head, refs\.list,/);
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

test('la taille des logos et le nombre de cartes par ligne : le défaut est celui d’avant ; une valeur inconnue reprend le défaut ; écrit, relu, la même chose', () => {
  assert.deepEqual([LOOK_DEFAULT.logoSize, LOOK_DEFAULT.cols], ['s', 0], 'petits logos, autant de cartes que la place en donne : rien ne change tant qu’on ne choisit pas');
  assert.deepEqual(LOGO_SIZES, ['s', 'm', 'l']);
  assert.deepEqual(COLS_CHOICES, [0, 1, 2, 3, 4]);
  for (const size of LOGO_SIZES) assert.equal(readLook({ logoSize: size }).logoSize, size);
  for (const cols of COLS_CHOICES) assert.equal(readLook({ cols }).cols, cols);
  for (const bad of ['xl', 'l ', 3, null, true, undefined]) assert.equal(readLook({ logoSize: bad }).logoSize, 's', `taille ${JSON.stringify(bad)}`);
  for (const bad of [5, -1, 2.5, '3', null, true, NaN]) assert.equal(readLook({ cols: bad }).cols, 0, `colonnes ${JSON.stringify(bad)}`);
  const saved = readConfig(JSON.stringify(readConfig({ name: 'Nom', look: { style: 'vitrine', logoSize: 'l', cols: 2 } })));
  assert.deepEqual([saved.look.logoSize, saved.look.cols], ['l', 2]);
});

test('le logo d’une structure filtre l’annuaire sur elle, au niveau qui le porte ; celui d’une personne reste une image', () => {
  const config = { levels: [{ label: 'Pôle', path: ['P'] }, { label: 'Direction', path: ['D'] }] };
  const filters = { '@L1': new Set(['Vie étudiante']) };
  const ctx = { t, config, filters };
  const one = logoFilter(1, 'Vie étudiante', ctx);
  assert.equal(one.col, '@L1', 'la clé du filtre du niveau (celle de la case « Direction » des filtres)');
  assert.equal(one.value, 'Vie étudiante');
  assert.equal(one.active, true, 'déjà choisi : le bouton est allumé');
  assert.equal(one.tabStop, true);
  assert.equal(one.title, t('an.vc.filterBy', { name: 'Direction', value: 'Vie étudiante' }));
  assert.equal(logoFilter(0, 'Numérique', ctx).active, false, 'un autre nom, un autre niveau : pas allumé');
  assert.equal(logoFilter(0, 'Numérique', { t, config, filters: null }).active, false, 'sans filtre du tout');
  assert.equal(logoFilter(1, 'Vie étudiante', ctx, false).tabStop, false, 'une carte où le clavier ne va pas garde ses boutons hors du Tab');
  assert.equal(logoFilter(-1, 'Camille', ctx), null, 'le logo d’une personne (ou d’une table que la hiérarchie ne suit pas)');
  assert.equal(logoFilter(5, 'X', ctx), null, 'un niveau qui n’existe plus');
  assert.equal(logoFilter(1, '', ctx), null, 'sans nom de structure, rien à filtrer');
  assert.equal(logoFilter(undefined, 'X', ctx), null);
  assert.equal(logoFilter(0, 'X', { t, config: {}, filters }), null, 'sans niveaux');
});
