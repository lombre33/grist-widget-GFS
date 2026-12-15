// L'apparence de l'organigramme (08/12 : « laisser quelques options pour personnaliser l'affichage, choix couleur, style… », puis l'exemple de mise en forme du porteur) :
// ce que la configuration garde (`look.org`), la taille des cartes de chaque style, la teinte de chaque carte, les traits (équerre, courbes, droits, une teinte par branche),
// le cadre du style « Bandeau » dans la mise en page et le réglage (vignettes, cases grisées avec leur raison). Du code pur sur un faux document ; le dessin à 700 × 400, la
// souris et les deux thèmes se mesurent sous Firefox (test/annuaire-organigramme-firefox.mjs) et dans le vrai Grist (labo/run-annuaire-organigramme.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n, STRING_TABLES as STRINGS } from '../js/i18n/i18n.js';

installFakeDocument();

const { ORG_DEFAULT, ORG_STYLES, ORG_COLORS, ORG_LINES, ORG_FLOWS, ORG_WEIGHTS, ORG_FLAGS, BAND_HEAD, BAND_CREW, readOrgLook, orgGeometry, tintOf, orgRules } = await import('../js/annuaire/annuaire-org-look.js');
const { needsEdges, edgePaths } = await import('../js/annuaire/annuaire-org-edges.js');
const { layoutOrg, CREW } = await import('../js/annuaire/annuaire-org.js');
const { readConfig } = await import('../js/annuaire/annuaire-config.js');
const { TINTS } = await import('../js/annuaire/annuaire-look.js');
const { orgBlocks, orgAct } = await import('../js/annuaire/annuaire-setup-org.js');

const t = createI18n('fr').t;
const look = over => readOrgLook({ ...ORG_DEFAULT, ...over });
const leaf = (id, extra = {}) => ({ id, ch: [], card: {}, ...extra });
const crewOf = (...ids) => ids.map(id => leaf(id));

test('sans rien choisir, l\'organigramme reste celui d\'aujourd\'hui : Classique, aucune couleur, équerre, trait normal', () => {
  assert.deepEqual(readOrgLook(undefined), ORG_DEFAULT);
  assert.deepEqual([ORG_DEFAULT.style, ORG_DEFAULT.color, ORG_DEFAULT.lines, ORG_DEFAULT.weight], ['classic', 'none', 'elbow', 'mid']);
  assert.deepEqual(readOrgLook(null), readOrgLook({}));
  assert.deepEqual(readOrgLook([1]), readOrgLook({}), 'une liste n\'est pas une apparence');
  assert.deepEqual(readConfig({ name: 'Nom' }).look.org, ORG_DEFAULT);
  assert.equal(readConfig({ name: 'Nom' }).look.style, 'classic', 'l\'apparence des cartes de la vue « Cartes » ne bouge pas');
});

test('une valeur inconnue (une version plus récente) reprend le défaut, jamais d\'exception', () => {
  const read = readOrgLook({ style: 'mosaique', color: 'arc-en-ciel', tint: 'rose', lines: 'zigzag', flow: 'en diagonale', weight: 'gras', lineColor: 'oui', nameInk: 1, dots: null });
  assert.deepEqual(read, ORG_DEFAULT);
  assert.equal(readOrgLook({ style: 'band', color: 'single', tint: 'teal', lines: 'curve', weight: 'thick', lineColor: true, dots: true }).tint, 'teal');
  for (const style of ORG_STYLES) assert.equal(readOrgLook({ style }).style, style);
  for (const color of ORG_COLORS) assert.equal(readOrgLook({ color }).color, color);
  for (const lines of ORG_LINES) assert.equal(readOrgLook({ lines }).lines, lines);
  for (const weight of ORG_WEIGHTS) assert.equal(readOrgLook({ weight }).weight, weight);
  for (const flow of ORG_FLOWS) assert.equal(readOrgLook({ flow }).flow, flow);
  assert.equal(ORG_DEFAULT.flow, 'down', 'de haut en bas tant qu\'on ne choisit pas');
});

