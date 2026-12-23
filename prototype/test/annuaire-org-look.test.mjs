// L'apparence de l'organigramme (08/12 : « laisser quelques options pour personnaliser l'affichage, choix couleur, style… » ; 22/12 : cinq cartes harmonisées,
// Classique, Vitrine, Détaillée, Profil, Étiquette) : ce que la configuration garde (`look.org`, les réglages d'avant compris), ce que les cartes montrent, leur
// taille dans la mise en page, la teinte de chaque carte, les traits, le contenu des cartes et le réglage (vignettes, choix grisés avec leur raison). Du code pur
// sur un faux document ; le dessin à 700 × 400, la souris et les deux thèmes se mesurent sous Firefox (test/annuaire-organigramme-firefox.mjs) et dans le vrai
// Grist (labo/run-annuaire-organigramme.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n, STRING_TABLES as STRINGS } from '../js/i18n/i18n.js';

installFakeDocument();

const { ORG_DEFAULT, ORG_STYLES, ORG_COLORS, ORG_LINES, ORG_FLOWS, ORG_WEIGHTS, ORG_SIZES, ORG_CORNERS, ORG_RELIEFS, ORG_VISUALS, ORG_NUMBERS, ORG_FLAGS,
  ORG_AUTO, ORG_BOXES, BAND_HEAD, BAND_CREW, readOrgLook, shown, orgGeometry, tintOf, orgRules } = await import('../js/annuaire/annuaire-org-look.js');
const { needsEdges, edgePaths } = await import('../js/annuaire/annuaire-org-edges.js');
const { layoutOrg, CREW } = await import('../js/annuaire/annuaire-org.js');
const { structureCard, personCard, lineageOf, orgFieldLabel } = await import('../js/annuaire/annuaire-org-card.js');
const { readConfig } = await import('../js/annuaire/annuaire-config.js');
const { TINTS } = await import('../js/annuaire/annuaire-look.js');
const { orgBlocks, orgAct } = await import('../js/annuaire/annuaire-setup-org.js');
const { stylePreview } = await import('../js/annuaire/annuaire-setup-org-previews.js');

const t = createI18n('fr').t;
const look = over => readOrgLook({ ...ORG_DEFAULT, ...over });
const leaf = (id, extra = {}) => ({ id, ch: [], card: {}, ...extra });
const crewOf = (...ids) => ids.map(id => leaf(id));

test('sans rien choisir : la carte Classique, aucune couleur, équerre, trait normal, ombre, coins arrondis', () => {
  assert.deepEqual(readOrgLook(undefined), ORG_DEFAULT);
  assert.deepEqual([ORG_DEFAULT.style, ORG_DEFAULT.color, ORG_DEFAULT.lines, ORG_DEFAULT.weight], ['classic', 'none', 'elbow', 'mid']);
  assert.deepEqual([ORG_DEFAULT.size, ORG_DEFAULT.corners, ORG_DEFAULT.relief, ORG_DEFAULT.number], ['m', 'round', 'shadow', 'pill']);
  assert.deepEqual(readOrgLook(null), readOrgLook({}));
  assert.deepEqual(readOrgLook([1]), readOrgLook({}), 'une liste n\'est pas une apparence');
  assert.deepEqual(readConfig({ name: 'Nom' }).look.org, ORG_DEFAULT);
  assert.equal(readConfig({ name: 'Nom' }).look.style, 'classic', 'l\'apparence des cartes de la vue « Cartes » ne bouge pas');
});

test('une valeur inconnue (une version plus récente) reprend le défaut, jamais d\'exception', () => {
  const read = readOrgLook({ style: 'mosaique', color: 'arc-en-ciel', tint: 'rose', lines: 'zigzag', flow: 'en diagonale', weight: 'gras', size: 'xl', corners: 'ovale',
    relief: 'gravé', visual: 'hexagone', number: 'camembert', resp: 'oui', contact: 1, field: 12, lineColor: 'oui', nameInk: 1, dots: null });
  assert.deepEqual(read, ORG_DEFAULT);
  for (const style of ORG_STYLES) assert.equal(readOrgLook({ style }).style, style);
  for (const color of ORG_COLORS) assert.equal(readOrgLook({ color }).color, color);
  for (const lines of ORG_LINES) assert.equal(readOrgLook({ lines }).lines, lines);
  for (const weight of ORG_WEIGHTS) assert.equal(readOrgLook({ weight }).weight, weight);
  for (const flow of ORG_FLOWS) assert.equal(readOrgLook({ flow }).flow, flow);
  for (const size of ORG_SIZES) assert.equal(readOrgLook({ size }).size, size);
  for (const corners of ORG_CORNERS) assert.equal(readOrgLook({ corners }).corners, corners);
  for (const relief of ORG_RELIEFS) assert.equal(readOrgLook({ relief }).relief, relief);
  for (const visual of ORG_VISUALS) assert.equal(readOrgLook({ visual }).visual, visual);
  for (const number of ORG_NUMBERS) assert.equal(readOrgLook({ number }).number, number);
  assert.equal(readOrgLook({ field: 'x'.repeat(500) }).field.length, 100);
});

