// « Jamais d'impasse » (04/12, docs/impasses.md) : ce que les contrôles de GFS proposent à la place d'une phrase sans bouton (le guide d'une fiche, les groupes,
// les liens entre espaces, la liste vide des groupes d'un annuaire, « Aucun fichier »). Du code pur sur des doublures ; le vrai clic, la fenêtre à 700 × 400, la
// page qui se recharge et le geste fait dans un vrai Grist se mesurent dans le labo (labo/run-impasses-gfs.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { readSpaces } from '../js/sharing/spaces-filing.js';
import { LinkControl } from '../js/sharing/link-control.js';

installFakeDocument();

const { GuideControl } = await import('../js/guide/guide-control.js');
const { GroupsControl } = await import('../js/annuaire/annuaire-groups-control.js');
const { chooseGroup } = await import('../js/annuaire/annuaire-setup-group.js');
const { emptyAction } = await import('../js/explorer/explorer-empty.js');
const { optionsTab } = await import('../js/annuaire/annuaire-setup-options.js');
const { readConfig } = await import('../js/annuaire/annuaire-config.js');

const { t } = createI18n('fr');
const asker = (answer, seen) => async opts => { seen.push(opts); return answer; };

// ---- le guide d'une fiche : « Voir les démarches » sans guide ----
function guide({ answer = true, block = null, access = true } = {}) {
  const seen = []; const notes = []; const before = [];
  const control = new GuideControl({ port: { doc: { listTables: async () => [], fetchTable: async () => ({ id: [] }) } }, container: { ownerDocument: document, append() {} }, t, locale: () => 'fr',
    inertTargets: () => [], ask: asker(answer, seen), notice: text => notes.push(text), writeBlock: () => block, fullAccess: () => access, identity: () => '' });
  return { control, seen, notes, before };
}

test('fiche sans guide : la phrase devient une question « Créer un guide… » ; « Annuler » laisse la fiche, rien ne s\'ouvre ni ne s\'écrit', async () => {
  const run = guide({ answer: false });
  assert.equal(await run.control.openForPerson(2, 7, () => run.before.push('avant')), false);
  assert.equal(run.seen.length, 1);
  assert.deepEqual([run.seen[0].title, run.seen[0].message, run.seen[0].confirmLabel, run.seen[0].cancelLabel],
    [t('imp.guide.title'), t('gd.person.noGuide'), t('imp.guide.create'), t('imp.cancel')]);
  assert.deepEqual([run.notes, run.before, run.control.isOpen], [[], [], false], 'ni avis, ni fiche fermée, ni fenêtre du guide');
});

test('fiche sans guide, document en lecture : un seul bouton « Fermer » avec la raison ; le guide n\'est pas proposé', async () => {
  const run = guide({ block: 'Ce document est en lecture' });
  assert.equal(await run.control.openForPerson(2, 7), false);
  assert.deepEqual([run.seen[0].note, run.seen[0].confirmLabel, run.seen[0].cancelLabel], ['Ce document est en lecture', t('imp.close'), undefined]);
});

test('fiche sans l\'accès complet : la phrase du niveau d\'accès reste une phrase (seul Grist le change)', async () => {
  const run = guide({ access: false });
  assert.equal(await run.control.openForPerson(2, 7), false);
  assert.deepEqual([run.seen, run.notes], [[], [t('gd.needsAccess')]]);
});

// ---- les groupes : document sans annuaire, liste de groupes vide ----
function groups({ answers = [true], annuaires = [[]], block = null, manage = {}, extra = {} } = {}) {
  const seen = []; const notes = []; const calls = [];
  const control = new GroupsControl({ t, container: null, inertTargets: () => [], ask: async opts => { seen.push(opts); return answers.shift(); }, notice: text => notes.push(text),
    port: { doc: {} }, rights: { manage: { activate: async tab => { calls.push(`activate:${tab}`); return manage.why || ''; } } }, schema: () => ({}), writeBlock: () => block,
    annuaires: async () => annuaires.length > 1 ? annuaires.shift() : annuaires[0], createAnnuaire: async () => { calls.push('createAnnuaire'); },
    read: async () => null, ...extra });
  return { control, seen, notes, calls };
}

