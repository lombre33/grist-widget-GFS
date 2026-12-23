// Ce que « Partager » sait d'un fichier (js/sharing/share-control.js ; contrats 11.7, point 13), en code pur : quelles tables se partagent, l'auteur lu dans la colonne que Grist écrit, « étendre » quand la table d'une app n'a
// pas encore les colonnes d'aide. La fenêtre à la souris se mesure sous Firefox (test/partager-firefox.mjs), les règles dans un vrai Grist (labo/run-partager-apps.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ShareControl } from '../js/sharing/share-control.js';
import { targetsOf } from '../js/sharing/sharing-model.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const PP = { id: 'publipostage', fichiers: [{ table: 'Publipostage_Modeles', colonnes: { id: 'id' } }] };
const table = columns => ({ id: [1, 2, 3], ...columns });
const control = ({ fetch, full = true, me = 'moi@x.fr', owner = true } = {}) => new ShareControl({
  t, targets: () => targetsOf([PP]), fullAccess: () => full, identity: () => me, writeBlock: () => null, reader: { owner: async () => owner },
  port: { doc: { fetchTable: fetch || (async () => { throw new Error('absente'); }) } },
});
const model = { app: 'publipostage', table: 'Publipostage_Modeles', row: 2, by: 'dernier@x.fr', key: 'publipostage:2' };
const pdf = { app: 'gfs-fichiers', table: 'GFS_Files', row: 1, by: 'Moi@x.fr', key: 'gfs-fichiers:abc' };

test('se partagent : les PDF de GFS et les fichiers d\'une app qui déclare sa table ; le reste est grisé avec sa phrase, et sans l\'accès complet aussi', () => {
  const share = control();
  assert.equal(share.whyNot(pdf), null);
  assert.equal(share.whyNot(model), null);
  assert.equal(share.whyNot({ app: 'autre', table: 'Autre', key: 'autre:1' }), t('share.unsupported'));
  assert.equal(share.whyNot({ ...model, table: 'Une_Autre_Table' }), t('share.unsupported'));
  assert.equal(control({ full: false }).whyNot(pdf), t('share.noAccess'));
});

test('la table d\'une app sans colonnes d\'aide : « étendre », pas « activer » ; table des partages absente : « activer »', async () => {
  const shares = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ Name: ['a', 'b', 'c'] }));
  const state = await control({ fetch: shares }).load(model);
  assert.deepEqual([state.active, state.extend, state.owner], [false, true, true]);
  const none = await control().load(model);
  assert.deepEqual([none.active, none.extend], [false, false]);
});

test('une table d\'app couverte : l\'auteur est celui que Grist a écrit (GFS_Author de la ligne), non le dernier qui l\'a modifiée', async () => {
  const fetch = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[], [], []], GFS_Readers: [[], [], []], GFS_Author: ['a@x.fr', 'Auteur@x.fr', ''] }));
  const state = await control({ fetch }).load(model);
  assert.equal(state.active, true);
  assert.equal(state.author, 'auteur@x.fr');
  assert.equal(state.canManage, true, 'le propriétaire gère');
  const mine = await control({ fetch, me: 'auteur@x.fr' }).load(model);
  assert.equal(mine.me, 'auteur@x.fr');
});

test('un PDF de GFS : l\'auteur est celui que Grist a écrit (GFS_Author de la ligne), non « Auteur » que l\'explorateur réécrit à chaque remplacement (audit du 09/11)', async () => {
  const fetch = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[], [], []], GFS_Readers: [[], [], []], GFS_Author: ['a@x.fr', 'Createur@x.fr', ''] }));
  const state = await control({ fetch }).load({ ...pdf, row: 2 });
  assert.equal(state.author, 'createur@x.fr', `pas « ${pdf.by.toLowerCase()} », le dernier qui a modifié`);
  assert.equal((await control({ fetch, me: 'moi@x.fr' }).load(pdf)).canManage, true, 'le propriétaire gère');
});