test('les réglages d\'avant restent lus : « Compacte » est l\'Étiquette, « Bandeau » la Vitrine à bandeau plein avec les personnes dans la carte', () => {
  assert.equal(readOrgLook({ style: 'compact' }).style, 'label');
  const band = readOrgLook({ style: 'band', center: true, avatar: true, count: true, sub: true });
  assert.deepEqual([band.style, band.banner, band.inside, band.center, band.visual, band.number, band.type], ['vitrine', true, true, true, '', 'pill', true]);
  assert.equal(readOrgLook({ style: 'band', banner: false }).banner, false, 'ce qui est déjà choisi gagne');
  assert.equal(readOrgLook({ count: false }).number, 'none');
  assert.equal(readOrgLook({ avatar: false }).visual, 'none');
  assert.deepEqual([readOrgLook({ sub: false }).type, readOrgLook({ sub: false }).resp], [false, false]);
});

test('l\'apparence se garde telle quelle : lue, écrite, relue donne la même chose, avec les champs de la vue « Cartes »', () => {
  const org = { style: 'detail', color: 'branch', tint: 'purple', lines: 'curve', flow: 'right', weight: 'thin', size: 'l', corners: 'soft', relief: 'flat',
    visual: 'face', number: 'gauge', resp: false, contact: true, field: 'Bureau', lineColor: true, nameInk: true, banner: false, inside: false, center: false,
    type: false, names: true, dots: true };
  const first = readConfig({ name: 'Nom', look: { style: 'vitrine', colors: true, org } });
  assert.deepEqual(first.look.org, org);
  assert.equal(first.look.style, 'vitrine');
  assert.deepEqual(readConfig(JSON.parse(JSON.stringify(first))), first);
  assert.deepEqual(readConfig(JSON.stringify(first)), first, 'la configuration vient de la table en texte');
});

test('ce que les cartes montrent : chaque style a ses valeurs de départ, ses bornes (Profil rond sans jauge, Étiquette sur une ligne)', () => {
  const of = over => shown(look(over));
  assert.deepEqual([of({}).visual, of({}).resp, of({}).contact], ['none', false, false], 'Classique : sobre');
  assert.deepEqual([of({ style: 'vitrine' }).visual, of({ style: 'vitrine' }).contact], ['round', true]);
  assert.deepEqual([of({ style: 'detail' }).visual, of({ style: 'detail' }).resp, of({ style: 'detail' }).contact], ['square', true, true]);
  assert.deepEqual([of({ style: 'profile' }).visual, of({ style: 'profile' }).resp, of({ style: 'profile' }).contact], ['round', true, false]);
  assert.equal(of({ style: 'classic', visual: 'face' }).visual, 'face', 'le choix gagne sur le style');
  assert.equal(of({ style: 'profile', visual: 'square' }).visual, 'round');
  assert.equal(of({ style: 'profile', visual: 'none' }).visual, 'round');
  assert.equal(of({ style: 'profile', number: 'gauge' }).number, 'pill');
  assert.equal(of({ style: 'profile', number: 'text' }).number, 'text');
  const one = of({ style: 'label', number: 'text', resp: true, contact: true, type: true, field: 'Bureau' });
  assert.deepEqual([one.number, one.type, one.resp, one.contact, one.field], ['pill', false, false, false, '']);
  assert.equal(of({ style: 'label', number: 'none' }).number, 'none');
  assert.deepEqual([of({ style: 'classic', banner: true, inside: true }).banner, of({ style: 'classic', inside: true }).inside], [false, false], 'à la Vitrine seule');
  assert.deepEqual([of({ style: 'vitrine', banner: true, inside: true }).banner, of({ style: 'vitrine', inside: true }).inside], [true, true]);
});

