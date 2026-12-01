// La cloche Notifications (js/sharing/notifications.js) : les articles de son menu d'après les arrivées qui attendent une réponse. Le dessin (la pastille, le menu à 700 × 400) se mesure sous Firefox
// (test/partages-recus-firefox.mjs) et dans un vrai Grist (labo/run-partages-recus.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notificationItems, noticeOpening, SHOWN } from '../js/sharing/notifications.js';
import { createI18n } from '../js/i18n/i18n.js';

const FR = createI18n('fr');
const EN = createI18n('en');
const arrival = (n, by = 'Compta <compta@exemple.fr>') => ({ key: `gfs-recus:GFS_Received:f${n}`, id: `f${n}`, name: `Contrat ${n}.pdf`, by });

function setup(pending, i18n = FR) {
  const log = { asked: [], notices: [], opened: 0 };
  const items = notificationItems({ t: i18n.t, pending, notice: text => log.notices.push(text), ask: file => log.asked.push(file.id), openShared: () => { log.opened += 1; } });
  return { items, log };
}

test('sans arrivée à accepter, la ligne reste, grisée, et son clic dit ce qui s\'annonce ici', () => {
  const { items, log } = setup([]);
  assert.equal(items[0].label, 'Aucune notification');
  assert.equal(items[0].greyed, true);
  items[0].run();
  assert.match(log.notices[0], /Ce que l’on vous donne dans ce document/);
  assert.match(log.notices[0], /un fichier partagé depuis un autre document Grist aussi/);
  assert.equal(items[1], '-');
  assert.equal(items[2].label, 'Ouvrir « Partagés avec moi »', 'la vue reste atteignable, vide ou non');
});

test('chaque arrivée à accepter est une ligne : le fichier, celui qui partage, et le clic pose la question de CE fichier', () => {
  const { items, log } = setup([arrival(1), arrival(2)]);
  assert.deepEqual(items.slice(0, 2).map(item => item.label), ['« Contrat 1.pdf » de Compta, à accepter', '« Contrat 2.pdf » de Compta, à accepter']);
  assert.ok(items.slice(0, 2).every(item => !item.greyed && item.icon === 'users'));
  items[1].run();
  assert.deepEqual(log.asked, ['f2']);
  assert.equal(items.at(-1).label, 'Ouvrir « Partagés avec moi »');
  items.at(-1).run();
  assert.equal(log.opened, 1);
});

test('un envoyeur inconnu ne laisse pas de « de  » vide, et un fichier sans nom reste lisible', () => {
  const { items } = setup([{ ...arrival(1), by: '' }, { ...arrival(2), name: '' }]);
  assert.equal(items[0].label, '« Contrat 1.pdf », à accepter');
  assert.match(items[1].label, /^« .+ » de Compta, à accepter$/);
});

test('au-delà de la limite, le menu nomme les premières et compte les autres dans l\'article qui ouvre la vue', () => {
  const { items } = setup(Array.from({ length: SHOWN + 3 }, (_, i) => arrival(i + 1)));
  assert.equal(items.filter(item => item.icon === 'users').length, SHOWN);
  assert.equal(items.at(-1).label, 'Voir 3 autres dans « Partagés avec moi »');
});

test('l\'anglais dit la même chose', () => {
  const { items } = setup([arrival(1)], EN);
  assert.equal(items[0].label, '“Contrat 1.pdf” from Compta, to accept');
  assert.equal(items.at(-1).label, 'Open “Shared with me”');
  assert.equal(setup([], EN).items[0].label, 'No notifications');
});

test('les fichiers d\'un dossier reçu n\'ont qu\'une ligne, celle du dossier : un clic pose la question du dossier ; les fichiers sans dossier gardent leur ligne', () => {
  const inFolder = (n, folder) => ({ ...arrival(n), received: { table: 'GFS_Received', row: n, state: 'pending', folder } });
  const asked = [];
  const items = notificationItems({ t: FR.t, pending: [inFolder(1, 'Contrats'), inFolder(2, 'Contrats'), inFolder(3, 'Contrats'), inFolder(4, ''), { ...inFolder(5, 'Devis'), by: '' }], notice() {}, ask: file => asked.push(file.id), askFolder: folder => asked.push(`dossier ${folder.name}`), openShared() {} });
  assert.deepEqual(items.slice(0, 3).map(item => item.label), ['Dossier « Contrats » de Compta : 3 fichiers à accepter', 'Dossier « Devis » : 1 fichier à accepter', '« Contrat 4.pdf » de Compta, à accepter']);
  items[0].run();
  items[1].run();
  items[2].run();
  assert.deepEqual(asked, ['dossier Contrats', 'dossier Devis', 'f4']);
  const en = notificationItems({ t: EN.t, pending: [inFolder(1, 'Contracts'), inFolder(2, 'Contracts')], notice() {}, ask() {}, askFolder() {}, openShared() {} });
  assert.equal(en[0].label, 'Folder “Contracts” from Compta: 2 files to accept');
});

