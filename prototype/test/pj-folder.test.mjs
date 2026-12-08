// Le dossier « Pièces jointes de Grist » de l'explorateur (js/explorer/pj-folder.js, explorer-pj-view.js, explorer-pj-menus.js) : ce que les cellules disent des pièces,
// la lecture une table à la fois, les phases (accès, échec, relecture), le téléchargement, les gestes grisés qui disent où se changent ces fichiers, et ce que la liste
// en montre. La vue à la vraie souris et les règles d'accès se mesurent dans un vrai Grist (labo/run-pj-folder.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { kindOf, extensionOf, readEntries, PjFolder, NO_PJ, pjKey } = await import('../js/explorer/pj-folder.js');
const { namesOf, fileColumns, idsOf } = await import('../js/files/attachment-cells.js');
const { pjItems } = await import('../js/explorer/explorer-pj-menus.js');
const { pjCaption, pjEmpty, pjBar, pjCrumbs, pjFacts } = await import('../js/explorer/explorer-pj-view.js');
const { listItems } = await import('../js/explorer/explorer-model.js');
const { Removal } = await import('../js/explorer/explorer-removal.js');
const { Clipboard } = await import('../js/explorer/explorer-clipboard.js');
const { targetOf, treeTarget } = await import('../js/explorer/explorer-newtab.js');
const { createI18n } = await import('../js/i18n/i18n.js');
const { TransferError } = await import('../js/broker/transfer.js');
const { downloadReason } = await import('../js/files/download-reason.js');

const { t } = createI18n('fr');
const { t: en } = createI18n('en');

// Un document : Contacts (colonnes Nom, Docs, Photo ; Docs et Photo sont des pièces jointes), Notes (rien), Factures (Scan), et les tables que GFS et Grist tiennent.
const SCHEMA = {
  Contacts: { columns: [{ id: 'Nom', genre: 'text' }, { id: 'Docs', genre: 'file' }, { id: 'Photo', genre: 'file' }] },
  Notes: { columns: [{ id: 'Texte', genre: 'text' }] },
  Factures: { columns: [{ id: 'Scan', genre: 'file' }] },
  GFS_Files: { columns: [{ id: 'Content', genre: 'file' }] },
  _grist_Attachments: { columns: [{ id: 'x', genre: 'file' }] },
};
const CONTACTS = { id: [1, 2, 3], Nom: ['Dupont', '', 'Martin'], Docs: [['L', 11, 12], null, ['L', 13]], Photo: [['L', 20], null, null] };
const META = { id: [11, 12, 13, 20, 99], fileName: ['Contrat.pdf', 'Plan.PNG', 'Budget.xlsx', 'Visage.jpg', 'Vieux.pdf'], fileSize: [4096, 1024, 2048, 512, 10],
  timeUploaded: [1762000000, 1762000100, 1762000200, 1762000300, 1762000400], timeDeleted: [null, null, null, null, 1762999999] };
const unnamed = n => t('pj.unnamed', { n });

test('un nom dit le type, l\'icône et si c\'est un PDF ; sans extension il ne dit rien ; un contenu dit son extension', () => {
  assert.deepEqual(kindOf('Contrat.pdf'), { type: 'PDF', icon: 'pdf', pdf: true });
  assert.deepEqual(kindOf('Plan.PNG'), { type: 'PNG', icon: 'picture', pdf: false });
  assert.deepEqual(kindOf('Budget.xlsx'), { type: 'XLSX', icon: 'grid', pdf: false });
  assert.deepEqual(kindOf('notes.txt'), { type: 'TXT', icon: 'doc', pdf: false });
  assert.deepEqual(kindOf('Pièce jointe n° 12'), { type: '', icon: 'doc', pdf: null });
  assert.equal(extensionOf('application/pdf'), 'pdf');
  assert.equal(extensionOf('image/jpeg; charset=x'), 'jpg');
  assert.equal(extensionOf('application/octet-stream'), '');
});