test('groupes sans annuaire : « Créer un annuaire… » ouvre la fenêtre « Nouvel annuaire » ; si la personne y renonce, rien de plus ne lui est demandé', async () => {
  const run = groups({ annuaires: [[]] });
  assert.equal(await run.control.fromManage(), false);
  assert.deepEqual(run.calls, ['createAnnuaire']);
  assert.deepEqual([run.seen[0].title, run.seen[0].message, run.seen[0].confirmLabel], [t('imp.dir.title'), t('an.grp.noAnnuaire'), t('imp.dir.create')]);
  assert.equal(run.seen.length, 1, 'aucune seconde question');
  assert.deepEqual(run.notes, [], 'la question remplace l\'avis');
  const cancelled = groups({ answers: [false] });
  assert.equal(await cancelled.control.fromManage(), false);
  assert.deepEqual(cancelled.calls, []);
});

test('groupes sans annuaire, document en lecture : « Fermer » avec la raison, l\'annuaire n\'est pas créé', async () => {
  const run = groups({ block: 'Ce document est en lecture' });
  assert.equal(await run.control.fromManage(), false);
  assert.deepEqual([run.seen[0].note, run.seen[0].confirmLabel, run.calls], ['Ce document est en lecture', t('imp.close'), []]);
});

test('« Les personnes d\'un groupe » sans partage : la question « Activer le partage… » prévient du rechargement et appelle l\'activation ; une raison de refus se dit', async () => {
  const run = groups();
  await run.control.forSetup({ table: 'Personnes', row: 1 }, true).offer(true);
  assert.deepEqual(run.calls, ['activate:groups']);
  assert.deepEqual([run.seen[0].title, run.seen[0].message, run.seen[0].note, run.seen[0].confirmLabel],
    [t('imp.share.title'), t('an.opt.reGroupOff'), t('imp.group.reload'), t('imp.share.activate')]);
  const refused = groups({ manage: { why: 'Réservé aux propriétaires' } });
  await refused.control.forSetup({ table: 'Personnes', row: 1 }, true).offer(true);
  assert.deepEqual(refused.notes, ['Réservé aux propriétaires']);
  const cancelled = groups({ answers: [false] });
  await cancelled.control.forSetup({ table: 'Personnes', row: 1 }, true).offer(true);
  assert.deepEqual(cancelled.calls, []);
});

test('« Les personnes d\'un groupe » sans groupe : la question « Créer un groupe… » ; en lecture, « Fermer »', async () => {
  const run = groups({ answers: [false] });
  await run.control.forSetup({ table: 'Personnes', row: 1 }, true).offer(false);
  assert.deepEqual([run.seen[0].title, run.seen[0].message, run.seen[0].confirmLabel], [t('imp.group.title'), t('an.opt.reGroupNone'), t('imp.group.create')]);
  const reading = groups({ block: 'En lecture' });
  await reading.control.forSetup({ table: 'Personnes', row: 1 }, true).offer(false);
  assert.deepEqual([reading.seen[0].note, reading.seen[0].confirmLabel], ['En lecture', t('imp.close')]);
});

function setupHost(list, offer) {
  const calls = [];
  const { t: tr } = createI18n('fr');
  return { calls, t: tr, draft: { config: { edit: { group: { name: '', node: '', scope: 'below' } } } }, changed: () => calls.push('changed'), focus: () => {},
    groups: { why: '', list: async () => list, ...(offer ? { offer: async off => { calls.push(`offer:${off}`); } } : {}) }, list: async () => { calls.push('list'); return null; } };
}

test('le réglage d\'un annuaire : une liste de groupes vide laisse la place au bouton (la liste ne s\'ouvre pas), sans partage comme sans groupe', async () => {
  const off = setupHost(null, true);
  await chooseGroup(off);
  assert.deepEqual(off.calls, ['offer:true']);
  const none = setupHost([], true);
  await chooseGroup(none);
  assert.deepEqual(none.calls, ['offer:false']);
  const without = setupHost([], false);
  await chooseGroup(without);
  assert.deepEqual(without.calls, ['list'], 'sans le contrôleur de GFS, la liste dit la phrase comme avant');
});