test('un éditeur ne lit pas GFS_Readers, GFS_Folder ni GFS_Ids : la table prête se reconnaît à GFS_Writers, l\'auteur éditeur ouvre la fenêtre de son fichier (mesuré dans un vrai Grist, 23/12)', async () => {
  const asEditor = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Direct: [], GFS_Seen: [], GFS_Writers: [[], [], []],
    GFS_Admins: [[], [], []], GFS_Author: ['a@x.fr', 'Editeur@x.fr', ''] }));
  for (const file of [model, pdf]) {
    const state = await control({ fetch: asEditor, me: 'editeur@x.fr', owner: false }).load({ ...file, row: 2 });
    assert.equal(state.active, true, `${file.app} : pas « pas prêts à être partagés »`);
    assert.equal(state.author, 'editeur@x.fr');
    assert.equal(state.canManage, true, 'l\'auteur gère son fichier');
  }
  const bare = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ Name: ['a', 'b', 'c'] }));
  assert.equal((await control({ fetch: bare, owner: false }).load(model)).extend, true, 'une table sans aucune colonne d\'aide reste à étendre');
});

test('un partage de PDF d\'avant l\'auteur protégé (colonnes d\'aide sans GFS_Author) : « compléter », rien n\'est lu de la colonne « Auteur »', async () => {
  const old = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[], [], []], GFS_Readers: [[], [], []] }));
  const state = await control({ fetch: old }).load(pdf);
  assert.deepEqual([state.active, state.extend, state.author], [false, 'upgrade', '']);
});

test('un partage d\'avant les liens entre espaces (colonnes d\'aide sans GFS_Seen) : « compléter »', async () => {
  const old = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Direct: [], GFS_Folder: [], GFS_Calc: [[], [], []],
    GFS_Readers: [[], [], []], GFS_Author: ['a@x.fr', '', ''] }));
  const state = await control({ fetch: old }).load(pdf);
  assert.deepEqual([state.active, state.extend], [false, 'upgrade']);
});

test('un partage d\'avant les espaces (colonnes d\'aide sans GFS_Calc) : « compléter », pour une app comme pour les PDF de GFS', async () => {
  const old = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Readers: [[], [], []], GFS_Author: ['a@x.fr', '', ''] }));
  const app = await control({ fetch: old }).load(model);
  assert.deepEqual([app.active, app.extend, app.owner], [false, 'upgrade', true]);
  const files = await control({ fetch: async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Readers: [[]] })) }).load(pdf);
  assert.equal(files.extend, 'upgrade');
});