test('la taille des cartes : celle du style, à la taille choisie, et celles que le dessin mesure ; la carte à personnes dedans n\'est que son entête', () => {
  const classic = orgGeometry(ORG_DEFAULT);
  assert.deepEqual(classic.box, { w: ORG_BOXES.classic.w, h: ORG_BOXES.classic.h, gx: ORG_BOXES.classic.gx, gy: ORG_BOXES.classic.gy });
  assert.equal(classic.head(true), ORG_BOXES.classic.h);
  assert.deepEqual([orgGeometry(look({ style: 'label' })).box.w, orgGeometry(look({ style: 'label' })).box.h], [228, 40]);
  assert.ok(orgGeometry(look({ size: 's' })).box.w < classic.box.w && classic.box.w < orgGeometry(look({ size: 'l' })).box.w);
  const measured = orgGeometry(ORG_DEFAULT, { card: 120, person: 70 });
  assert.equal(measured.box.h, 120);
  assert.equal(measured.crew.h, 70);
  assert.equal(orgGeometry(ORG_DEFAULT).crew.h, ORG_BOXES.classic.person, 'sans mesure, celle du style');
  const inside = orgGeometry(look({ style: 'vitrine', inside: true }), { card: 110, head: 60 });
  assert.equal(inside.head(true), 60);
  assert.equal(inside.head(false), 110);
  assert.equal(orgGeometry(look({ style: 'vitrine', inside: true })).head(true), BAND_HEAD);
  assert.equal(orgGeometry(look({ style: 'vitrine', inside: true })).crew.top, BAND_CREW.top);
  assert.equal(orgGeometry(look({ style: 'profile' })).personWidth, 160);
  assert.equal(orgGeometry(ORG_DEFAULT).personWidth, 0);
});

test('la teinte de chaque carte : aucune, une seule, par étage (une personne prend celle de sa structure), par branche', () => {
  const entry = (depth, branch, person = false) => ({ depth, branch, person });
  assert.equal(tintOf(look({ color: 'none' }), entry(2, 1)), '');
  assert.equal(tintOf(look({ color: 'single', tint: 'green' }), entry(0, -1)), 'green', 'la racine aussi, quand tout est d\'une seule teinte');
  const level = look({ color: 'level' });
  assert.deepEqual([0, 1, 2, 3].map(depth => tintOf(level, entry(depth, 0))), ['', 'blue', 'purple', 'orange']);
  assert.equal(tintOf(level, entry(3, 0, true)), 'purple', 'une personne du troisième étage a la teinte de sa structure (le deuxième étage)');
  assert.equal(tintOf(level, entry(8, 0)), TINTS[(8 - 1) % TINTS.length], 'les sept teintes reprennent au début');
  const branch = look({ color: 'branch' });
  assert.deepEqual([-1, 0, 1, 2, 7].map(index => tintOf(branch, entry(2, index))), ['', 'blue', 'purple', 'orange', 'blue']);
});

test('les choix grisés disent pourquoi', () => {
  const rules = orgRules(ORG_DEFAULT);
  assert.deepEqual([rules.tint, rules.lineColor, rules.nameInk, rules.banner, rules.inside, rules.center, rules.type, rules.resp, rules.contact],
    ['an.org.set.needSingle', 'an.org.set.needColor', 'an.org.set.needColor', 'an.org.set.vitrineOnly', 'an.org.set.vitrineOnly', 'an.org.set.needBanner', '', '', '']);
  assert.equal(orgRules(look({ style: 'vitrine' })).banner, '');
  assert.equal(orgRules(look({ style: 'vitrine', banner: true })).center, '');
  const profile = orgRules(look({ style: 'profile' }));
  assert.deepEqual([profile.visual.square, profile.visual.none, profile.visual.round, profile.visual.face], ['an.org.set.roundOnly', 'an.org.set.roundOnly', '', '']);
  assert.deepEqual([profile.number.gauge, profile.number.pill], ['an.org.set.noGauge', '']);
  assert.deepEqual([profile.contact, profile.field, profile.resp], ['an.org.set.noRoom', 'an.org.set.noRoom', '']);
  const one = orgRules(look({ style: 'label' }));
  assert.deepEqual([one.type, one.resp, one.contact, one.field], ['an.org.set.oneLine', 'an.org.set.oneLine', 'an.org.set.oneLine', 'an.org.set.oneLine']);
  assert.deepEqual([one.number.text, one.number.gauge, one.number.pill, one.number.none], ['an.org.set.oneLinePill', 'an.org.set.oneLinePill', '', '']);
  assert.equal(orgRules(look({ color: 'branch' })).tint, 'an.org.set.needSingle');
});

const people = ids => ({ id: 's', ch: [], card: {}, people: crewOf(...ids) });

test('la mise en page de départ : la pile commence à 14 px sous la carte, les personnes sont à la suite', () => {
  const g = orgGeometry(ORG_DEFAULT);
  const layout = layoutOrg([{ id: 'r', ch: [people(['a', 'b'])], card: {} }], { box: g.box, open: new Set(['r']), crew: g.crew, head: g.head });
  const at = id => layout.entries.find(entry => entry.item.id === id);
  const top = g.box.h + g.box.gy;
  assert.equal(at('a').y, top + g.box.h + CREW.top);
  assert.equal(at('b').y - at('a').y, g.crew.h + CREW.gap);
});

