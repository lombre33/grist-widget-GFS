// Les liens fonctionnels de l'organigramme (08/12, d'après l'organigramme DIESE du porteur : « lien fonctionnel » en pointillés, appui en trait plein ; choix du porteur : le lien
// relie une personne à une STRUCTURE et à une autre PERSONNE) : ce que la configuration garde (`rel.link`, `structLinks`), les groupes, les cartes posées à côté des structures,
// la colonne que la mise en page leur réserve, les traits, et le réglage de l'onglet « Relations ». Du code pur sur un faux document ; le dessin à 700 × 400, la souris et les deux
// thèmes se mesurent sous Firefox (test/annuaire-organigramme-firefox.mjs) et dans le vrai Grist (labo/run-annuaire-organigramme.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n, STRING_TABLES as STRINGS } from '../js/i18n/i18n.js';
import { documentFixture, configFixture } from './annuaire-fixtures.mjs';

installFakeDocument();

const { readConfig, writeConfig } = await import('../js/annuaire/annuaire-config.js');
const { packFiches, unpackFiches } = await import('../js/annuaire/annuaire-sub.js');
const { schemaOf } = await import('../js/annuaire/annuaire-schema.js');
const { buildPeople, buildTree, filterPeople } = await import('../js/annuaire/annuaire-model.js');
const { relationsOf, relationIndex } = await import('../js/annuaire/annuaire-relations.js');
const { structureItems } = await import('../js/annuaire/annuaire-items.js');
const { orgData } = await import('../js/annuaire/annuaire-org-data.js');
const { LINES, lineOf, readStructLinks } = await import('../js/annuaire/annuaire-links-config.js');
const { linkGroups, attachSides, personLinks } = await import('../js/annuaire/annuaire-org-links.js');
const { layoutOrg } = await import('../js/annuaire/annuaire-org.js');
const { sidePath, relationPath, linkPaths } = await import('../js/annuaire/annuaire-org-link-paths.js');
const { relationsTab } = await import('../js/annuaire/annuaire-setup-relations.js');
const { linksAct, linkInput } = await import('../js/annuaire/annuaire-setup-links.js');

const t = createI18n('fr').t;
const doc = documentFixture();
// La colonne « Site » (un choix) dit ici la structure à laquelle chaque personne est liée : Camille au pôle Numérique, Nathan à la direction des sports, Emma au pôle Vie de campus ;
// Yanis, rangé dans la direction des sports, la désigne aussi : sa carte y est déjà.
doc.Personnes.Site = ['Pôle Numérique', '', 'Direction des sports', '', 'Pôle Vie de campus', 'Direction des sports'];
const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
const baseConfig = () => ({ ...configFixture(), structLinks: [{ col: 'Site', label: 'Rattachement fonctionnel', line: 'dashed' }] });
const config = readConfig(baseConfig());
const people = buildPeople(config, 'Personnes', doc, schema);
const named = name => people.find(person => person.name === name);
const tree = buildTree(people, config.levels, 'Établissement');

test('sans lien, la configuration reste celle d\'avant : ni `link`, ni `structLinks` dans ce qui s\'écrit', () => {
  const plain = readConfig(configFixture());
  assert.equal('structLinks' in plain, false);
  assert.ok(plain.relations.every(rel => !('link' in rel)));
  assert.deepEqual(JSON.parse(writeConfig(plain)), JSON.parse(writeConfig(readConfig(writeConfig(plain)))));
  assert.equal(JSON.stringify(JSON.parse(writeConfig(plain))).includes('structLinks'), false);
});

test('un trait inconnu (une version plus récente) n\'est pas un trait : la relation n\'a pas de lien, le lien à une structure prend les pointillés', () => {
  assert.deepEqual(LINES, ['dashed', 'solid']);
  assert.deepEqual(['dashed', 'solid', 'dotted', '', null, 3].map(lineOf), ['dashed', 'solid', '', '', '', '']);
  const read = readConfig({ ...configFixture(), relations: [{ col: 'Assistant', label: 'A', link: 'solid' }, { col: 'Referents', label: 'R', link: 'dotted' }],
    structLinks: [{ col: 'Site', line: 'wavy' }, { col: 'Site', line: 'solid' }, { col: '', line: 'solid' }, { col: 'Contrat', label: '  Conseil  ', line: 'solid' }, 'x', null] });
  assert.deepEqual(read.relations.map(rel => rel.link), ['solid', undefined]);
  assert.deepEqual(read.structLinks, [{ col: 'Site', label: '', line: 'dashed' }, { col: 'Contrat', label: 'Conseil', line: 'solid' }], 'une colonne ne sert qu\'une fois, sans colonne : rien');
  assert.deepEqual(readStructLinks('pas une liste'), []);
});