test('un dossier d\'espace se partage (clé « dossier: »), « Moi » et un espace non : la phrase dit pourquoi ; la fenêtre hérite de l\'espace et des dossiers au-dessus', async () => {
  const info = { spaces: [{ key: 'achats', name: 'Achats', path: 'Espaces/Achats' }], placed: new Map(), folders: [] };
  const rows = { Target: ['*', 'espace:achats', 'dossier:achats/Contrats', 'dossier:achats/Contrats/Sous', 'dossier:achats/Autre'], Person: ['@editeurs', '#Achats', 'marc@x.fr', 'lea@x.fr', 'zoe@x.fr'], Right: ['lecture', 'lecture', 'ecriture', 'aucun', 'lecture'] };
  const fetch = async name => (name === 'GFS_Shares' ? { id: [1, 2, 3, 4, 5], ...rows } : { id: [] });
  const share = new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => 'moi@x.fr', writeBlock: () => null, reader: { owner: async () => true }, spaces: () => info, port: { doc: { fetchTable: fetch } } });
  assert.equal(share.whyNotFolder('Espaces/Achats/Contrats'), null);
  assert.equal(share.whyNotFolder('Espaces/Achats'), t('share.folder.space'));
  assert.equal(share.whyNotFolder('Espaces'), t('share.folder.space'));
  // Un dossier de « Moi » se partage ici : sa clé porte l'adresse de la personne, sans espace dont hériter.
  assert.equal(share.whyNotFolder('Perso/Dossier'), null);
  assert.equal(share.whyNotFolder(''), t('share.folder.personal'));
  assert.equal(share.whyNotFolder('Espaces/Inconnu/Dossier'), t('share.folder.space'));
  assert.deepEqual(share.folderFile('Perso/Dossier'), { key: 'dossier:moi:moi@x.fr/Perso/Dossier', name: 'Dossier', path: 'Perso/Dossier', mine: true });
  assert.equal(share.folderFile(''), null);
  assert.equal(share.folderFile('Espaces/Achats'), null);
  const mine = await share.load(share.folderFile('Perso/Dossier'));
  assert.deepEqual([mine.active, mine.owner, mine.me, mine.author, mine.folder, mine.canManage], [true, true, 'moi@x.fr', 'moi@x.fr', true, true]);
  assert.deepEqual(mine.shares.map(item => [item.who, item.right, item.inherited]), [['@editeurs', 'lecture', true]], 'seule la racine « tout le document » est héritée');
  // « Partager… » sur la ligne d'un espace (demande du 25/11) : l'espace entier se partage (clé « espace: », ni chemin ni app), sans changer ce que `whyNotFolder` et
  // `folderFile` disent (« Lier dans un espace… » s'en sert : un espace entier ne se lie pas).
  assert.equal(share.whyNotShareFolder('Espaces/Achats'), null);
  assert.equal(share.whyNotShareFolder('Espaces/Achats/Contrats'), null);
  assert.equal(share.whyNotShareFolder('Espaces'), t('share.folder.space'), 'la racine « Espaces » ne se partage pas');
  assert.equal(share.whyNotShareFolder('Espaces/Inconnu'), t('share.folder.space'), 'un espace que GFS ne connaît pas non plus');
  assert.equal(share.whyNotShareFolder(''), t('share.folder.personal'));
  assert.equal(share.whyNotShareFolder('Perso/Dossier'), null);
  const noAccess = new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => false, identity: () => 'moi@x.fr', writeBlock: () => null, reader: { owner: async () => true }, spaces: () => info,
    port: { doc: { fetchTable: fetch } } });
  assert.equal(noAccess.whyNotShareFolder('Espaces/Achats'), t('share.noAccess'), 'sans accès complet, l\'espace reste grisé avec sa raison');
  const space = share.shareFolderFile('Espaces/Achats');
  assert.deepEqual(space, { key: 'espace:achats', name: 'Achats', space: info.spaces[0], wholeSpace: true });
  assert.equal('path' in space || 'app' in space, false, 'un espace n\'est ni un dossier (chemin) ni un fichier (app) : l\'onglet « autre document » ne le prend pas pour un dossier');
  assert.deepEqual(share.shareFolderFile('Espaces/Achats/Contrats'), share.folderFile('Espaces/Achats/Contrats'));
  assert.deepEqual(share.shareFolderFile('Perso/Dossier'), share.folderFile('Perso/Dossier'));
  const whole = await share.load(space);
  assert.deepEqual([whole.active, whole.owner, whole.author, whole.folder, whole.canManage], [true, true, '', false, true]);
  assert.deepEqual(whole.shares.map(item => [item.who, item.right, item.inherited]).sort(), [['#Achats', 'lecture', false], ['@editeurs', 'lecture', true]],
    'un espace garde ses lignes à lui, et hérite seulement de la racine « tout le document »');
  // Un fichier rangé dans un espace porte lui aussi `space` (js/sharing/spaces-filing.js) : ce n'est PAS un espace entier, il hérite de l'espace et du dossier par son placement (régression mesurée dans un vrai Grist le 25/11).
  const placedFetch = async name => ({ GFS_Placement: { id: [1], Target: ['pdf:9'], Space: ['achats'], Folder: ['Contrats'] }, GFS_Spaces: { id: [1], Key: ['achats'], Name: ['Achats'] } }[name] || fetch(name));
  const placedShare = new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => 'moi@x.fr', writeBlock: () => null, reader: { owner: async () => true }, spaces: () => info,
    port: { doc: { fetchTable: placedFetch } } });
  const placed = await placedShare.load({ key: 'pdf:9', name: 'Fichier', app: 'gfs', space: { key: 'achats', folder: 'Contrats' } });
  assert.deepEqual(placed.shares.filter(item => item.inherited).map(item => [item.who, item.from.kind]).sort(), [['#Achats', 'space'], ['@editeurs', 'root'], ['marc@x.fr', 'folder']]);
  const folder = share.folderFile('Espaces/Achats/Contrats/Sous');
  assert.equal(folder.key, 'dossier:achats/Contrats/Sous');
  assert.equal(folder.name, 'Sous');
  assert.equal(folder.path, 'Espaces/Achats/Contrats/Sous', 'le chemin de l\'explorateur voyage avec le dossier d\'espace : les fichiers rangés dedans le portent');
  const state = await share.load(folder);
  assert.equal(state.active, true);
  const direct = state.shares.filter(item => !item.inherited);
  assert.deepEqual(direct.map(item => [item.who, item.right]), [['lea@x.fr', 'aucun']]);
  const inherited = state.shares.filter(item => item.inherited).map(item => [item.who, item.from.kind, item.from.name]).sort();
  assert.deepEqual(inherited, [['#Achats', 'space', 'Achats'], ['@editeurs', 'root', undefined], ['marc@x.fr', 'folder', 'Contrats']]);
  assert.equal(state.canManage, true, 'un propriétaire gère les droits d\'un dossier');
});