test('les colonnes « Pièces jointes » : celles du schéma, jamais une table de Grist ni de GFS ; les noms de la table des pièces et la date d\'envoi', () => {
  assert.deepEqual(fileColumns(SCHEMA), [{ table: 'Contacts', columns: ['Docs', 'Photo'] }, { table: 'Factures', columns: ['Scan'] }]);
  assert.deepEqual(fileColumns(null), []);
  assert.deepEqual(idsOf(['L', 3, 'x', 5]), [3, 5]);
  const names = namesOf(META);
  assert.deepEqual(names.get(11), { name: 'Contrat.pdf', size: 4096, ts: 1762000000, gone: false });
  assert.equal(names.get(99).gone, true);
  assert.equal(namesOf({ id: [1], fileName: ['a'], timeUploaded: [1762000000000] }).get(1).ts, 1762000000, 'une date en millisecondes est ramenée en secondes');
  assert.equal(namesOf(null).size, 0);
});

test('les fichiers d\'une table : une entrée par pièce, rangée sous Table/Colonne, jamais copiée ; une pièce supprimée n\'y est pas', () => {
  const [layout] = fileColumns(SCHEMA);
  const files = readEntries({ layout, definition: SCHEMA.Contacts, data: CONTACTS, names: namesOf(META), unnamed });
  assert.deepEqual(files.map(file => [file.name, file.folder, file.type, file.weight]), [['Contrat.pdf', 'Contacts/Docs', 'PDF', 4096], ['Plan.PNG', 'Contacts/Docs', 'PNG', 1024],
    ['Budget.xlsx', 'Contacts/Docs', 'XLSX', 2048], ['Visage.jpg', 'Contacts/Photo', 'JPG', 512]]);
  const first = files[0];
  assert.equal(first.key, pjKey('Contacts', 'Docs', 1, 11));
  assert.equal(first.key, 'pj:Contacts.Docs.1.11');
  assert.deepEqual([first.pj.table, first.pj.column, first.pj.row, first.pj.attachment, first.pj.label, first.pj.named, first.pj.pdf], ['Contacts', 'Docs', 1, 11, 'Dupont', true, true]);
  assert.equal(first.ts, 1762000000);
  assert.equal(first.trashed, null);
  assert.equal(first.pinned, false);
  assert.equal(files[2].pj.label, 'Martin');
  // une ligne sans texte : son numéro
  const second = readEntries({ layout, definition: SCHEMA.Contacts, data: { ...CONTACTS, Docs: [null, ['L', 11], null] }, names: namesOf(META), unnamed });
  assert.equal(second[0].pj.label, '2');
});

test('sans la table des pièces (règle d\'accès, non propriétaire) : « Pièce jointe n° N », ni type ni poids, et c\'est le contenu qui dit si c\'est un PDF', () => {
  const [layout] = fileColumns(SCHEMA);
  const files = readEntries({ layout, definition: SCHEMA.Contacts, data: CONTACTS, names: namesOf({ id: [] }), unnamed });
  assert.deepEqual(files.map(file => file.name), ['Pièce jointe n° 11', 'Pièce jointe n° 12', 'Pièce jointe n° 13', 'Pièce jointe n° 20']);
  assert.deepEqual([files[0].type, files[0].weight, files[0].ts, files[0].pj.named, files[0].pj.pdf], ['', 0, null, false, null]);
  assert.equal(readEntries({ layout, definition: SCHEMA.Contacts, data: null, names: new Map(), unnamed }).length, 0);
});

// Un banc : un document avec ses lectures notées.
function bench({ restricted = false, schema = SCHEMA, tables = { Contacts: CONTACTS, Factures: { id: [1], Scan: [['L', 30]] } }, meta = META, blob = new Blob(['x'], { type: 'application/pdf' }) } = {}) {
  const calls = [];
  const out = { calls, notices: [], delivered: [], changes: 0, state: { restricted, fail: null, failDownload: false, meta } };
  const folder = new PjFolder({
    t,
    schema: async () => { calls.push('schema'); if (out.state.fail === 'schema') throw new Error('refusé'); return schema; },
    fetchTable: async name => {
      calls.push(name);
      if (name === '_grist_Attachments') { if (out.state.meta === 'denied') throw new Error('non'); return out.state.meta; }
      if (out.state.fail === name) throw new Error(`table ${name} refusée`);
      return tables[name];
    },
    download: async id => { calls.push(`download:${id}`); if (out.state.failDownload) throw new TransferError('http', 'Cannot access attachment', 403); return blob; },
    deliver: (name, content) => out.delivered.push([name, content]),
    restricted: () => out.state.restricted, notice: text => out.notices.push(text), changed: () => { out.changes += 1; },
  });
  return Object.assign(out, { folder });
}