test('les personnes dans la carte : l\'entête, la pile dans le cadre mesuré par `stack`, l\'étage d\'en dessous commence sous le cadre', () => {
  const g = orgGeometry(look({ style: 'vitrine', inside: true }), { card: 100, head: 50 });
  const child = { id: 'k', ch: [], card: {} };
  const parent = { id: 's', ch: [child], card: {}, people: crewOf('a', 'b') };
  const layout = layoutOrg([{ id: 'r', ch: [parent], card: {} }], { box: g.box, open: new Set(['r', 's']), crew: g.crew, head: g.head });
  const at = id => layout.entries.find(entry => entry.item.id === id);
  assert.equal(at('r').h, 100, 'sans personne : la carte entière');
  assert.deepEqual([at('s').h, at('s').stack], [50, BAND_CREW.top + 2 * (g.crew.h + BAND_CREW.gap) + BAND_CREW.end]);
  assert.equal(at('a').y, at('s').y + 50 + BAND_CREW.top, 'la pile commence juste sous l\'entête');
  const frameBottom = at('s').y + at('s').h + at('s').stack;
  assert.equal(at('k').y, frameBottom + g.box.gy, 'l\'étage d\'en dessous commence sous le cadre');
  assert.ok(layout.paths.some(path => path.startsWith(`M${at('s').x + g.box.w / 2} ${frameBottom}V`)), 'le trait part du bas du cadre');
});

test('de gauche à droite : un étage de plus à droite garde la place du repli, les personnes commencent plus près de la carte', () => {
  const right = orgGeometry(look({ flow: 'right' }));
  assert.equal(right.box.gy, ORG_BOXES.classic.gy + 14, 'l\'espace entre deux colonnes est celui d\'avant et le bouton de repli');
  assert.equal(right.crew.top, 6);
  assert.equal(orgGeometry(look({ flow: 'down' })).crew.top, CREW.top);
});

test('la mise en page rend la branche de chaque carte (la racine : -1) et chaque lien d\'un parent à un enfant', () => {
  const tree = { id: 'r', card: {}, ch: [{ id: 'a', card: {}, ch: [leaf('a1'), leaf('a2')] }, { id: 'b', card: {}, ch: [leaf('b1')] }] };
  const g = orgGeometry(ORG_DEFAULT);
  const layout = layoutOrg([tree], { box: g.box, open: new Set(['r', 'a', 'b']), crew: g.crew, head: g.head });
  const branches = Object.fromEntries(layout.entries.map(entry => [entry.item.id, entry.branch]));
  assert.deepEqual(branches, { r: -1, a: 0, b: 1, a1: 0, a2: 0, b1: 1 });
  assert.deepEqual(layout.edges.map(edge => `${edge.parent.item.id}>${edge.kid.item.id}`).sort(), ['a>a1', 'a>a2', 'b>b1', 'r>a', 'r>b']);
});

const sample = over => {
  const g = orgGeometry(look(over));
  const kids = ['a', 'b', 'c', 'd'].map(id => leaf(id));
  const layout = layoutOrg([{ id: 'r', card: {}, ch: kids }], { box: g.box, open: new Set(['r']), crew: g.crew, head: g.head });
  return { g, layout, look: look(over) };
};

test('les traits sortent de la mise en page seulement pour les courbes, les droits ou une teinte par branche ou par étage', () => {
  assert.equal(needsEdges(ORG_DEFAULT), false);
  assert.equal(needsEdges(look({ lines: 'curve' })), true);
  assert.equal(needsEdges(look({ lines: 'straight' })), true);
  assert.equal(needsEdges(look({ color: 'branch', lineColor: true })), true);
  assert.equal(needsEdges(look({ color: 'level', lineColor: true })), true);
  assert.equal(needsEdges(look({ color: 'branch', lineColor: false })), false, 'la case « Traits de la couleur » est éteinte');
  assert.equal(needsEdges(look({ color: 'single', lineColor: true })), false, 'une seule teinte : le trait de la mise en page convient, la feuille de style le teinte');
});

test('courbes et droits : un chemin du bas du parent au haut de chaque enfant, à la teinte de l\'enfant', () => {
  for (const lines of ['curve', 'straight']) {
    const { g, layout, look: l } = sample({ lines, color: 'branch', lineColor: true });
    const drawn = edgePaths(layout.edges, g.box, l);
    assert.equal(drawn.length, 4);
    const root = layout.entries.find(entry => entry.item.id === 'r');
    assert.ok(drawn.every(each => each.d.startsWith(`M${root.x + g.box.w / 2} ${root.h}`)), lines);
    assert.deepEqual(drawn.map(each => each.tint), ['blue', 'purple', 'orange', 'green']);
    assert.ok(lines === 'curve' ? drawn.every(each => each.d.includes('C')) : drawn.every(each => each.d.includes('L')));
  }
});