// Ce qui suit fige l'état que `load` rend (audit du code du 09/11, complexité 22 : la fonction est découpée sans que cet état change).
const shareRows = { id: [1, 2, 3, 4, 5, 6], Target: ['pdf:1', 'pdf:1', 'pdf:1', 'pdf:2', 'pdf:1', 'pdf:1'], Person: ['Zoe@x.fr', '@editeurs', '#Compta', 'ann@x.fr', 'ann@x.fr', ''], PersonL: ['', '', '', 'Marc@x.fr', '', ''], Right: ['lecture', 'lecture', 'ecriture', 'admin', 'admin', 'lecture'] };
const stamped = (extra = {}) => async name => {
  if (name === 'GFS_Shares') return { ...shareRows, ...extra };
  if (name === 'GFS_Groups') return { id: [1, 2], Name: ['Achats', null], Count: ['3', 'x'], Source: ['@x', null], People: ['a;b', null] };
  return table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[], [], []], GFS_Readers: [[], [], []], GFS_Author: ['a@x.fr', 'Auteur@x.fr', ''] });
};
const file = { ...pdf, key: 'pdf:1', row: 2 };

test('load : les personnes connues sont celles des lignes de partage (PersonL avant Person), sans catégorie ni groupe, en minuscules, sans doublon, triées', async () => {
  const state = await control({ fetch: stamped() }).load(file);
  assert.deepEqual(state.people, ['ann@x.fr', 'marc@x.fr', 'zoe@x.fr']);
});

test('load : les groupes viennent de la table des groupes (nom, nombre, source, personnes ici) ; une table illisible n\'en donne aucun', async () => {
  const state = await control({ fetch: stamped() }).load(file);
  assert.deepEqual(state.groups, [{ id: 1, name: 'Achats', count: 3, source: '@x', here: 'a;b', members: [], org: null, poste: null }], 'ni membres ni niveau : un groupe lu d\'une colonne');
  const broken = async name => { if (name === 'GFS_Groups') throw new Error('absente'); return stamped()(name); };
  assert.deepEqual((await control({ fetch: broken }).load(file)).groups, []);
});

test('load : le fichier ne rend que ses lignes de partage ; la table des partages illisible ou en erreur de lecture est « à activer » (extend false), le propriétaire gardé', async () => {
  const state = await control({ fetch: stamped() }).load(file);
  assert.deepEqual(state.shares.map(item => [item.who, item.right]).sort(), [['#Compta', 'ecriture'], ['@editeurs', 'lecture'], ['Zoe@x.fr', 'lecture'], ['ann@x.fr', 'admin'], ['', 'lecture']].sort());
  const wrong = async name => (name === 'GFS_Shares' ? { id: [1], Target: null } : stamped()(name));
  for (const fetch of [wrong, async name => { if (name === 'GFS_Shares') throw new Error('x'); return stamped()(name); }]) {
    const none = await control({ fetch }).load(file);
    assert.deepEqual([none.active, none.extend, none.owner, none.shares, none.people, none.me, none.author, none.canManage], [false, false, true, [], [], '', '', false]);
  }
  const shared = new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => 'moi@x.fr', writeBlock: () => null, reader: { owner: async () => false }, port: { doc: { fetchTable: async () => { throw new Error('x'); } } } });
  assert.equal((await shared.load(file)).owner, false);
});

test('load : la table de fichiers illisible, pour un fichier dont GFS pose l\'auteur, veut dire « étendre » ; pour un fichier dont l\'app tient l\'auteur, le partage reste actif', async () => {
  const lost = async name => { if (name === 'GFS_Files') throw new Error('absente'); return stamped()(name); };
  const state = await control({ fetch: lost }).load(file);
  assert.deepEqual([state.active, state.extend], [false, true]);
  const own = new ShareControl({ t, targets: () => [{ table: 'Notes', prefix: 'notes:', author: 'Auteur', stamped: false }], fullAccess: () => true, identity: () => 'moi@x.fr', writeBlock: () => null, reader: { owner: async () => false }, port: { doc: { fetchTable: async name => { if (name === 'Notes') throw new Error('absente'); return stamped()(name); } } } });
  const kept = await own.load({ app: 'notes', table: 'Notes', row: 1, by: 'Chef@x.fr', key: 'pdf:1' });
  assert.deepEqual([kept.active, kept.author], [true, 'chef@x.fr']);
});