test('les liens se gardent tels quels : lus, écrits, relus donnent la même configuration', () => {
  const first = readConfig({ ...baseConfig(), relations: [{ col: 'Assistant', label: 'Assistant·e', inverse: '', card: true, link: 'solid' }] });
  assert.equal(first.relations[0].link, 'solid');
  assert.deepEqual(readConfig(writeConfig(first)), first);
  assert.deepEqual(readConfig(JSON.parse(JSON.stringify(first))), first);
});

test('les personnes portent les valeurs de la colonne de chaque lien à une structure, et rien quand la colonne n\'existe pas', () => {
  assert.deepEqual(named('Camille Durand').links, { Site: ['Pôle Numérique'] });
  assert.deepEqual(named('Inès Marchand').links, { Site: [] });
  const absent = buildPeople(readConfig({ ...configFixture(), structLinks: [{ col: 'Fantome' }] }), 'Personnes', doc, schema);
  assert.deepEqual(absent[0].links, { Fantome: [] }, 'une colonne absente ne lit rien et ne casse rien');
  assert.deepEqual(buildPeople(readConfig(configFixture()), 'Personnes', doc, schema)[0].links, {});
});

test('les groupes : un par relation qui a un trait, un par lien à une structure, avec le nom du lien ou, sans nom, « Lien fonctionnel » / « Appui »', () => {
  const cfg = readConfig({ ...baseConfig(), relations: [{ col: 'Assistant', label: 'Assistant·e', link: 'solid' }, { col: 'Referents', label: 'Référent·e' }],
    structLinks: [{ col: 'Site', label: 'Rattachement fonctionnel', line: 'dashed' }, { col: 'Contrat', line: 'solid' }, { col: 'Competences', line: 'dashed' }] });
  const groups = linkGroups(cfg, relationsOf(cfg, t), t);
  assert.deepEqual(groups.map(group => [group.id, group.kind, group.line, group.label]), [
    ['rel:Assistant', 'person', 'solid', 'Assistant·e'], ['sl:Site', 'structure', 'dashed', 'Rattachement fonctionnel'], ['sl:Contrat', 'structure', 'solid', t('an.org.link.support')],
    ['sl:Competences', 'structure', 'dashed', t('an.org.link.functional')]]);
  assert.deepEqual(linkGroups(readConfig(configFixture()), relationsOf(readConfig(configFixture()), t), t), [], 'sans lien, aucun groupe');
});

const items = (found = people) => structureItems(buildTree(found, config.levels, 'Établissement'), config.levels, { withPeople: false });
const groupsOf = () => linkGroups(config, relationsOf(config, t), t);
const find = (roots, title) => { let at = null; const walk = item => { if (item.card.title === title) at = item; item.ch.forEach(walk); }; roots.forEach(walk); return at; };

test('la carte d\'une personne se pose à côté de la structure qu\'elle désigne (accents, casse et ponctuation ignorés), pas ailleurs', () => {
  const roots = attachSides(items(), people, groupsOf());
  const sides = title => (find(roots, title).sides || []).map(side => [side.item.card.title, side.group, side.line]);
  assert.deepEqual(sides('Pôle Numérique'), [['Camille Durand', 'sl:Site', 'dashed']]);
  assert.deepEqual(sides('Direction des sports'), [['Nathan Roussel', 'sl:Site', 'dashed']], 'Yanis y est déjà rangé : sa carte n\'y est pas posée deux fois');
  assert.deepEqual(sides('Pôle Vie de campus'), [['Emma Rolland', 'sl:Site', 'dashed']]);
  assert.deepEqual(sides('Pôle Ressources'), []);
  assert.deepEqual(find(roots, 'Budget').sides, undefined);
  const fuzzy = { ...people[0], links: { Site: ['  POLE   numerique '] } };
  assert.equal(find(attachSides(items([fuzzy]), [fuzzy], groupsOf()), 'Pôle Numérique'), null, 'pas de structure dans cet arbre : rien');
  const other = { ...named('Nathan Roussel'), links: { Site: ['POLE numérique'] } };
  assert.deepEqual((find(attachSides(items(), [other], groupsOf()), 'Pôle Numérique').sides || []).map(side => side.item.card.title), ['Nathan Roussel']);
});