test('équerre teintée : un tronc, la barre découpée entre le parent et chaque enfant, une descente par enfant ; deux teintes ne se superposent jamais', () => {
  const { g, layout, look: l } = sample({ lines: 'elbow', color: 'branch', lineColor: true });
  const drawn = edgePaths(layout.edges, g.box, l);
  const centres = layout.entries.filter(entry => entry.item.id !== 'r').map(entry => entry.x + g.box.w / 2).sort((a, b) => a - b);
  const bars = drawn.filter(each => /^M[\d.]+ [\d.]+H/.test(each.d)).map(each => each.d.match(/^M([\d.]+) [\d.]+H([\d.]+)/).slice(1).map(Number).sort((a, b) => a - b));
  assert.equal(bars.length, 4, 'une pièce de barre par enfant');
  const flat = bars.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < flat.length; i++) assert.ok(flat[i][0] >= flat[i - 1][1] - 0.01, 'aucune pièce n\'en recouvre une autre');
  assert.deepEqual([flat[0][0], flat.at(-1)[1]], [centres[0], centres.at(-1)], 'ensemble, elles font toute la barre');
  assert.equal(drawn.filter(each => /V[\d.]+$/.test(each.d) && !each.d.includes('H')).length, 5, 'le tronc et quatre descentes');
  assert.deepEqual(drawn.filter(each => /^M[\d.]+ [\d.]+V[\d.]+$/.test(each.d)).map(each => each.tint).sort(), ['', 'blue', 'green', 'orange', 'purple']);
});

const walk = (node, found = []) => { found.push(node); for (const child of node.children || []) if (typeof child !== 'string') walk(child, found); return found; };
const all = root => (root ? walk(root) : []);
const withClass = (root, name) => all(root).filter(node => String(node.className).split(/\s+/).includes(name));
const texts = (root, name) => withClass(root, name).map(node => node.textContent);

const boss = { row: 1, name: 'Alex Martin', title: 'Direction', email: 'alex.martin@exemple.fr', phone: '01 02 03 04 05', fields: { Bureau: ['B12'] }, avatar: 0 };
const structure = (extra = {}) => ({ id: 'n', ch: [], pick: { node: 'n' }, card: { title: 'Direction générale', sub: 'Pôle', count: 12, share: 0.5, head: boss.name,
  who: boss, initials: 'AM', avatar: 0, logo: 0, ...extra } });
function card(over, item = structure(), entry = {}) {
  const l = look(over);
  const ctx = { t, look: l, show: shown(l), selected: '', lineage: null, fieldLabel: 'Bureau' };
  return structureCard({ item, stack: 0, ...entry }, ctx);
}

test('la carte Classique : le nom, le type et le nombre, rien d\'autre ; chaque élément se choisit', () => {
  const { body, acts } = card({});
  assert.equal(body.tag, 'button');
  assert.deepEqual([body.dataset.act, body.dataset.id, body.dataset.fk], ['org-pick', 'n', 'oc:n']);
  assert.deepEqual([texts(body, 'an-oc-title'), texts(body, 'an-oc-sub'), texts(body, 'an-pill')], [['Direction générale'], ['Pôle'], ['12']]);
  assert.equal(withClass(body, 'an-oc-vis').length, 0);
  assert.equal(acts, null);
  assert.equal(withClass(body, 'an-oc-resp').length, 0, 'le responsable se demande');
  assert.equal(card({ resp: true }).body.textContent.includes('Alex Martin'), true);
});

test('la Vitrine écrit les contacts du responsable en liens posés sur la carte, jamais dans le bouton', () => {
  const { body, acts } = card({ style: 'vitrine' });
  assert.equal(all(body).filter(node => node.tag === 'a').length, 0, 'un bouton ne porte pas de lien');
  const links = all(acts).filter(node => node.tag === 'a');
  assert.deepEqual(links.map(node => node.attrs.href), ['mailto:alex.martin@exemple.fr', 'tel:0102030405']);
  assert.ok(links.every(node => node.attrs.target === '_blank' && node.attrs.rel === 'noopener'));
  assert.equal(withClass(body, 'an-oc-slot').length, 1, 'la carte réserve leur place');
  assert.deepEqual(texts(body, 'an-oc-vis'), ['DG'], 'les initiales de la structure');
  assert.equal(card({ style: 'vitrine', contact: false }).acts, null);
});

test('la Détaillée : le responsable en pied et les icônes d\'écriture et d\'appel ; sans responsable ni contacts, pas de pied', () => {
  const { body, acts } = card({ style: 'detail' });
  assert.equal(withClass(body, 'an-oc-foot').length, 1);
  assert.deepEqual(texts(body, 'an-oc-resp'), ['Alex Martin']);
  assert.ok(String(acts.className).includes('is-icons'));
  assert.equal(all(acts).filter(node => node.tag === 'a').length, 2);
  const empty = card({ style: 'detail' }, structure({ head: '', who: null, initials: '' }));
  assert.equal(withClass(empty.body, 'an-oc-foot').length, 0);
  assert.equal(empty.acts, null);
});