test('load : qui gère les partages : le propriétaire, l\'auteur du fichier, une personne admin (valide et active, à son nom), et personne d\'autre ; jamais quand l\'écriture est bloquée', async () => {
  const owner = { reader: { owner: async () => false } };
  const make = ({ me, blocked = null, fetch = stamped() }) => new ShareControl({
    t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => me, writeBlock: () => blocked, ...owner, port: { doc: { fetchTable: fetch } },
  });
  assert.equal((await make({ me: 'auteur@x.fr' }).load(file)).canManage, true, 'l\'auteur');
  assert.equal((await make({ me: 'ANN@x.fr' }).load(file)).canManage, true, 'une personne admin à son nom, quelle que soit la casse');
  assert.equal((await make({ me: 'zoe@x.fr' }).load(file)).canManage, false, 'une lecture');
  assert.equal((await make({ me: 'inconnu@x.fr' }).load(file)).canManage, false);
  assert.equal((await make({ me: 'auteur@x.fr', blocked: 'bloqué' }).load(file)).canManage, false, 'écriture bloquée');
  const noAuthor = stamped();
  assert.equal((await make({ me: '', fetch: async name => (name === 'GFS_Files' ? table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[]], GFS_Readers: [[]], GFS_Author: ['', '', ''] }) : noAuthor(name)) }).load(file)).canManage, false, 'sans identité, un auteur vide ne gère pas');
  const inactive = stamped({ Active: [true, true, true, true, false, true], Valid: [true, true, true, true, true, true] });
  assert.equal((await make({ me: 'ann@x.fr', fetch: inactive }).load(file)).canManage, false, 'une admin qui n\'est plus active ne gère plus');
});

test('load : un fichier placé dans un espace hérite de l\'espace puis de chaque dossier du chemin (nom de l\'espace, sinon sa clé) ; placement illisible ou sans espace : rien hérité', async () => {
  const shares = { id: [1, 2, 3, 4], Target: ['espace:achats', 'dossier:achats/Contrats', 'dossier:achats/Contrats/Sous', 'dossier:achats/Autre'], Person: ['#Achats', 'marc@x.fr', 'lea@x.fr', 'zoe@x.fr'], Right: ['lecture', 'ecriture', 'lecture', 'lecture'] };
  const fetchFor = ({ place, spaces }) => async name => {
    if (name === 'GFS_Shares') return shares;
    if (name === 'GFS_Placement') { if (place instanceof Error) throw place; return place; }
    if (name === 'GFS_Spaces') { if (spaces instanceof Error) throw spaces; return spaces; }
    return table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[]], GFS_Readers: [[]], GFS_Author: ['a@x.fr', 'a@x.fr', ''] });
  };
  const placed = { id: [1, 2], Target: ['autre', 'pdf:1'], Space: ['x', 'achats'], Folder: ['', 'Contrats/Sous'] };
  const inherited = async setup => (await control({ fetch: fetchFor(setup) }).load(file)).shares.map(item => [item.who, item.from.kind, item.from.name]).sort();
  assert.deepEqual(await inherited({ place: placed, spaces: { id: [1], Key: ['achats'], Name: ['Achats'] } }), [['#Achats', 'space', 'Achats'], ['lea@x.fr', 'folder', 'Sous'], ['marc@x.fr', 'folder', 'Contrats']]);
  assert.deepEqual(await inherited({ place: placed, spaces: new Error('absente') }), [['#Achats', 'space', 'achats'], ['lea@x.fr', 'folder', 'Sous'], ['marc@x.fr', 'folder', 'Contrats']], 'sans la table des espaces, la clé tient lieu de nom');
  assert.deepEqual(await inherited({ place: new Error('absente'), spaces: { id: [] } }), []);
  assert.deepEqual(await inherited({ place: { id: [1], Target: ['pdf:1'], Space: [''], Folder: ['Contrats'] }, spaces: { id: [] } }), [], 'sans espace, aucun dossier ne compte');
  assert.deepEqual(await inherited({ place: { id: [1], Target: ['pdf:1'], Space: ['achats'], Folder: [null] }, spaces: { id: [1], Key: ['achats'], Name: [''] } }), [['#Achats', 'space', 'achats']], 'un espace sans dossier ; un nom vide : la clé');
});