test('la recherche et les filtres écartent aussi les cartes posées (seules les personnes qui passent comptent) ; sans lien, l\'arbre n\'est pas touché', () => {
  const kept = people.filter(person => person.name !== 'Emma Rolland');
  const roots = attachSides(items(kept), kept, groupsOf());
  assert.deepEqual(find(roots, 'Pôle Numérique').sides.map(side => side.item.card.title), ['Camille Durand']);
  assert.equal(find(roots, 'Pôle Vie de campus').sides, undefined, 'Emma ne passe pas : sa carte n\'est pas posée');
  const camille = filterPeople(people, { query: 'camille' });
  assert.equal(find(attachSides(items(camille), camille, groupsOf()), 'Pôle Numérique'), null, 'la structure désignée n\'est pas dans l\'arbre que le filtre laisse : rien à côté de quoi poser');
  const untouched = items();
  assert.equal(attachSides(untouched, people, []), untouched);
  assert.ok(!JSON.stringify(untouched).includes('sides'));
});

test('orgData : les cartes posées, les groupes, les traits entre personnes, et si l\'organigramme montre des cartes de personnes', () => {
  const data = { people, config, tree: buildTree(people, config.levels, 'Établissement') };
  const cfg = readConfig({ ...baseConfig(), relations: [{ col: 'Assistant', label: 'Assistant·e', link: 'solid' }, { col: 'Referents', label: 'Référent·e', link: 'dashed' }] });
  const relations = relationsOf(cfg, t);
  const index = relationIndex(people, relations);
  const whole = { ...data, config: cfg };
  const structures = orgData({ mode: 'structures', data: whole, query: '', filters: {}, wantPeople: false, linesOf: () => [], relations, index, t });
  assert.deepEqual(structures.groups.map(group => group.id), ['rel:Assistant', 'rel:Referents', 'sl:Site']);
  assert.equal(structures.shows, true, 'des cartes posées à côté : l\'organigramme montre des personnes même sans « Personnes »');
  assert.deepEqual(find(structures.roots, 'Pôle Numérique').sides.map(side => side.line), ['dashed']);
  assert.ok(structures.links.length >= 4, 'une personne désigne son assistant·e, ses référents');
  const plain = orgData({ mode: 'structures', data: { ...data, config: readConfig(configFixture()) }, query: '', filters: {}, wantPeople: false, linesOf: () => [] });
  assert.deepEqual([plain.groups, plain.links, plain.shows], [[], [], false], 'sans lien, rien de plus qu\'avant');
  const managers = orgData({ mode: 'managers', data: whole, query: '', filters: {}, wantPeople: false, linesOf: () => [], relations, index, t });
  assert.equal(managers.shows, false);
  assert.ok(managers.links.length >= 4, 'chez les responsables, les traits entre personnes se dessinent aussi');
});

test('les traits entre personnes : « de qui à qui » pour chaque relation qui a un trait, jamais une personne reliée à elle-même', () => {
  const cfg = readConfig({ ...configFixture(), relations: [{ col: 'Assistant', label: 'Assistant·e', link: 'solid' }, { col: 'Referents', label: 'Référent·e', link: 'dashed' }] });
  const relations = relationsOf(cfg, t);
  const links = personLinks(linkGroups(cfg, relations, t), people, relationIndex(people, relations));
  const row = name => `p${named(name).row}`;
  assert.deepEqual(links.filter(link => link.group === 'rel:Assistant').map(link => [link.from, link.to, link.line]), [[row('Emma Rolland'), row('Inès Marchand'), 'solid'], [row('Nathan Roussel'), row('Inès Marchand'), 'solid']]);
  assert.deepEqual(links.filter(link => link.group === 'rel:Referents').map(link => [link.from, link.to]), [[row('Camille Durand'), row('Emma Rolland')], [row('Camille Durand'), row('Nathan Roussel')], [row('Inès Marchand'), row('Emma Rolland')]]);
  assert.ok(links.every(link => link.from !== link.to));
  assert.deepEqual(personLinks([], people, relationIndex(people, relations)), []);
});