test('le Profil centre le visuel, le nom, le type, le responsable et le nombre ; l\'Étiquette tient sur une ligne', () => {
  const profile = card({ style: 'profile' });
  assert.equal(profile.acts, null);
  assert.deepEqual([texts(profile.body, 'an-oc-title'), texts(profile.body, 'an-oc-sub'), texts(profile.body, 'an-oc-resp'), texts(profile.body, 'an-pill')],
    [['Direction générale'], ['Pôle'], ['Alex Martin'], ['12']]);
  const one = card({ style: 'label', resp: true, contact: true });
  assert.equal(one.acts, null);
  assert.equal(one.body.textContent, 'DGDirection générale12');
});

test('le nombre : pastille, texte, jauge de sa part, rien ; le champ choisi en « Libellé : valeur »', () => {
  assert.deepEqual(texts(card({ number: 'text' }).body, 'an-oc-num'), ['12 personnes']);
  const gauge = card({ number: 'gauge' }).body;
  assert.deepEqual([withClass(gauge, 'an-oc-track').length, texts(gauge, 'an-oc-num')], [1, ['12']]);
  assert.equal(card({ number: 'none' }).body.textContent.includes('12'), false);
  assert.equal(withClass(card({}, structure({ count: 0 })).body, 'an-pill').length, 0, 'sans personne, pas de pastille');
  assert.deepEqual(texts(card({ field: 'Bureau' }).body, 'an-oc-field'), ['Bureau : B12']);
  assert.equal(withClass(card({ field: 'Étage' }).body, 'an-oc-field').length, 0, 'sans valeur, pas de ligne');
  assert.equal(orgFieldLabel({ look: { org: { field: 'Bureau' } }, fields: [{ col: 'Bureau', label: 'Pièce' }] }), 'Pièce');
  assert.equal(orgFieldLabel({ look: { org: { field: 'Parti' } }, fields: [] }), '');
});

test('la carte d\'une personne : son visage, son nom, son poste ; celle d\'un responsable de l\'organigramme des responsables montre ses propres contacts', () => {
  const person = { item: { id: 'p1', ch: [], card: { title: 'Alex Martin', sub: 'Direction', initials: 'AM', avatar: 0 } }, person: true };
  const body = personCard(person, { t, selected: 'p1', lineage: null }).body;
  assert.equal(body.attrs['aria-pressed'], 'true');
  assert.deepEqual([texts(body, 'an-oc-vis'), texts(body, 'an-oc-title'), texts(body, 'an-oc-sub')], [['AM'], ['Alex Martin'], ['Direction']]);
  const manager = { id: 'p1', ch: [], pick: { person: 1 }, card: { title: 'Alex Martin', sub: 'Direction', count: 3, head: '', who: boss, initials: 'AM', avatar: 0, lines: ['Adjoint : Sam'] } };
  const { body: card1, acts } = card({ style: 'detail' }, manager);
  assert.equal(all(acts).filter(node => node.tag === 'a').length, 2);
  assert.equal(withClass(card1, 'an-oc-foot').length, 1);
  assert.deepEqual(texts(card1, 'an-oc-resp'), [''], 'pas de responsable : la personne est la carte');
  assert.deepEqual(texts(card1, 'an-oc-line'), ['Adjoint : Sam']);
  assert.deepEqual(texts(card({ style: 'classic', visual: 'face' }, manager).body, 'an-oc-vis'), ['AM']);
});

test('la lignée de la carte choisie : ses parents, elle et tout ce qu\'elle porte ; rien sans choix', () => {
  const roots = [{ id: 'r', ch: [{ id: 'a', ch: [leaf('a1')], card: {}, people: [leaf('p1')] }, leaf('b')], card: {} }];
  assert.equal(lineageOf(roots, ''), null);
  assert.equal(lineageOf(roots, 'ailleurs'), null);
  assert.deepEqual([...lineageOf(roots, 'a')].sort(), ['a', 'a1', 'p1', 'r']);
  assert.deepEqual([...lineageOf(roots, 'p1')].sort(), ['a', 'p1', 'r']);
  const off = card({}, structure(), {});
  assert.equal(String(off.body.className).includes('is-off-line'), false);
  const ctx = { t, look: ORG_DEFAULT, show: shown(ORG_DEFAULT), selected: 'x', lineage: new Set(['x']), fieldLabel: '' };
  assert.ok(String(structureCard({ item: structure(), stack: 0 }, ctx).body.className).includes('is-off-line'));
});