test('un fichier rangé dans un dossier (« folder » est son dossier, un texte) se partage comme un autre : seul le dossier d\'espace de folderFile est traité en dossier', async () => {
  const fetch = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[]], GFS_Readers: [[]], GFS_Author: ['a@x.fr', 'a@x.fr', ''] }));
  const state = await control({ fetch }).load({ ...model, folder: 'Contrats' });
  assert.equal(state.active, true);
  assert.equal(state.author, 'a@x.fr');
  const filed = await control({ fetch }).load({ ...pdf, folder: 'Contrats/Sous' });
  assert.equal(filed.active, true);
});

test('load : les tables se lisent ensemble (un seul aller-retour avec Grist, pas quatre l\'un après l\'autre) et rendent le même état', async () => {
  let inFlight = 0;
  let most = 0;
  const fetch = async name => {
    inFlight += 1; most = Math.max(most, inFlight);
    await new Promise(resolve => setTimeout(resolve, 5));
    inFlight -= 1;
    return name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[], [], []], GFS_Readers: [[], [], []], GFS_Author: ['a@x.fr', 'Createur@x.fr', ''] });
  };
  const state = await control({ fetch }).load({ ...pdf, row: 2 });
  assert.ok(most >= 3, `les lectures partent ensemble (${most} en même temps)`);
  assert.deepEqual([state.active, state.author, state.canManage], [true, 'createur@x.fr', true]);
});

// Les rangées de GFS_Shares de ces essais : { Target, Person, Right, [Valid], [AdminsTarget] }.
const sharesTable = rows => ({ id: rows.map((_, i) => i + 1), Target: rows.map(row => row.Target), Person: rows.map(row => row.Person), Right: rows.map(row => row.Right),
  Valid: rows.map(row => row.Valid ?? true), Active: rows.map(() => true), Auteur: rows.map(row => row.Auteur || ''), AdminsTarget: rows.map(row => ['L', ...(row.AdminsTarget || [])]) });

test('le dossier de « Moi » : la fenêtre lit les lignes de sa cible (avec l\'adresse de la personne) et celles des dossiers au-dessus, la personne le gère sans être propriétaire', async () => {
  const rows = [{ Target: 'dossier:moi:moi@x.fr/Perso', Person: 'marc@x.fr', Right: 'lecture' }, { Target: 'dossier:moi:moi@x.fr/Perso/Sous', Person: 'lea@x.fr', Right: 'ecriture' },
    { Target: 'dossier:moi:moi@x.fr/Autre', Person: 'zoe@x.fr', Right: 'lecture' }, { Target: 'dossier:moi:quelquun@x.fr/Perso/Sous', Person: 'eve@x.fr', Right: 'lecture' }];
  const fetch = async name => (name === 'GFS_Shares' ? sharesTable(rows) : { id: [] });
  const owner = false;
  const share = new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => 'Moi@X.fr', writeBlock: () => null, reader: { owner: async () => owner },
    spaces: () => ({ spaces: [], placed: new Map(), folders: [] }), port: { doc: { fetchTable: fetch } } });
  const folder = share.folderFile('Perso/Sous');
  assert.equal(folder.key, 'dossier:moi:moi@x.fr/Perso/Sous', 'l\'adresse en minuscules');
  const state = await share.load(folder);
  assert.equal(state.canManage, true, 'la personne gère son dossier, sans être propriétaire');
  assert.deepEqual(state.shares.map(item => [item.who, item.right, item.inherited]), [['marc@x.fr', 'lecture', true], ['lea@x.fr', 'ecriture', false]].sort((a, b) => Number(a[2]) - Number(b[2]) || a[0].localeCompare(b[0])));
  assert.deepEqual(state.shares.filter(item => item.inherited).map(item => [item.from.kind, item.from.name]), [['folder', 'Perso']]);
  assert.equal(state.folder, true);
  // Sans adresse connue, le dossier ne se partage pas : la clé la porte.
  const unknown = new ShareControl({ t, fullAccess: () => true, identity: () => '', writeBlock: () => null, reader: { owner: async () => true }, spaces: () => null, port: { doc: { fetchTable: fetch } } });
  assert.equal(unknown.whyNotFolder('Perso'), t('share.folder.noAddress'));
  assert.equal(unknown.folderFile('Perso'), null);
});