test('entrer lit le schéma seulement : les dossiers sont les tables et leurs colonnes, aucune donnée n\'est lue', async () => {
  const b = bench();
  await b.folder.enter();
  assert.deepEqual(b.calls, ['schema'], 'ni table ni pièce lue avant l\'ouverture d\'un dossier');
  assert.deepEqual(b.folder.folders(), ['Contacts', 'Contacts/Docs', 'Contacts/Photo', 'Factures', 'Factures/Scan']);
  assert.deepEqual(b.folder.files(), []);
  const facts = b.folder.facts();
  assert.deepEqual([facts.available, facts.phase, facts.none], [true, 'ok', false]);
  assert.deepEqual(b.folder.statusOf('Contacts'), { phase: 'unread', count: null, reason: '' });
  assert.ok(b.changes >= 2, 'la vue est redessinée à la lecture');
});

test('ouvrir un dossier lit sa table, elle seule ; la table des pièces avec elle ; chaque visite relit ; les comptes sont ceux du dossier', async () => {
  const b = bench();
  await b.folder.enter();
  b.calls.length = 0;
  await b.folder.visit('Contacts/Docs');
  assert.deepEqual(b.calls.sort(), ['Contacts', '_grist_Attachments'], 'Factures n\'est pas lue');
  assert.equal(b.folder.files().length, 4);
  assert.deepEqual([b.folder.statusOf('Contacts').count, b.folder.statusOf('Contacts/Docs').count, b.folder.statusOf('Contacts/Photo').count], [4, 3, 1]);
  assert.equal(b.folder.statusOf('Factures').phase, 'unread');
  b.calls.length = 0;
  await b.folder.visit('Contacts');
  assert.deepEqual(b.calls.sort(), ['Contacts', '_grist_Attachments'], 'une nouvelle visite relit : la liste est celle de Grist à cet instant');
  await b.folder.visit('Factures/Scan');
  assert.equal(b.folder.files().length, 5, 'les fichiers des tables déjà lues restent');
  assert.equal(b.folder.files().at(-1).name, 'Pièce jointe n° 30', 'une pièce que la table des pièces ne connaît pas : sans nom');
  await b.folder.visit('');
  await b.folder.visit('Inconnue');
});

test('la table des pièces illisible : les fichiers se listent sans nom ; une table refusée le dit, sans casser les autres ; réessayer la relit', async () => {
  const b = bench({ meta: 'denied' });
  await b.folder.enter();
  await b.folder.visit('Contacts');
  assert.deepEqual(b.folder.files().map(file => file.name).slice(0, 2), ['Pièce jointe n° 11', 'Pièce jointe n° 12']);
  b.state.fail = 'Factures';
  await b.folder.visit('Factures');
  const status = b.folder.statusOf('Factures/Scan');
  assert.deepEqual([status.phase, status.count], ['failed', null]);
  assert.match(status.reason, /refusée/);
  assert.equal(b.folder.statusOf('Contacts').phase, 'ok', 'les autres tables restent lisibles');
  b.state.fail = null;
  await b.folder.retry('Factures');
  assert.equal(b.folder.statusOf('Factures/Scan').phase, 'ok');
});

test('un schéma refusé : la phase le dit avec sa raison, « Réessayer » relit le schéma ; sans l\'accès complet rien ne se lit', async () => {
  const b = bench();
  b.state.fail = 'schema';
  await b.folder.enter();
  assert.equal(b.folder.facts().phase, 'failed');
  assert.match(b.folder.facts().reason, /refusé/);
  assert.deepEqual(b.folder.folders(), []);
  b.state.fail = null;
  await b.folder.retry('');
  assert.equal(b.folder.facts().phase, 'ok');
  const locked = bench({ restricted: true });
  await locked.folder.enter();
  assert.equal(locked.folder.facts().phase, 'restricted');
  assert.deepEqual(locked.calls, [], 'rien n\'est demandé à Grist sans l\'accès complet');
  const none = bench({ schema: { Notes: SCHEMA.Notes } });
  await none.folder.enter();
  assert.equal(none.folder.facts().none, true);
});