test('l\'apparence se garde telle quelle : lue, écrite, relue donne la même chose, avec les champs de la vue « Cartes »', () => {
  const org = { style: 'band', color: 'branch', tint: 'purple', lines: 'curve', flow: 'right', weight: 'thin', lineColor: true, nameInk: true, center: false, count: false, avatar: false, sub: false, names: true, dots: true };
  const first = readConfig({ name: 'Nom', look: { style: 'vitrine', colors: true, org } });
  assert.deepEqual(first.look.org, org);
  assert.equal(first.look.style, 'vitrine');
  assert.deepEqual(readConfig(JSON.parse(JSON.stringify(first))), first);
  assert.deepEqual(readConfig(JSON.stringify(first)), first, 'la configuration vient de la table en texte');
});

test('la carte de chaque style : celle d\'aujourd\'hui pour Classique, un bandeau de 34 px au style Bandeau quand les personnes sont dans son cadre', () => {
  const classic = orgGeometry(ORG_DEFAULT);
  assert.deepEqual(classic.box, { w: 196, h: 66, gx: 12, gy: 34 });
  assert.equal(classic.crew, CREW);
  assert.equal(classic.head(true, leaf('a')), 66);
  assert.equal(orgGeometry(ORG_DEFAULT, 2).box.h, 96, 'chaque petite ligne de relation ajoute sa hauteur');
  assert.deepEqual([orgGeometry(look({ style: 'compact' })).box.w, orgGeometry(look({ style: 'compact' })).box.h], [176, 46]);
  const band = orgGeometry(look({ style: 'band' }));
  assert.equal(band.crew, BAND_CREW);
  assert.equal(band.head(true, leaf('a', { card: { sub: 'x' } })), BAND_HEAD, 'avec ses personnes : le bandeau seul');
  assert.equal(band.head(false, leaf('a', { card: { sub: 'x' } })), 66, 'sans personne mais avec une ligne sous le nom : la carte entière');
  assert.equal(band.head(false, leaf('a')), BAND_HEAD, 'rien à écrire sous le nom : le bandeau seul');
  assert.equal(orgGeometry(look({ style: 'band', sub: false })).head(false, leaf('a', { card: { sub: 'x' } })), BAND_HEAD, 'case « Ligne sous le nom » éteinte');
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

test('« Noms entiers » : les cartes grandissent des lignes de plus que mesure le dessin, la pile des personnes aussi ; sans mesure rien ne change', () => {
  const plain = orgGeometry(look({}), 0, 15);
  assert.deepEqual(orgGeometry(look({}), 0, 15, { title: 0, crew: 0 }).box, plain.box);
  assert.equal(orgGeometry(look({}), 0, 15, { title: 2, crew: 0 }).box.h, plain.box.h + 30);
  assert.equal(orgGeometry(look({}), 1, 15, { title: 1, crew: 0 }).box.h, plain.box.h + 30, 'les lignes de relation et celles du nom s\'ajoutent');
  assert.equal(orgGeometry(look({}), 0, 15, { title: 0, crew: 2 }).crew.h, CREW.h + 30);
  assert.equal(orgGeometry(look({}), 0, 15, { title: 0, crew: 0 }).crew, CREW, 'sans ligne de plus, la pile est celle d\'aujourd\'hui');
  assert.equal(orgRules(look({ style: 'classic' })).names, '', 'libre pour Classique, Vitrine et Compacte');
  assert.equal(readOrgLook({ names: true }).names, true);
  assert.equal(readOrgLook({}).names, false, 'éteint au départ : rien ne change pour un annuaire d\'avant');
});

test('les cases grisées disent pourquoi : la teinte attend « Une seule teinte », les traits et les noms une couleur, le centrage le Bandeau, la photo ni Compacte ni Bandeau', () => {
  assert.deepEqual(orgRules(ORG_DEFAULT), { tint: 'an.org.set.needSingle', lineColor: 'an.org.set.needColor', nameInk: 'an.org.set.needColor', center: 'an.org.set.needBand',
    avatar: '', sub: '', names: '' });
  assert.deepEqual(orgRules(look({ style: 'band', color: 'single' })), { tint: '', lineColor: '', nameInk: '', center: '', avatar: 'an.org.set.noAvatar', sub: '',
    names: 'an.org.set.needWrap' });
  assert.equal(orgRules(look({ style: 'compact', color: 'level' })).sub, 'an.org.set.noSub');
  assert.equal(orgRules(look({ color: 'branch' })).tint, 'an.org.set.needSingle');
});

const people = ids => ({ id: 's', ch: [], card: { sub: 'x' }, people: crewOf(...ids) });

test('la mise en page d\'aujourd\'hui ne bouge pas : la carte garde sa hauteur, la pile commence à 14 px, les personnes à 40 px les unes des autres', () => {
  const g = orgGeometry(ORG_DEFAULT);
  const layout = layoutOrg([{ id: 'r', ch: [people(['a', 'b'])], card: {} }], { box: g.box, open: new Set(['r']), crew: g.crew, head: g.head });
  const at = id => layout.entries.find(entry => entry.item.id === id);
  assert.deepEqual([at('s').h, at('s').stack, at('a').y, at('b').y], [66, 94, 100 + 66 + 14, 100 + 66 + 14 + 40]);
  assert.equal(layout.height, 100 + 66 + 94);
});

test('le style Bandeau : le bandeau de 34 px, les personnes dans son cadre, le cadre mesuré par `stack`, l\'étage d\'en dessous commence sous le cadre', () => {
  const g = orgGeometry(look({ style: 'band' }));
  const child = { id: 'k', ch: [], card: {} };
  const parent = { id: 's', ch: [child], card: { sub: 'x' }, people: crewOf('a', 'b') };
  const layout = layoutOrg([{ id: 'r', ch: [parent], card: {} }], { box: g.box, open: new Set(['r', 's']), crew: g.crew, head: g.head });
  const at = id => layout.entries.find(entry => entry.item.id === id);
  assert.equal(at('r').h, BAND_HEAD, 'la racine n\'a rien sous son nom : son bandeau seul');
  const top = BAND_HEAD + g.box.gy;
  assert.deepEqual([at('s').y, at('s').h, at('s').stack], [top, BAND_HEAD, BAND_CREW.top + 2 * (BAND_CREW.h + BAND_CREW.gap) + BAND_CREW.end]);
  assert.equal(at('a').y, top + BAND_HEAD + BAND_CREW.top, 'la pile commence juste sous le bandeau');
  assert.equal(at('b').y - at('a').y, BAND_CREW.h + BAND_CREW.gap);
  const frameBottom = at('s').y + at('s').h + at('s').stack;
  assert.equal(at('b').y + BAND_CREW.h + BAND_CREW.gap + BAND_CREW.end, frameBottom, 'six pixels sous la dernière personne : le bas du cadre');
  assert.equal(at('k').y, frameBottom + g.box.gy, 'l\'étage d\'en dessous commence sous le cadre');
  assert.ok(layout.paths.some(path => path.startsWith(`M${at('s').x + g.box.w / 2} ${frameBottom}V`)), 'le trait part du bas du cadre');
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
function host(org = {}) {
  const calls = [];
  const config = readConfig({ name: 'Nom', look: { org } });
  return { calls, t, draft: { config }, repaint: () => calls.push('repaint'), focus: key => calls.push(`focus:${key}`) };
}
const byFk = (root, fk) => walk(root).find(node => node.dataset && node.dataset.fk === fk);
const panel = h => { const holder = { children: orgBlocks(h) }; return holder; };

test('le réglage : quatre styles, deux sens de lecture, quatre couleurs, trois traits, sept teintes, trois épaisseurs ; ce qui est choisi est enfoncé', () => {
  const h = host({ style: 'vitrine', flow: 'right', color: 'level', lines: 'curve', weight: 'thick', tint: 'red' });
  const root = panel(h);
  for (const style of ORG_STYLES) assert.ok(byFk(root, `ox:style:${style}`), style);
  for (const flow of ORG_FLOWS) assert.ok(byFk(root, `ox:flow:${flow}`), flow);
  for (const color of ORG_COLORS) assert.ok(byFk(root, `ox:color:${color}`), color);
  for (const lines of ORG_LINES) assert.ok(byFk(root, `ox:lines:${lines}`), lines);
  for (const weight of ORG_WEIGHTS) assert.ok(byFk(root, `ox:weight:${weight}`), weight);
  for (const tint of TINTS) assert.ok(byFk(root, `ox:tint:${tint}`), tint);
  const pressed = fk => byFk(root, fk).attrs['aria-pressed'];
  assert.deepEqual(['ox:style:vitrine', 'ox:flow:right', 'ox:color:level', 'ox:lines:curve', 'ox:weight:thick', 'ox:tint:red'].map(pressed), ['true', 'true', 'true', 'true', 'true', 'true']);
  assert.deepEqual(['ox:style:classic', 'ox:flow:down', 'ox:color:none', 'ox:lines:elbow', 'ox:weight:mid'].map(pressed), ['false', 'false', 'false', 'false', 'false']);
});

test('le réglage grise, sans jamais masquer, ce qui ne sert pas encore, et dit pourquoi', () => {
  const root = panel(host());
  const off = fk => byFk(root, fk).attrs['aria-disabled'];
  assert.deepEqual(['ox:flag:lineColor', 'ox:flag:nameInk', 'ox:flag:center', 'ox:tint:blue'].map(off), ['true', 'true', 'true', 'true']);
  assert.ok(['ox:flag:count', 'ox:flag:avatar', 'ox:flag:sub', 'ox:flag:dots'].every(fk => off(fk) !== 'true'), 'les cases libres ne sont pas grisées');
  assert.equal(byFk(root, 'ox:flag:center').attrs.title, t('an.org.set.needBand'));
  const band = panel(host({ style: 'band', color: 'single' }));
  assert.deepEqual(['ox:flag:lineColor', 'ox:flag:nameInk', 'ox:flag:center', 'ox:tint:blue'].map(fk => byFk(band, fk).attrs['aria-disabled']), [undefined, undefined, undefined, undefined]);
  assert.equal(byFk(band, 'ox:flag:avatar').attrs['aria-disabled'], 'true', 'le Bandeau n\'écrit pas la photo');
});

test('les gestes écrivent dans le brouillon, jamais une valeur inconnue ni une case grisée', () => {
  const h = host();
  const org = () => h.draft.config.look.org;
  assert.equal(orgAct(h, 'org-set', { kind: 'style', value: 'band' }), true);
  assert.equal(org().style, 'band');
  assert.deepEqual(h.calls, ['repaint', 'focus:ox:style:band']);
  orgAct(h, 'org-set', { kind: 'style', value: 'mosaique' });
  orgAct(h, 'org-set', { kind: 'zoom', value: 'band' });
  assert.equal(org().style, 'band');
  orgAct(h, 'org-set', { kind: 'tint', value: 'red' });
  assert.equal(org().tint, 'blue', 'la teinte est grisée tant que « Une seule teinte » n\'est pas choisi');
  orgAct(h, 'org-flag', { key: 'nameInk' });
  assert.equal(org().nameInk, false, 'grisé sans couleur');
  orgAct(h, 'org-set', { kind: 'color', value: 'single' });
  orgAct(h, 'org-set', { kind: 'tint', value: 'red' });
  orgAct(h, 'org-flag', { key: 'nameInk' });
  assert.deepEqual([org().color, org().tint, org().nameInk], ['single', 'red', true]);
  assert.equal(orgAct(h, 'look-style', {}), false, 'un geste d\'un autre groupe n\'est pas pris');
  orgAct(h, 'org-set', { kind: 'flow', value: 'right' });
  assert.equal(org().flow, 'right', 'le sens de lecture se choisit dans le brouillon');
  orgAct(h, 'org-set', { kind: 'flow', value: 'en diagonale' });
  assert.equal(org().flow, 'right', 'jamais une valeur inconnue');
});

test('les textes du réglage existent dans les deux langues, avec les mêmes clés, vouvoiement compris', () => {
  const keys = lang => Object.keys(STRINGS[lang]).filter(key => key.startsWith('an.org.set.')).sort();
  assert.ok(keys('fr').length >= 50);
  assert.deepEqual(keys('en'), keys('fr'));
  const need = [];
  for (const [kind, list] of [['style', ORG_STYLES], ['color', ORG_COLORS], ['lines', ORG_LINES]]) for (const value of list) need.push(`${kind}.${value}`, `${kind}.${value}Sub`);
  for (const key of ['style', 'color', 'lines', 'weight', 'card', 'tint', 'center', 'count', 'avatar', 'sub', 'dots', 'lineColor', 'nameInk']) need.push(key, `${key}Sub`);
  for (const weight of ORG_WEIGHTS) need.push(`weight.${weight}`);
  need.push('group', 'groupCards', 'help', 'needSingle', 'needColor', 'needBand', 'noAvatar', 'noSub');
  for (const key of need) for (const lang of ['fr', 'en']) assert.ok(STRINGS[lang][`an.org.set.${key}`], `${lang} an.org.set.${key}`);
  assert.deepEqual(ORG_FLAGS.filter(flag => !STRINGS.fr[`an.org.set.${flag}`]), []);
  for (const tint of TINTS) assert.ok(STRINGS.fr[`lk.c.${tint}`], `le nom de la teinte ${tint}`);
  assert.ok(Object.entries(STRINGS.fr).filter(([key]) => key.startsWith('an.org.set.')).every(([, text]) => !/\b(tu|ton|ta|tes)\b/i.test(text)));
});

const css = readFileSync(new URL('../css/annuaire-look.css', import.meta.url), 'utf8');
const rule = selector => (css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\:]/g, '\\$&')}\\s*\\{([^}]*)\\}`)) || [])[1] || '';

test('le style Bandeau : le cadre est sous la carte et les personnes passent au-dessus, sans quoi le fond du cadre les cache', () => {
  assert.match(rule('.an-org-canvas.is-band .an-ocw.is-person'), /z-index:\s*1/, 'les personnes sont posées avant la structure : sans z-index, son cadre les recouvre');
  assert.match(rule('.an-org-canvas.is-band .an-ocw.has-crew::before'), /inset:\s*0[^;]*;[^}]*border:\s*2px solid var\(--bi\)/);
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'aucune couleur en dur : des jetons');
});

test('de gauche à droite : un étage de plus à droite garde la place du repli, les personnes commencent plus près de la carte', () => {
  const right = orgGeometry(look({ flow: 'right' }));
  assert.deepEqual(right.box, { w: 196, h: 66, gx: 12, gy: 48 }, 'l\'espace entre deux colonnes est celui d\'avant et le bouton de repli');
  assert.equal(right.crew.top, 6);
  assert.equal(orgGeometry(look({ flow: 'right', style: 'band' })).crew.top, BAND_CREW.top, 'le Bandeau commence déjà près');
  assert.deepEqual(orgGeometry(look({ flow: 'down' })).box, { w: 196, h: 66, gx: 12, gy: 34 }, 'de haut en bas : rien ne change');
  assert.equal(orgGeometry(look({ flow: 'down' })).crew, CREW);
});