test('un fichier hors d\'un espace hérite des dossiers de « Moi » que son auteur lui a donnés ; celui d\'une autre personne ou rangé dans un espace n\'en hérite pas', async () => {
  const rows = [{ Target: 'dossier:moi:moi@x.fr/Perso', Person: 'marc@x.fr', Right: 'lecture' }, { Target: 'dossier:moi:moi@x.fr/Perso/Sous', Person: 'lea@x.fr', Right: 'lecture' }];
  const make = (me, { placement } = {}) => new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => me, writeBlock: () => null,
    reader: { owner: async () => false }, port: { doc: { fetchTable: async name => (name === 'GFS_Shares' ? sharesTable(rows) : (name === 'GFS_Placement' ? (placement || { id: [] }) :
      (name === 'GFS_Files' ? table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[], [], []], GFS_Readers: [[], [], []], GFS_Author: ['moi@x.fr', 'moi@x.fr', 'moi@x.fr'] }) : { id: [] }))) } } });
  const file = { ...pdf, by: 'moi@x.fr', folder: 'Perso/Sous' };
  const mine = await make('moi@x.fr').load(file);
  assert.deepEqual(mine.shares.map(item => [item.who, item.inherited, item.from && item.from.name]).sort(), [['lea@x.fr', true, 'Sous'], ['marc@x.fr', true, 'Perso']]);
  const other = await make('autre@x.fr').load(file);
  assert.deepEqual(other.shares, [], 'la personne qui regarde n\'est pas l\'auteur : le dossier n\'est pas le sien');
  const placed = await make('moi@x.fr', { placement: { id: [1], Target: ['gfs-fichiers:abc'], Space: ['achats'], Folder: [''] } }).load(file);
  assert.deepEqual(placed.shares, [], 'un fichier d\'un espace n\'hérite pas du dossier de « Moi »');
});

test('administrer par un groupe : la personne qui en est membre gère les partages (Grist dit qui administre la cible, `AdminsTarget`) ; un autre éditeur non', async () => {
  const rows = [{ Target: 'gfs-fichiers:abc', Person: '#Achats', Right: 'admin', AdminsTarget: ['membre@x.fr', 'auteur@x.fr'] }];
  const fetch = async name => (name === 'GFS_Shares' ? sharesTable(rows) : (name === 'GFS_Files' ?
    table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [], GFS_Calc: [[], [], []], GFS_Readers: [[], [], []], GFS_Author: ['auteur@x.fr', 'auteur@x.fr', 'auteur@x.fr'] }) : { id: [] }));
  const make = me => new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => me, writeBlock: () => null,
    reader: { owner: async () => false }, port: { doc: { fetchTable: fetch } } });
  assert.equal((await make('Membre@X.fr').load(pdf)).canManage, true);
  assert.equal((await make('autre@x.fr').load(pdf)).canManage, false);
});

// Un dossier de « Moi » se désigne par le numéro de sa ligne d'état (js/sharing/folder-identity.js) : le partage suit le dossier quand on le renomme.
function folderControl({ rows, folderRows = [], created = [] }) {
  const fetch = async name => (name === 'GFS_Shares' ? sharesTable(rows) : { id: [] });
  const rangement = { folderRows: async () => folderRows,
    folderIds: async paths => { created.push(...paths); return new Map(paths.map((path, at) => [path, 40 + at])); } };
  return new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => 'Moi@X.fr', writeBlock: () => null, reader: { owner: async () => false },
    spaces: () => ({ spaces: [], placed: new Map(), folders: [] }), rangement, port: { doc: { fetchTable: fetch } } });
}

test('le dossier de « Moi » : la fenêtre lit les partages par son numéro ET ceux d\'avant par son chemin, et ceux de ses dossiers parents de même', async () => {
  const rows = [{ Target: 'dossier:moi:moi@x.fr//12', Person: 'marc@x.fr', Right: 'lecture' }, { Target: 'dossier:moi:moi@x.fr/Perso/Sous', Person: 'lea@x.fr', Right: 'ecriture' },
    { Target: 'dossier:moi:moi@x.fr//11', Person: 'zoe@x.fr', Right: 'lecture' }, { Target: 'dossier:moi:moi@x.fr//99', Person: 'eve@x.fr', Right: 'lecture' },
    { Target: 'dossier:moi:moi@x.fr/Perso', Person: 'ann@x.fr', Right: 'lecture' }];
  const share = folderControl({ rows, folderRows: [{ id: 11, path: 'Perso' }, { id: 12, path: 'Perso/Sous' }] });
  const state = await share.load(share.folderFile('Perso/Sous'));
  assert.deepEqual(state.shares.map(item => [item.who, item.inherited, item.from && item.from.name]).sort(),
    [['ann@x.fr', true, 'Perso'], ['lea@x.fr', false, null], ['marc@x.fr', false, null], ['zoe@x.fr', true, 'Perso']], 'le numéro d\'un autre dossier (99) n\'est pas lu');
});