test('une lecture plus ancienne que la dernière est ignorée', async () => {
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  let first = true;
  const files = [];
  const folder = new PjFolder({ t, schema: async () => SCHEMA, deliver: () => {}, download: async () => new Blob([]), restricted: () => false, notice: () => {}, changed: () => {},
    fetchTable: async name => {
      if (name === '_grist_Attachments') return META;
      if (first) { first = false; await slow; return { id: [1], Nom: ['Vieux'], Docs: [['L', 11]], Photo: [null] }; }
      return { id: [1], Nom: ['Neuf'], Docs: [['L', 12]], Photo: [null] };
    } });
  await folder.enter();
  const old = folder.visit('Contacts');
  await folder.visit('Contacts');
  release();
  await old;
  files.push(...folder.files());
  assert.deepEqual(files.map(file => file.name), ['Plan.PNG'], 'la réponse arrivée la dernière mais lancée la première ne remplace pas la plus récente');
});

test('télécharger : la pièce part sur l\'ordinateur sous son nom ; sans nom elle reçoit l\'extension de son contenu ; un refus du serveur est dit, rien n\'est écrit', async () => {
  const b = bench();
  await b.folder.enter();
  await b.folder.visit('Contacts');
  const named = b.folder.files()[0];
  assert.equal(await b.folder.open(named), true);
  assert.equal(b.delivered[0][0], 'Contrat.pdf');
  assert.deepEqual(b.calls.filter(call => call.startsWith('download')), ['download:11']);
  assert.match(b.notices.at(-1), /Téléchargement de « Contrat\.pdf »/);
  const nameless = bench({ meta: { id: [] } });
  await nameless.folder.enter();
  await nameless.folder.visit('Contacts');
  await nameless.folder.open(nameless.folder.files()[0]);
  assert.equal(nameless.delivered[0][0], 'Pièce jointe n° 11.pdf', 'le contenu dit PDF');
  b.state.failDownload = true;
  assert.equal(await b.folder.open(named), false);
  assert.equal(b.delivered.length, 1, 'rien de plus n\'est parti');
  assert.match(b.notices.at(-1), /n’a pas pu être téléchargé : Grist refuse cette pièce \(code 403\)/, 'la phrase dit le code que le serveur a répondu');
});