// Ce qu'on a donné à la personne dans le document (js/sharing/notice-model.js, js/sharing/notice-store.js) : la cloche le nomme, le clic l'ouvre et le marque lu.
function withGiven(given, pending = [], i18n = FR) {
  const log = { opened: [], marked: 0, notices: [], shared: 0 };
  const items = notificationItems({ t: i18n.t, pending, notices: { items: given, unread: given.filter(item => !item.lu).length }, notice: text => log.notices.push(text),
    ask: () => {}, openNotice: item => log.opened.push(item.cle), markAll: () => { log.marked += 1; }, openShared: () => { log.shared += 1; } });
  return { items, log };
}
const given = (type, nom, par = 'chef@exemple.org', lu = false) => ({ cle: `${type}|${nom}`, type, cible: nom, nom, par, lu });

test('ce qui est donné : une ligne par chose non lue, avec qui l\'a donnée, dans la langue de la personne', () => {
  const { items } = withGiven([given('fichier', 'Contrat.pdf'), given('dossier', 'Formation'), given('espace', 'Finances'), given('espace', 'RH', ''), given('fichier', 'Vu.pdf', 'x@y.fr', true)]);
  assert.deepEqual(items.slice(0, 4).map(item => item.label), ['chef@exemple.org vous a donné « Contrat.pdf »', 'chef@exemple.org vous a donné le dossier « Formation »',
    'chef@exemple.org vous a ouvert l’espace « Finances »', 'L’espace « RH » vous est ouvert']);
  assert.ok(items.slice(0, 4).every(item => item.icon === 'users' && !item.greyed));
  assert.equal(items.some(item => /Vu\.pdf/.test(item.label || '')), false, 'ce qui est lu n\'est plus annoncé');
  const en = withGiven([given('fichier', 'Contrat.pdf'), given('espace', 'RH', '')], [], EN).items;
  assert.deepEqual(en.slice(0, 2).map(item => item.label), ['chef@exemple.org gave you “Contrat.pdf”', 'The space “RH” is open to you']);
});

test('le clic sur ce qui est donné l\'ouvre ; « Tout marquer comme lu » est là, grisé et expliqué quand tout est lu', () => {
  const { items, log } = withGiven([given('espace', 'Finances')]);
  items[0].run();
  assert.deepEqual(log.opened, ['espace|Finances']);
  const markAll = items.find(item => item.label === 'Tout marquer comme lu');
  assert.ok(markAll && !markAll.greyed);
  markAll.run();
  assert.equal(log.marked, 1);
  const none = withGiven([given('fichier', 'Lu.pdf', 'a@b.fr', true)]);
  const grey = none.items.find(item => item.label === 'Tout marquer comme lu');
  assert.equal(grey.greyed, true, 'grisé, jamais masqué');
  grey.run();
  assert.match(none.log.notices[0], /toutes les notifications sont lues/);
  assert.equal(none.items[0].label, 'Aucune notification');
});

test('les arrivées à accepter passent devant ce qui est donné, et six lignes au plus ; les autres sont comptées dans « Voir N autres »', () => {
  const { items } = withGiven([given('fichier', 'A'), given('fichier', 'B'), given('fichier', 'C'), given('fichier', 'D')], [arrival(1), arrival(2), arrival(3)]);
  assert.deepEqual(items.slice(0, 3).map(item => /à accepter/.test(item.label)), [true, true, true]);
  assert.equal(items.filter(item => item.icon === 'users').length, SHOWN);
  assert.equal(items.at(-1).label, 'Voir 1 autres dans « Partagés avec moi »');
});

test('sans magasin de notifications (les essais de l\'explorateur seul), la cloche ne montre que les arrivées, comme avant', () => {
  const { items } = setup([arrival(1)]);
  assert.equal(items.some(item => item.label === 'Tout marquer comme lu'), false);
  assert.equal(items.length, 3);
});

// Les nouveautés d'un fichier suivi (js/sharing/watch-model.js) : une ligne mère par fichier, son détail en retrait (demande du porteur, 01/12).
const event = (n, type, cible = 'pp:1', by = 'anne@exemple.fr', extra = {}) => ({ cle: `${type}|${cible}|${n}`, type, cible, nom: cible === 'pp:1' ? 'Contrat' : 'Devis', par: by,
  quand: 1700000000 + n * 60, lu: false, row: n, ...extra });

function bell(items, pending = [], more = {}) {
  const log = { opened: [], notices: [] };
  const lines = notificationItems({ t: FR.t, pending, notices: { items, unread: items.length }, notice: text => log.notices.push(text), ask() {}, askFolder() {},
    openNotice: item => log.opened.push(item.cle), markAll() {}, openShared() {}, when: item => `à ${item.quand}`, ...more });
  return { lines, log };
}