// ---- les liens entre espaces : le partage n'est pas activé, aucun espace ----
const table = columns => ({ id: Object.values(columns)[0].map((_, at) => at + 1), ...columns });
const SPACES = table({ Key: ['ventes'], Name: ['Ventes'] });
const noSpace = () => readSpaces(table({ Key: [], Name: [] }), null);

function links({ spaces = null, owner = true, access = true, answers = [true], manage = true } = {}) {
  const seen = []; const notes = []; const calls = []; const picks = []; let current = spaces;
  const control = new LinkControl({ t, fullAccess: () => access, writeBlock: () => null, container: null, inertTargets: () => [], spaces: () => current, files: () => [],
    notice: text => notes.push(text), reader: { owner: async () => owner }, ask: async opts => { seen.push(opts); return answers.shift(); },
    pick: async options => { picks.push(options); return null; }, port: { doc: { fetchTable: async name => ({ GFS_Spaces: SPACES, GFS_Shares: table({ Target: [], Person: [], Right: [] }), GFS_Placement: table({ Target: [], Space: [], Folder: [] }) }[name]) } },
    refresh: async () => { calls.push('refresh'); },
    ...(manage ? { manage: { activate: async tab => { calls.push(`activate:${tab}`); return ''; }, open: async tab => { calls.push(`open:${tab}`); current = readSpaces(SPACES, null); } } } : {}) });
  return { control, seen, notes, calls, picks };
}
const SOURCE = { target: 'dossier:achats/Contrats', name: 'Contrats', kind: 'folder' };

test('« Lier dans un espace… » sans partage activé : la question « Activer le partage… », puis l\'activation ; « Annuler » ne fait rien', async () => {
  const run = links();
  assert.equal(await run.control.open(SOURCE), false);
  assert.deepEqual([run.seen[0].title, run.seen[0].message, run.seen[0].confirmLabel], [t('imp.share.title'), t('slink.why.off'), t('imp.share.activate')]);
  assert.deepEqual([run.calls, run.notes], [['activate:spaces'], []]);
  const cancelled = links({ answers: [false] });
  assert.equal(await cancelled.control.open(SOURCE), false);
  assert.deepEqual([cancelled.calls, cancelled.notes], [[], []]);
});

test('« Lier dans un espace… » sans espace : la question « Créer un espace… » ouvre « Gérer les partages » sur les espaces, puis l\'assistant reprend', async () => {
  const run = links({ spaces: noSpace() });
  assert.equal(await run.control.open(SOURCE), false, 'l\'assistant reprend : la personne y renonce ici (le choix de l\'espace ne répond rien)');
  assert.deepEqual([run.seen[0].title, run.seen[0].message, run.seen[0].confirmLabel], [t('imp.space.title'), t('slink.why.noSpace'), t('imp.space.create')]);
  assert.deepEqual(run.calls.slice(0, 2), ['open:spaces', 'refresh']);
  assert.equal(run.picks.length, 1, 'l\'assistant est reparti : le choix de l\'espace s\'ouvre, sur l\'espace que la personne vient de créer');
  assert.deepEqual(run.picks[0].items.map(item => item.value), ['ventes']);
});

test('« Lier dans un espace… » : pas propriétaire, « Fermer » avec la raison ; sans l\'accès complet ou sans `manage`, la phrase reste une phrase', async () => {
  const run = links({ owner: false });
  assert.equal(await run.control.open(SOURCE), false);
  assert.deepEqual([run.seen[0].note, run.seen[0].confirmLabel, run.calls], [t('slink.why.owner'), t('imp.close'), []]);
  const noAccess = links({ access: false });
  assert.equal(await noAccess.control.open(SOURCE), false);
  assert.deepEqual([noAccess.seen, noAccess.notes], [[], [t('share.noAccess')]]);
  const alone = links({ manage: false });
  assert.equal(await alone.control.open(SOURCE), false);
  assert.deepEqual([alone.seen, alone.notes], [[], [t('slink.why.off')]]);
});