const box = { w: 196, h: 66, gx: 12, gy: 34 }; // une carte d'essai : la géométrie des liens ne dépend pas du style
const node = (id, title, ch = [], extra = {}) => ({ id, ch, card: { title }, ...extra });
const side = (id, group = 'sl:Site', line = 'dashed') => ({ item: node(`p${id}`, `Personne ${id}`), group, line });
const at = (layout, id, kind = 'item') => layout.entries.find(entry => entry.item.id === id && (kind === 'side' ? entry.side : !entry.side));

test('une structure qui a des cartes posées réserve une colonne de plus à sa droite, une carte sous l\'autre, sans rien recouvrir', () => {
  const roots = [node('r', 'Racine', [node('a', 'A', [], { sides: [side(1), side(2)] }), node('b', 'B')])];
  const layout = layoutOrg(roots, { box, open: new Set(['r']) });
  const [a, b, root] = ['a', 'b', 'r'].map(id => at(layout, id));
  const [first, second] = [at(layout, 'p1', 'side'), at(layout, 'p2', 'side')];
  assert.equal(a.x, 0);
  assert.equal(first.x, box.w + box.gx, 'la colonne est juste après la structure');
  assert.equal(b.x, 2 * (box.w + box.gx), 'la structure suivante passe après la colonne réservée');
  assert.equal(root.x, (a.x + b.x) / 2);
  assert.equal(first.x, second.x);
  assert.ok(second.y > first.y && second.y - first.y === first.h + 4, 'une carte sous l\'autre');
  assert.equal(first.y, a.y + (a.h - first.h) / 2, 'la première est au niveau du milieu de la carte de sa structure');
  assert.ok(first.side && first.person && first.group === 'sl:Site' && first.line === 'dashed');
  assert.deepEqual(layout.sideLinks.map(link => [link.from.item.id, link.to.item.id, link.group, link.line]), [['a', 'p1', 'sl:Site', 'dashed'], ['a', 'p2', 'sl:Site', 'dashed']]);
  assert.equal(layout.width, 3 * (box.w + box.gx) - box.gx);
  const overlap = (p, q) => p.x < q.x + box.w && q.x < p.x + box.w && p.y < q.y + q.h && q.y < p.y + p.h;
  for (const [i, p] of layout.entries.entries()) for (const q of layout.entries.slice(i + 1)) assert.equal(overlap(p, q), false, `${p.item.id} / ${q.item.id}`);
});

test('une structure qui porte des sous-structures a sa colonne après tout ce qu\'elle porte ; la hauteur compte la pile des cartes posées', () => {
  const roots = [node('r', 'Racine', [node('a', 'A', [node('a1', 'A1'), node('a2', 'A2')], { sides: [side(1)] }), node('b', 'B')])];
  const layout = layoutOrg(roots, { box, open: new Set(['r', 'a']) });
  const [a, a2, b] = ['a', 'a2', 'b'].map(id => at(layout, id));
  assert.equal(at(layout, 'p1', 'side').x, a2.x + box.w + box.gx, 'après la dernière sous-structure');
  assert.equal(b.x, at(layout, 'p1', 'side').x + box.w + box.gx);
  assert.equal(a.x, (at(layout, 'a1').x + a2.x) / 2, 'la structure reste centrée sur ses enfants, pas sur sa colonne');
  const tall = layoutOrg([node('r', 'R', [], { sides: [side(1), side(2), side(3), side(4), side(5)] })], { box, open: new Set() });
  assert.equal(tall.height, Math.max(box.h, at(tall, 'p5', 'side').y + 36));
  assert.ok(tall.height > box.h, 'cinq cartes empilées dépassent la hauteur d\'une carte : le dessin grandit');
});