test('un téléchargement qui échoue dit pourquoi, avec le code du serveur, en français et en anglais', () => {
  const cases = [
    [new TransferError('http', 'Cannot access attachment', 403), /refuse cette pièce \(code 403\)/, /refuses this attachment \(code 403\)/],
    [new TransferError('http', 'Not found', 404), /n’a plus cette pièce \(code 404\)/, /no longer has this attachment \(code 404\)/],
    [new TransferError('http', 'oops', 502), /répond 502/, /answers 502/],
    [new TransferError('network', 'x'), /n’a pas répondu \(réseau ou pare-feu\)/, /did not answer \(network or firewall\)/],
    [new TransferError('token', 'x'), /jeton/, /token/],
    [new TransferError('timeout', 'x'), /trop long/, /too long/],
    [new Error('Grist a coupé'), /Grist a coupé/, /Grist a coupé/],
  ];
  for (const [error, fr, english] of cases) {
    assert.match(downloadReason(error, t), fr);
    assert.match(downloadReason(error, en), english);
  }
  assert.doesNotMatch(downloadReason(new TransferError('frame', 'x'), t), /\{|undefined/, 'aucune variable laissée');
});

test('sans le dossier (explorateur seul) : la vue n\'existe pas et rien n\'est lu', async () => {
  const facts = NO_PJ.facts();
  assert.equal(facts.available, false);
  assert.deepEqual(NO_PJ.folders(), []);
  assert.equal(await NO_PJ.open({}), false);
});

test('la liste de la vue : les tables en dossiers, puis les colonnes, puis les fichiers de la colonne ; une table pas lue montre des dossiers sans compte', async () => {
  const b = bench();
  await b.folder.enter();
  const spare = b.folder.folders();
  const model = (state, files = b.folder.files()) => listItems(files, { view: 'pj', path: '', q: '', type: 'all', sort: { key: 'name', dir: 1 }, ...state },
    { locale: 'fr', typeLabel: file => file.type, spare });
  assert.deepEqual(model({}).rows.map(row => row.name), ['Contacts', 'Factures']);
  await b.folder.visit('Contacts');
  assert.deepEqual(model({ path: 'Contacts' }).rows.map(row => `${row.kind}:${row.name}:${row.count}`), ['folder:Docs:3', 'folder:Photo:1']);
  const column = model({ path: 'Contacts/Docs' });
  assert.deepEqual(column.rows.map(row => row.file.name), ['Budget.xlsx', 'Contrat.pdf', 'Plan.PNG']);
  assert.equal(column.rows.every(row => row.file.pj), true);
  assert.equal(column.covered.reduce((sum, file) => sum + file.weight, 0), 4096 + 1024 + 2048, 'le total du pied de fenêtre est le poids des fichiers montrés');
});

const ctx = (state, facts) => ({ t, state: { view: 'pj', ...state }, pjf: facts });

test('le fil d\'Ariane, les légendes et les phrases de la vue : un tiret avant lecture, jamais une page blanche', async () => {
  const b = bench();
  await b.folder.enter();
  const facts = () => b.folder.facts();
  const steps = path => pjCrumbs(ctx({ path }, facts())).map(node => node.textContent).filter(Boolean);
  assert.deepEqual(steps(''), ['Moi', 'Pièces jointes de Grist']);
  assert.deepEqual(steps('Contacts/Docs'), ['Moi', 'Pièces jointes de Grist', 'Contacts', 'Docs']);
  assert.equal(pjCaption(ctx({ path: '' }, facts()), { path: 'Contacts' }), '—', 'pas lu : ni « 0 fichier » ni un compte inventé');
  await b.folder.visit('Contacts');
  assert.equal(pjCaption(ctx({ path: 'Contacts' }, facts()), { path: 'Contacts/Docs' }), '3 fichiers');
  assert.equal(pjEmpty(ctx({ path: 'Factures/Scan' }, facts())), t('pj.reading'), 'sa table n\'est pas lue encore');
  const none = bench({ schema: { Notes: SCHEMA.Notes } });
  await none.folder.enter();
  assert.equal(pjEmpty(ctx({ path: '' }, none.folder.facts())), t('pj.none'));
  const locked = bench({ restricted: true });
  await locked.folder.enter();
  assert.equal(pjEmpty(ctx({ path: '' }, locked.folder.facts())), t('gfs.needsFullAccess'));
  const broken = bench();
  broken.state.fail = 'schema';
  await broken.folder.enter();
  const bar = pjBar(ctx({ path: '' }, broken.folder.facts()));
  assert.equal(bar.length, 1, 'une barre dit l\'échec');
  assert.match(bar[0].textContent, /ne se lisent pas/);
  assert.equal(bar[0].elements.at(-1).textContent, t('pj.retry'), 'avec « Réessayer »');
  assert.equal(pjBar(ctx({ path: '' }, facts())).length, 0);
  const file = b.folder.files()[0];
  assert.equal(pjFacts({ t }, file)[0], 'Ligne « Dupont » de la table Contacts, colonne Docs');
  assert.equal(en('pj.view'), 'Grist attachments');
});

// Le menu : jamais un geste masqué, jamais un geste qui touche aux cellules.
function menu(extra = {}) {
  const calls = [];
  const notices = [];
  const x = { t, view: 'pj', opts: { notice: text => notices.push(text), onAtelier: file => calls.push(['atelier', file.key]) }, shown: [], act: { activate: key => calls.push(['activate', key]) }, ...extra };
  return { x, calls, notices };
}
const label = item => (item === '-' ? '-' : item.label);

test('le menu d\'une pièce : télécharger, Atelier PDF pour un PDF, puis renommer, déplacer et supprimer grisés avec la phrase qui dit où ça se change', async () => {
  const b = bench();
  await b.folder.enter();
  await b.folder.visit('Contacts');
  const [pdf, png] = b.folder.files();
  const m = menu({ shown: b.folder.files() });
  const items = pjItems(m.x, pdf.key);
  assert.deepEqual(items.map(label), ['Télécharger', 'Atelier PDF', '-', 'Renommer', 'Déplacer vers…', 'Mettre à la corbeille']);
  items[0].run();
  items[1].run();
  assert.deepEqual(m.calls, [['activate', pdf.key], ['atelier', pdf.key]]);
  for (const grey of items.slice(3)) { assert.equal(grey.greyed, true); grey.run(); }
  assert.deepEqual(m.notices, [t('pj.readOnly'), t('pj.readOnly'), t('pj.readOnly')]);
  assert.equal(pjItems(m.x, png.key).map(label).includes('Atelier PDF'), false, 'un PNG ne va pas à l\'atelier (son nom dit ce que c\'est)');
  assert.equal(pjItems(m.x, 'pj:inconnu'), null);
  const nameless = bench({ meta: { id: [] } });
  await nameless.folder.enter();
  await nameless.folder.visit('Contacts');
  assert.equal(pjItems(menu({ shown: nameless.folder.files() }).x, nameless.folder.files()[0].key).map(label).includes('Atelier PDF'), true, 'sans nom, le contenu juge à l\'atelier');
  const folder = pjItems(m.x, 'dir:Contacts');
  assert.deepEqual(folder.map(label), ['Ouvrir le dossier', 'Renommer', 'Déplacer vers…', '-', 'Supprimer le dossier']);
  assert.deepEqual(folder.slice(1).filter(item => item !== '-').map(item => item.greyed), [true, true, true]);
});

test('supprimer, couper, copier dans cette vue : une phrase, jamais un geste sur les cellules ; Ctrl+V ne colle pas ici', async () => {
  const notices = [];
  const removal = new Removal({ opts: () => ({ i18n: { t: key => key }, notice: text => notices.push(text), appName: id => id, filing: {} }), view: () => 'pj', choice: () => false,
    files: () => [], trashed: () => [], bin: () => ({ handles: () => true, move: async () => assert.fail('rien ne part à la corbeille') }), keys: () => [], isOpen: () => true,
    select: () => {} });
  await removal.trash('pj:Contacts.Docs.1.11');
  await removal.trash('dir:Contacts');
  assert.deepEqual(notices, ['pj.readOnly', 'pj.folderReadOnly']);
  const clipboard = new Clipboard({ t: key => key, notice: text => notices.push(text), appName: id => id, copying: { handles: () => true }, file: () => assert.fail('aucune recherche de fichier'),
    where: () => ({ view: 'pj', path: 'Contacts' }), reveal: () => {}, filing: {} });
  clipboard.take('pj:Contacts.Docs.1.11', 'cut');
  clipboard.take('dir:Contacts', 'copy');
  assert.deepEqual(notices.slice(2), ['pj.readOnly', 'pj.folderReadOnly']);
  assert.equal(clipboard.held, null, 'rien n\'est retenu à coller');
  await clipboard.paste();
  assert.equal(notices.at(-1), 'clip.empty');
});

test('un nouvel onglet : la vue et ses lignes disent qu\'elles se lisent ici', () => {
  assert.deepEqual(targetOf('pj:Contacts.Docs.1.11', { files: [], view: 'pj' }), { why: 'pj' });
  assert.deepEqual(targetOf('dir:Contacts', { files: [], view: 'pj' }), { why: 'pj' });
  assert.deepEqual(treeTarget({ view: 'pj' }), { why: 'pj' });
  assert.deepEqual(targetOf('dir:Contacts', { files: [], view: 'folder' }), { place: { view: 'folder', path: 'Contacts' } }, 'ailleurs, rien ne change');
  assert.match(t('otab.why.pj'), /ici/);
});