// ---- « Aucun fichier » : le bouton « Nouveau » ----
test('« Aucun fichier » : le bouton « Nouveau » ouvre le menu de la barre', () => {
  let opened = 0;
  const button = emptyAction(t, 'new', { new: () => { opened += 1; } });
  assert.equal(button.tag, 'button');
  assert.equal(button.dataset.fk, 'empty-new');
  assert.equal(button.textContent, t('ex.new'));
  for (const listener of button.listeners.click) listener();
  assert.equal(opened, 1);
});

// ---- « Régler l'organigramme… » : un annuaire sans niveau (carte du porteur « Oui, les trois », 04/12) ----
const ANNUAIRE = { row: 1, name: 'Annuaire', table: 'Personnes' };
const NO_LEVELS = { merged: false, sub: false, admin: true, config: { levels: [] }, tree: {} };
const WITH_LEVELS = { ...NO_LEVELS, config: { levels: [{ label: 'Pôle', path: ['Pole'] }] } };

test('créer un groupe dans un annuaire sans niveau : « Régler l\'organigramme… » avec la phrase de toujours, aucun avis ; renoncer ou ne rien enregistrer arrête là', async () => {
  const asked = [];
  const run = groups({ extra: { levels: async (annuaire, message) => { asked.push([annuaire.row, message]); return false; } } });
  assert.equal(await run.control.create({ annuaire: ANNUAIRE, data: NO_LEVELS }), false);
  assert.deepEqual(asked, [[1, t('an.grp.noLevels')]]);
  assert.deepEqual([run.notes, run.seen], [[], []], 'la question du réglage remplace l\'avis, aucune autre fenêtre ne s\'ouvre');
});

test('créer un groupe : les niveaux posés, l\'annuaire se relit et la création reprend là où elle était ; un annuaire disparu entre-temps arrête là', async () => {
  const reads = [];
  const run = groups({ answers: [false], extra: { levels: async () => true, annuaires: async () => [ANNUAIRE], read: async annuaire => { reads.push(annuaire.row); return WITH_LEVELS; } } });
  assert.equal(await run.control.create({ annuaire: ANNUAIRE, data: NO_LEVELS, node: 'n1' }), false);
  assert.deepEqual(reads, [1], 'l\'annuaire est relu avec ses niveaux');
  assert.equal(run.seen[0].title, t('an.grp.off.title'), 'la création a repris : ici, la question du partage (la table des groupes n\'existe pas)');
  const gone = groups({ extra: { levels: async () => true, annuaires: async () => [], read: async () => assert.fail('rien à relire') } });
  assert.equal(await gone.control.create({ annuaire: ANNUAIRE, data: NO_LEVELS }), false);
  assert.deepEqual(gone.seen, []);
});

test('sans le contrôleur de l\'annuaire (`levels` absent), la phrase reste un avis, comme avant', async () => {
  const run = groups();
  assert.equal(await run.control.create({ annuaire: ANNUAIRE, data: NO_LEVELS }), false);
  assert.deepEqual([run.notes, run.seen], [[t('an.grp.noLevels')], []]);
});

test('le réglage, « Qui modifie les fiches » : sans niveau, la phrase porte « Régler l\'organigramme… » (passe à l\'onglet Hiérarchie) ; avec un niveau, rien de tel', () => {
  const walk = (node, found = []) => { found.push(node); for (const child of node.children || []) if (typeof child !== 'string') walk(child, found); return found; };
  const button = config => walk(optionsTab({ t, draft: { config: readConfig(config) }, ui: {}, editing: true, schema: {}, lock: null, groups: null, writeBlock: () => null }))
    .filter(node => node.dataset && node.dataset.fk === 'oe:levels');
  const [none] = button({ name: 'Nom' });
  assert.deepEqual([none.tag, none.dataset.act, none.dataset.tab, none.textContent], ['button', 'tab', 'hier', t('imp.levels.set')]);
  assert.deepEqual(button({ name: 'Nom', levels: [{ label: 'Pôle', path: ['Pole'] }] }), [], 'un niveau est posé : la phrase du réglage n\'a pas besoin du bouton');
});