test('plusieurs nouveautés d\'un même fichier : une ligne mère qui les compte, leur détail replié dessous', () => {
  const { lines, log } = bell([event(3, 'modifie'), event(2, 'modifie', 'pp:1', 'bob@exemple.fr'), event(1, 'modifie')]);
  assert.equal(lines[0].label, '3 modifications sur « Contrat »');
  assert.equal(lines[0].icon, 'edit');
  assert.equal(lines[0].run, undefined, 'la ligne mère déplie : elle n\'a pas d\'action à elle');
  assert.deepEqual(lines[0].fold.map(child => child.label), ['anne@exemple.fr a modifié', 'bob@exemple.fr a modifié', 'anne@exemple.fr a modifié']);
  assert.deepEqual(lines[0].fold.map(child => child.hint), ['à 1700000180', 'à 1700000120', 'à 1700000060']);
  lines[0].fold[1].run();
  assert.deepEqual(log.opened, ['modifie|pp:1|2'], 'un clic sur le détail ouvre cette nouveauté');
  assert.deepEqual(lines.slice(1).map(line => line.label || line), ['-', 'Tout marquer comme lu', 'Ouvrir « Partagés avec moi »'], 'une seule ligne mère, puis le pied du menu');
});

test('une seule nouveauté reste une ligne simple, dite en une phrase, sans repli', () => {
  const { lines, log } = bell([event(1, 'commentaire')]);
  assert.equal(lines[0].label, 'anne@exemple.fr a commenté « Contrat »');
  assert.equal(lines[0].icon, 'chat');
  assert.equal(lines[0].fold, undefined);
  lines[0].run();
  assert.deepEqual(log.opened, ['commentaire|pp:1|1']);
});

test('des nouveautés de sortes différentes : « n nouveautés », et chaque détail dit sa sorte ; une proposition n\'a pas d\'auteur à nommer', () => {
  const { lines } = bell([event(3, 'proposition', 'pp:1', ''), event(2, 'commentaire'), event(1, 'mention', 'pp:1', '')]);
  assert.equal(lines[0].label, '3 nouveautés sur « Contrat »');
  assert.equal(lines[0].icon, 'bell');
  assert.deepEqual(lines[0].fold.map(child => child.label), ['Modification proposée', 'anne@exemple.fr a commenté', 'Vous êtes cité']);
  assert.deepEqual(lines[0].fold.map(child => child.icon), ['edit', 'chat', 'chat']);
});

test('deux fichiers : une ligne mère chacun, et un fichier donné se range sous la ligne de ses nouveautés', () => {
  const given = { cle: 'fichier|pp:1', type: 'fichier', cible: 'pp:1', nom: 'Contrat', par: 'chef@exemple.fr', quand: 1700000001, lu: false, row: 9 };
  const { lines } = bell([event(5, 'commentaire', 'pp:2'), event(4, 'commentaire', 'pp:2'), event(3, 'modifie'), given]);
  assert.equal(lines[0].label, '2 commentaires sur « Devis »');
  assert.equal(lines[1].label, '2 nouveautés sur « Contrat »');
  assert.deepEqual(lines[1].fold.map(child => child.label), ['anne@exemple.fr a modifié', 'chef@exemple.fr vous l’a donné']);
});

test('une ligne mère compte pour une seule ligne dans la limite du menu ; le reste se compte dans « Voir n autres »', () => {
  const items = Array.from({ length: SHOWN + 2 }, (_, i) => [event(i * 2 + 1, 'modifie', `pp:${i + 10}`), event(i * 2 + 2, 'modifie', `pp:${i + 10}`)]).flat();
  const { lines } = bell(items);
  assert.equal(lines.filter(line => line.fold).length, SHOWN);
  assert.equal(lines.at(-1).label, 'Voir 2 autres dans « Partagés avec moi »');
});

test('en anglais, les lignes mères et leur détail sont dits sans accroc ; sans le nom de l\'auteur, la phrase reste entière', () => {
  const { lines } = bell([event(2, 'modifie', 'pp:1', ''), event(1, 'modifie', 'pp:1', '')], [], { t: EN.t });
  assert.equal(lines[0].label, '2 changes on “Contrat”');
  assert.deepEqual(lines[0].fold.map(child => child.label), ['Changed', 'Changed']);
});

test('un clic sur une nouveauté d\'un fichier l\'ouvre et marque lues toutes celles de ce fichier ; une chose donnée seule garde son geste d\'avant', () => {
  const items = [event(3, 'modifie'), event(2, 'commentaire'), event(1, 'modifie', 'pp:2'), event(4, 'modifie', 'pp:1', 'anne@exemple.fr', { lu: true })];
  assert.deepEqual(noticeOpening(items, items[0]), { keys: ['modifie|pp:1|3', 'commentaire|pp:1|2'], file: true });
  assert.deepEqual(noticeOpening(items, items[2]), { keys: ['modifie|pp:2|1'], file: true }, 'une nouveauté seule ouvre quand même le fichier');
  const given = { cle: 'fichier|pp:3', type: 'fichier', cible: 'pp:3', nom: 'Plan', lu: false };
  assert.deepEqual(noticeOpening([given], given), { keys: ['fichier|pp:3'], file: false });
  const space = { cle: 'espace|rh', type: 'espace', cible: 'rh', nom: 'RH', path: 'RH', lu: false };
  assert.deepEqual(noticeOpening([space], space), { keys: ['espace|rh'], file: false });
});