function host(org = {}, extra = {}) {
  const calls = [];
  const config = readConfig({ name: 'Nom', look: { org }, fields: extra.fields || [] });
  return { calls, t, draft: { config }, repaint: () => calls.push('repaint'), focus: key => calls.push(`focus:${key}`),
    list: async () => { calls.push('list'); return extra.chosen ?? null; } };
}
const byFk = (root, fk) => walk(root).find(node => node.dataset && node.dataset.fk === fk);
const panel = h => ({ children: orgBlocks(h) });

test('le réglage : cinq styles, les formes, le visuel, le nombre ; ce qui est choisi est enfoncé, y compris ce que le style choisit', () => {
  const root = panel(host({ style: 'vitrine', flow: 'right', color: 'level', lines: 'curve', weight: 'thick', tint: 'red' }));
  for (const [kind, list] of [['style', ORG_STYLES], ['flow', ORG_FLOWS], ['color', ORG_COLORS], ['lines', ORG_LINES], ['weight', ORG_WEIGHTS], ['tint', TINTS],
    ['size', ORG_SIZES], ['corners', ORG_CORNERS], ['relief', ORG_RELIEFS], ['visual', ORG_VISUALS], ['number', ORG_NUMBERS]]) {
    for (const value of list) assert.ok(byFk(root, `ox:${kind}:${value}`), `${kind} ${value}`);
  }
  const pressed = fk => byFk(root, fk).attrs['aria-pressed'];
  assert.deepEqual(['ox:style:vitrine', 'ox:visual:round', 'ox:number:pill', 'ox:size:m', 'ox:corners:round', 'ox:relief:shadow'].map(pressed), ['true', 'true', 'true', 'true', 'true', 'true']);
  assert.equal(byFk(root, 'ox:flag:contact').attrs['aria-checked'], 'true', 'la Vitrine écrit les contacts sans qu\'on le demande');
  assert.equal(byFk(root, 'ox:flag:type').attrs['aria-checked'], 'true');
  for (const flag of [...ORG_FLAGS, ...ORG_AUTO]) assert.ok(byFk(root, `ox:flag:${flag}`), flag);
  assert.ok(byFk(root, 'ox:field'));
});

test('les vignettes de style montrent la carte de chaque style, pas un dessin à part, avec les réglages en cours, et sans rien de cliquable', () => {
  const config = { ...readConfig(null), look: { org: look({ color: 'single', tint: 'green', corners: 'soft', banner: true }) } };
  const previews = Object.fromEntries(ORG_STYLES.map(style => [style, stylePreview(style, config, t)]));
  for (const [style, root] of Object.entries(previews)) {
    const nodes = all(root);
    assert.equal(nodes.filter(node => node.tag === 'button' || node.tag === 'a').length, 0, `${style} : la vignette est déjà un bouton`);
    assert.ok(String(root.className).includes(`is-${style}`) && String(root.className).includes('c-soft'), style);
    assert.equal(root.attrs['data-tint'], 'green', style);
    assert.equal(withClass(root, 'an-oc').length, style === 'label' ? 3 : 1, `${style} : l'Étiquette en montre trois, les autres une`);
  }
  assert.ok(String(previews.vitrine.className).includes('has-banner') && !String(previews.classic.className).includes('has-banner'), 'le bandeau est à la Vitrine');
  assert.equal(withClass(previews.classic, 'an-oc-act').length, 0);
  assert.equal(withClass(previews.vitrine, 'an-oc-act').length, 2, 'les coordonnées du responsable');
  assert.equal(withClass(previews.detail, 'an-oc-foot').length, 1);
  assert.equal(withClass(previews.profile, 'an-oc-resp').length, 1);
});

test('le réglage grise, sans jamais masquer, ce qui ne sert pas, et dit pourquoi', () => {
  const root = panel(host({ style: 'label' }));
  const off = fk => byFk(root, fk).attrs['aria-disabled'];
  assert.deepEqual(['ox:flag:resp', 'ox:flag:type', 'ox:flag:contact', 'ox:flag:banner', 'ox:number:gauge', 'ox:number:text'].map(off), ['true', 'true', 'true', 'true', 'true', 'true']);
  assert.equal(byFk(root, 'ox:number:gauge').attrs.title, t('an.org.set.oneLinePill'));
  assert.equal(off('ox:flag:names'), undefined);
  assert.equal(off('ox:flag:dots'), undefined);
  const profile = panel(host({ style: 'profile' }));
  assert.equal(byFk(profile, 'ox:visual:square').attrs['aria-disabled'], 'true');
  assert.equal(byFk(profile, 'ox:field').attrs['aria-disabled'], 'true');
  const none = panel(host());
  assert.equal(byFk(none, 'ox:field').attrs['aria-disabled'], 'true', 'sans champ, grisé');
  assert.ok(byFk(none, 'ox:field:need'), 'avec le bouton qui mène aux champs');
});