test('sans carte posée, la mise en page est celle d\'avant : mêmes cartes, mêmes traits, aucun `sideLinks`', () => {
  const roots = [node('r', 'Racine', [node('a', 'A'), node('b', 'B')])];
  const layout = layoutOrg(roots, { box, open: new Set(['r']) });
  assert.deepEqual(layout.sideLinks, []);
  assert.deepEqual(layout.entries.map(entry => [entry.item.id, entry.x, entry.y]).sort(), [['a', 0, 100], ['b', 208, 100], ['r', 104, 0]]);
  assert.equal(layout.width, 2 * box.w + box.gx);
});

test('le trait d\'une carte posée : à droite de la structure, une barre juste avant la carte, un trait jusqu\'à elle ; un trait droit quand elles sont à la même hauteur', () => {
  const from = { x: 0, y: 0, h: 66 };
  assert.equal(sidePath({ from, to: { x: 208, y: 15, h: 36 } }, box), `M196 33H202H208`, 'la carte posée est centrée sur la structure : un trait droit');
  assert.equal(sidePath({ from, to: { x: 208, y: 55, h: 36 } }, box), 'M196 33H202V73H208', 'une carte plus bas : la barre descend');
  assert.equal(sidePath({ from, to: { x: 420, y: 15, h: 36 } }, box), 'M196 33H414H420', 'la barre reste contre la carte posée, loin de la structure');
});

test('le trait entre deux personnes : en S d\'une carte au-dessus à celle en dessous, du bord de l\'une au bord de l\'autre quand elles sont côte à côte, rien pour la même', () => {
  const a = { x: 0, y: 0, h: 66 };
  const below = { x: 208, y: 100, h: 66 };
  assert.equal(relationPath(a, below, box), 'M98 66C98 83 306 83 306 100');
  assert.equal(relationPath(below, a, box), relationPath(a, below, box), 'le même trait dans les deux sens');
  assert.equal(relationPath(a, { x: 208, y: 20, h: 66 }, box), 'M196 33C202 33 202 53 208 53');
  assert.equal(relationPath(a, a, box), '');
});

test('les traits à dessiner : ceux des cartes posées et des relations ; un trait dont une carte manque n\'est pas dessiné ; la carte rangée l\'emporte sur celle qui est posée', () => {
  const roots = [node('r', 'R', [node('a', 'A', [], { sides: [side(1)] }), node('p2', 'Deux'), node('p3', 'Trois')])];
  const layout = layoutOrg(roots, { box, open: new Set(['r']) });
  const drawn = linkPaths(layout, [{ group: 'rel:X', line: 'solid', from: 'p2', to: 'p3' }, { group: 'rel:X', line: 'solid', from: 'p2', to: 'absent' }, { group: 'rel:X', line: 'solid', from: 'p2', to: 'p2' }], box);
  assert.deepEqual(drawn.map(link => [link.group, link.line]), [['sl:Site', 'dashed'], ['rel:X', 'solid']]);
  const twice = [node('r', 'R', [node('a', 'A', [], { sides: [side(2)] }), node('p2', 'Deux')])];
  const placed = layoutOrg(twice, { box, open: new Set(['r']) });
  const to = linkPaths(placed, [{ group: 'g', line: 'dashed', from: 'p2', to: 'a' }], box).at(-1).d;
  assert.equal(to, relationPath(at(placed, 'p2'), at(placed, 'a'), box), 'le trait part de la carte rangée, pas de celle qui est posée');
  assert.notEqual(to, relationPath(at(placed, 'p2', 'side'), at(placed, 'a'), box));
});

// ---------- le réglage ----------

const walk = (root, found = []) => { found.push(root); for (const child of root.children || []) if (typeof child !== 'string') walk(child, found); return found; };
const byFk = (root, fk) => walk(root).find(each => each.dataset && each.dataset.fk === fk);
function host(over = {}) {
  const calls = [];
  const draft = { table: 'Personnes', config: readConfig({ ...configFixture(), ...over }) };
  return { calls, t, schema, draft, repaint: () => calls.push('repaint'), changed: () => calls.push('changed'), focus: (...keys) => calls.push(`focus:${keys[0]}`) };
}