test('un fichier rangé dans un dossier de « Moi » hérite aussi des partages posés par numéro', async () => {
  const rows = [{ Target: 'dossier:moi:moi@x.fr//11', Person: 'marc@x.fr', Right: 'lecture' }];
  const fetch = async name => (name === 'GFS_Shares' ? sharesTable(rows) : (name === 'GFS_Files' ? table({ GFS_Direct: [], GFS_Seen: [], GFS_Ids: [], GFS_Folder: [],
    GFS_Calc: [[], [], []], GFS_Readers: [[], [], []], GFS_Author: ['moi@x.fr', 'moi@x.fr', 'moi@x.fr'] }) : { id: [] }));
  const share = new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => 'moi@x.fr', writeBlock: () => null, reader: { owner: async () => false },
    rangement: { folderRows: async () => [{ id: 11, path: 'Perso' }] }, port: { doc: { fetchTable: fetch } } });
  const state = await share.load({ ...pdf, by: 'moi@x.fr', folder: 'Perso' });
  assert.deepEqual(state.shares.map(item => [item.who, item.inherited, item.from.name]), [['marc@x.fr', true, 'Perso']]);
});

test('keyOf : un dossier de « Moi » reçoit la clé de sa ligne d\'état (écrite au besoin) ; un dossier d\'espace garde la sienne ; sans le rangement, le chemin d\'avant', async () => {
  const created = [];
  const share = folderControl({ rows: [], created });
  assert.equal(await share.keyOf(share.folderFile('Perso/Sous')), 'dossier:moi:moi@x.fr//40');
  assert.deepEqual(created, ['Perso/Sous']);
  const space = { key: 'dossier:achats/Contrats', mine: false };
  assert.equal(await share.keyOf(space), 'dossier:achats/Contrats');
  const without = control();
  assert.equal(await without.keyOf({ key: 'dossier:moi:moi@x.fr/Perso', path: 'Perso', mine: true }), 'dossier:moi:moi@x.fr/Perso');
  const broken = new ShareControl({ t, fullAccess: () => true, identity: () => 'moi@x.fr', writeBlock: () => null, reader: { owner: async () => true },
    rangement: { folderIds: async () => { throw new Error('refusé'); } }, port: { doc: { fetchTable: async () => ({ id: [] }) } } });
  assert.equal(await broken.keyOf({ key: 'dossier:moi:moi@x.fr/Perso', path: 'Perso', mine: true }), 'dossier:moi:moi@x.fr/Perso', 'la ligne ne s\'écrit pas : le partage garde son chemin');
});

test('un partage d\'avant GFS_Ids (colonnes d\'aide sans elle) : « compléter », la clé par numéro ne vaudrait rien', async () => {
  const old = async name => (name === 'GFS_Shares' ? table({ Target: [], Person: [] }) : table({ GFS_Direct: [], GFS_Seen: [], GFS_Folder: [], GFS_Calc: [[], [], []],
    GFS_Readers: [[], [], []], GFS_Author: ['a@x.fr', 'a@x.fr', ''] }));
  const state = await control({ fetch: old }).load(pdf);
  assert.deepEqual([state.active, state.extend], [false, 'upgrade']);
});

test('ajouter un partage à un dossier de « Moi » : la ligne porte le numéro de la ligne d\'état du dossier ; pour un fichier ou un dossier d\'espace, la cible de la fenêtre', async () => {
  const written = [];
  const share = new ShareControl({ t, targets: () => targetsOf([PP]), fullAccess: () => true, identity: () => 'moi@x.fr', writeBlock: () => null, reader: { owner: async () => true },
    rangement: { folderIds: async paths => new Map(paths.map(path => [path, 7])) }, port: { doc: { fetchTable: async () => ({ id: [] }), applyUserActions: async actions => written.push(...actions) } } });
  const record = { Target: 'dossier:moi:moi@x.fr/Perso', Person: 'marc@x.fr', Right: 'lecture' };
  assert.deepEqual(await share.add(share.folderFile('Perso'), record), { ok: true });
  assert.deepEqual(await share.add(pdf, { ...record, Target: 'gfs-fichiers:abc' }), { ok: true });
  assert.deepEqual(written.map(action => action[3].Target), ['dossier:moi:moi@x.fr//7', 'gfs-fichiers:abc']);
});