test('les gestes écrivent dans le brouillon, jamais une valeur inconnue ni un choix grisé', async () => {
  const h = host({}, { fields: [{ col: 'Bureau', label: 'Pièce' }], chosen: 'Bureau' });
  const org = () => h.draft.config.look.org;
  assert.equal(orgAct(h, 'org-set', { kind: 'style', value: 'profile' }), true);
  assert.equal(org().style, 'profile');
  assert.deepEqual(h.calls, ['repaint', 'focus:ox:style:profile']);
  orgAct(h, 'org-set', { kind: 'style', value: 'mosaique' });
  orgAct(h, 'org-set', { kind: 'zoom', value: 'band' });
  orgAct(h, 'org-set', { kind: 'visual', value: 'square' });
  orgAct(h, 'org-set', { kind: 'number', value: 'gauge' });
  assert.deepEqual([org().style, org().visual, org().number], ['profile', '', 'pill']);
  orgAct(h, 'org-set', { kind: 'style', value: 'classic' });
  orgAct(h, 'org-flag', { key: 'contact' });
  assert.equal(org().contact, true, 'le premier clic allume ce que Classique n\'écrivait pas');
  orgAct(h, 'org-flag', { key: 'contact' });
  assert.equal(org().contact, false);
  orgAct(h, 'org-flag', { key: 'type' });
  assert.equal(org().type, false);
  orgAct(h, 'org-flag', { key: 'banner' });
  assert.equal(org().banner, false, 'grisé hors Vitrine');
  orgAct(h, 'org-set', { kind: 'tint', value: 'red' });
  assert.equal(org().tint, 'blue', 'la teinte est grisée tant que « Une seule teinte » n\'est pas choisi');
  orgAct(h, 'org-set', { kind: 'color', value: 'single' });
  orgAct(h, 'org-set', { kind: 'tint', value: 'red' });
  assert.deepEqual([org().color, org().tint], ['single', 'red']);
  orgAct(h, 'org-field', {});
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(org().field, 'Bureau');
  assert.equal(orgAct(h, 'look-style', {}), false, 'un geste d\'un autre groupe n\'est pas pris');
});

test('les textes du réglage existent dans les deux langues, avec les mêmes clés, vouvoiement compris', () => {
  const keys = lang => Object.keys(STRINGS[lang]).filter(key => key.startsWith('an.org.set.') || key.startsWith('an.org.card.')).sort();
  assert.ok(keys('fr').length >= 100);
  assert.deepEqual(keys('en'), keys('fr'));
  const need = [];
  for (const [kind, list] of [['style', ORG_STYLES], ['color', ORG_COLORS], ['lines', ORG_LINES], ['flow', ORG_FLOWS]]) for (const value of list) need.push(`${kind}.${value}`, `${kind}.${value}Sub`);
  for (const [kind, list] of [['size', ORG_SIZES], ['corners', ORG_CORNERS], ['relief', ORG_RELIEFS], ['visual', ORG_VISUALS], ['number', ORG_NUMBERS], ['weight', ORG_WEIGHTS]]) {
    for (const value of list) need.push(`${kind}.${value}`);
    need.push(kind, `${kind}Sub`);
  }
  for (const key of [...ORG_FLAGS, ...ORG_AUTO]) need.push(key, `${key}Sub`);
  need.push('group', 'groupCards', 'help', 'needSingle', 'needColor', 'needBanner', 'vitrineOnly', 'roundOnly', 'noGauge', 'oneLinePill', 'oneLine', 'noRoom', 'fieldNeed');
  for (const key of need) for (const lang of ['fr', 'en']) assert.ok(STRINGS[lang][`an.org.set.${key}`], `${lang} an.org.set.${key}`);
  for (const tint of TINTS) assert.ok(STRINGS.fr[`lk.c.${tint}`], `le nom de la teinte ${tint}`);
});

const css = readFileSync(new URL('../css/annuaire-org.css', import.meta.url), 'utf8');

test('la feuille des cartes : aucune couleur en dur, les cartes choisies et estompées s\'en tiennent aux jetons, le cadre reste sous les personnes', () => {
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'aucune couleur en dur : des jetons');
  assert.doesNotMatch(css, /opacity/, 'le contraste reste : jamais d\'opacité');
  assert.match(css, /\.has-inside \.an-ocw\.is-person:not\(\.is-side\)\s*\{[^}]*z-index:\s*1/, 'les personnes passent au-dessus du cadre');
  assert.match(css, /\.an-oc\.is-off-line/);
});

test('la feuille est dans la page', () => {
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /css\/annuaire-org\.css\?v=/);
});