test('l\'onglet « Relations » : chaque relation a son trait (aucun, pointillés, trait plein) et un bloc « Liens à une structure » ; ce qui est choisi est enfoncé', () => {
  const h = host({ relations: [{ col: 'Assistant', label: 'Assistant·e', link: 'solid' }, { col: 'Referents', label: 'Référent·e' }], structLinks: [{ col: 'Site', label: 'Rattachement', line: 'dashed' }] });
  const root = relationsTab(h);
  const pressed = fk => byFk(root, fk).attrs['aria-pressed'];
  assert.deepEqual(['rk:0:none', 'rk:0:dashed', 'rk:0:solid', 'rk:1:none', 'rk:1:dashed', 'rk:1:solid'].map(pressed), ['false', 'false', 'true', 'true', 'false', 'false']);
  assert.deepEqual(['sk:0:dashed', 'sk:0:solid'].map(pressed), ['true', 'false']);
  assert.ok(byFk(root, 'sp:0') && byFk(root, 'sn:0') && byFk(root, 'sr:0') && byFk(root, 'sl-add'));
  assert.equal(byFk(root, 'sn:0').attrs.value, 'Rattachement');
  assert.equal(byFk(root, 'sp:0').className, 'an-lv-path');
  const empty = relationsTab(host());
  assert.ok(byFk(empty, 'sl-add'), 'le bloc est là sans lien, avec son bouton');
  assert.ok(walk(empty).some(each => each.className === 'an-set-hint' && each.children.includes(t('an.sl.empty'))));
  const todo = relationsTab(host({ structLinks: [{ col: 'Site' }] }));
  const draftLink = host({ structLinks: [{ col: 'Site' }] });
  draftLink.draft.config.structLinks.push({ col: '', label: '', line: 'dashed' });
  assert.equal(byFk(relationsTab(draftLink), 'sp:1').className, 'an-lv-todo', 'une colonne qui manque est orange');
  assert.ok(todo);
});

test('« Ajouter un lien à une structure » est grisé, avec sa raison, sans table ou sans hiérarchie : jamais masqué', () => {
  const noTable = host();
  noTable.draft.table = '';
  assert.equal(byFk(relationsTab(noTable), 'sl-add').attrs['aria-disabled'], 'true');
  assert.equal(byFk(relationsTab(noTable), 'sl-add').attrs.title, t('an.set.needTable'));
  const noLevels = host({ levels: [] });
  assert.equal(byFk(relationsTab(noLevels), 'sl-add').attrs.title, t('an.sl.needLevels'));
  assert.equal(byFk(relationsTab(host()), 'sl-add').attrs['aria-disabled'], undefined);
});

test('les gestes écrivent dans le brouillon : le trait d\'une relation (« Aucun » retire la clé), le trait d\'un lien, son retrait, son nom', () => {
  const h = host({ structLinks: [{ col: 'Site', label: '', line: 'dashed' }] });
  const rels = () => h.draft.config.relations;
  assert.equal(linksAct(h, 'rel-link', { index: '0', line: 'solid' }), true);
  assert.equal(rels()[0].link, 'solid');
  assert.deepEqual(h.calls.slice(-2), ['repaint', 'focus:rk:0:solid']);
  linksAct(h, 'rel-link', { index: '1', line: 'dashed' });
  assert.deepEqual(rels().map(rel => rel.link), ['solid', 'dashed']);
  linksAct(h, 'rel-link', { index: '0', line: '' });
  assert.equal('link' in rels()[0], false, '« Aucun » : la clé disparaît, la ligne se réécrit comme avant');
  linksAct(h, 'rel-link', { index: '1', line: 'dotted' });
  linksAct(h, 'rel-link', { index: '9', line: 'solid' });
  assert.equal(rels()[1].link, 'dashed', 'un trait inconnu, une relation absente : rien');
  linksAct(h, 'sl-line', { index: '0', line: 'solid' });
  assert.equal(h.draft.config.structLinks[0].line, 'solid');
  linksAct(h, 'sl-line', { index: '0', line: '' });
  linksAct(h, 'sl-line', { index: '0', line: 'zigzag' });
  assert.equal(h.draft.config.structLinks[0].line, 'solid', 'un lien à une structure a toujours un trait');
  const input = { dataset: { index: '0' }, value: 'Conseil scientifique' };
  linkInput(h, input);
  assert.equal(h.draft.config.structLinks[0].label, 'Conseil scientifique');
  linksAct(h, 'sl-remove', { index: '0' });
  assert.deepEqual(h.draft.config.structLinks, []);
  assert.equal(linksAct(h, 'rel-card', {}), false, 'un geste d\'un autre bloc n\'est pas pris');
});

test('une colonne ne sert qu\'une fois : celle d\'un lien à une structure n\'est plus offerte comme champ de la fiche', async () => {
  const { takenColumns } = await import('../js/annuaire/annuaire-setup-shared.js');
  const cfg = readConfig({ ...configFixture(), structLinks: [{ col: 'Site' }] });
  assert.ok(takenColumns(cfg).has('Site'));
  assert.ok(!takenColumns(readConfig(configFixture())).has('Site'));
});

test('les textes existent dans les deux langues avec les mêmes clés, vouvoiement compris', () => {
  const keys = lang => Object.keys(STRINGS[lang]).filter(key => /^an\.(org\.link|sl)\./.test(key) || /^an\.rel\.link/.test(key) || key === 'an.set.errLink').sort();
  assert.ok(keys('fr').length >= 20);
  assert.deepEqual(keys('en'), keys('fr'));
  for (const line of ['none', 'dashed', 'solid']) assert.ok(STRINGS.fr[`an.rel.link.${line}`] && STRINGS.en[`an.rel.link.${line}`]);
  assert.ok(keys('fr').every(key => !/\b(tu|ton|ta|tes)\b/i.test(STRINGS.fr[key])));
});

const css = readFileSync(new URL('../css/annuaire-look.css', import.meta.url), 'utf8');
const rule = selector => (css.match(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\:]/g, '\\$&')}\\s*\\{([^}]*)\\}`)) || [])[1] || '';

test('le style : pointillés pour un lien fonctionnel, trait plein pour un appui, en jetons ; la carte posée garde son fond (la carte estompée ne le garde pas)', () => {
  assert.match(rule('.an-org-canvas .an-lines path.an-fl[data-line="dashed"], .an-lg-s .an-fl[data-line="dashed"]'), /stroke-dasharray:\s*6 4/);
  assert.match(rule('.an-org-canvas .an-ocw.is-side[data-line="dashed"] .an-oc.is-person'), /border-style:\s*dashed/);
  assert.match(rule('.an-org-canvas .an-ocw.is-side[data-line="solid"] .an-oc.is-person'), /border-style:\s*solid/);
  assert.match(rule('.an-org-canvas .an-ocw.is-side .an-oc.is-person'), /background:\s*var\(--surface\)/);
  assert.match(rule('.an-org-canvas .an-ocw.is-side .an-oc.is-person[aria-pressed="true"]'), /border-color:\s*var\(--accent\)/, 'une carte posée choisie se voit');
  assert.doesNotMatch(rule('.an-org-legend'), /position:\s*absolute/, 'la légende est sous le dessin, jamais posée dessus : elle cacherait sa dernière rangée');
  assert.match(rule('.an-org-legend'), /flex:\s*none/, 'la légende garde sa hauteur : c\'est le dessin qui se réduit');
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/, 'aucune couleur en dur : des jetons');
});

test('copie d\'un sous-annuaire : les liens à une structure se gardent, une copie d\'avant n\'en a aucun', () => {
  const doc = documentFixture();
  const schema = schemaOf(doc._grist_Tables, doc._grist_Tables_column);
  const config = readConfig({ ...configFixture(), structLinks: [{ col: 'Site', label: 'Rattachement', line: 'dashed' }] });
  const people = buildPeople(config, 'Personnes', doc, schema);
  assert.ok(people.some(person => person.links.Site && person.links.Site.length), 'des personnes ont un lien à une structure');
  const back = unpackFiches(packFiches({ people, schema, at: '2026-12-08T12:00:00.000Z' }), config.levels.length);
  assert.deepEqual(back.people.map(person => person.links), people.map(person => person.links), 'la copie rend les liens tels que la lecture les a construits');
  const before = unpackFiches('{"people":[{"row":4,"name":"Une personne","levels":[],"fields":{},"rel":{}}]}', 0).people[0];
  assert.deepEqual(before.links, {}, 'une copie d\'avant les liens : aucun lien, sans exception');
});
