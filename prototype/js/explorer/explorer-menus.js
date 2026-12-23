// Les articles du menu d'une ligne de l'explorateur (js/explorer/explorer.js, « Plus d'actions » ou clic droit) : ceux d'un dossier, d'un fichier, d'un fichier
// à la corbeille et d'une arrivée de « Partagés avec moi » ; et ceux du menu « Nouveau » (`newItems`). Sortis de l'explorateur pour qu'il reste sous les 600
// lignes de code de l'outil d'audit. Rien ne s'y garde : l'explorateur donne, à chaque ouverture, ce qu'il montre (`x`) et ses gestes (`x.act`), et reçoit
// des articles (des objets simples, dessinés par js/ui/menu.js).
//
// x : { t, opts (filing, sharing, notice, appName), view ('folder', 'recent', 'trash', 'shared', 'opened'…), choice (un mode choix est ouvert), rows, shown
//   (les fichiers de la vue), kept, bin, copying, shared, openAs(file),
//       act: { activate(key), deleteFolder(key), restore(key), purge(key), trashKey(key), duplicate(file), dropOpened(key) },
//   newTab? (js/explorer/explorer-newtab.js : available, why(key), open(key)) }

import { rowKey, pinPathOf } from './explorer-model.js';
import { offerOpen } from './explorer-offer.js';
import { SPACES_ROOT } from '../sharing/spaces-filing.js';
import { lostSentence } from './explorer-lost.js';
import { pjItems } from './explorer-pj-menus.js';
import { documentItem } from './explorer-document.js';

const item = (label, glyph, run, hint) => ({ label, icon: glyph, run, hint });

// « Plus » : ce qui sert moins souvent, sous une ligne au bout des gestes courants (23/12, changement 8 de l'audit de l'interface ; contrats 6.4 point 58). Une
// ou deux lignes ne se rangent pas : elles restent dans le menu.
export const underMore = (t, items) => (items.length > 2 ? [{ label: t('ex.menuMore'), icon: 'more', submenu: items }] : items);

// Ce que « Nouveau » range sous une ligne : les types dont l'app ou l'extension est à installer (« Autres types », qui dit combien), et les modules de GFS
// qu'on crée une fois (annuaire, guide, répertoire). Un type remonte dans la liste dès que son app est installée. Un seul article ne se range pas.
const ONCE = new Set(['annuaire', 'guide', 'repertoire']);
const grouped = (entries, line, toItem) => (entries.length > 1 ? [{ ...line, submenu: entries.map(toItem) }] : entries.map(toItem));

// Le menu « Nouveau » (le bouton de la barre, le clic droit dans le vide de la liste) : « Nouveau dossier » d'abord, puis un article par type de fichier prêt à
// créer, « Autres types », « Annuaire, guide, répertoire », « Depuis un modèle… » (la galerie des modèles de départ de toutes les apps : contrats 5.4, point
// 13 ; toujours là, ses apps sans modèle y sont grisées) et « Importer » (un sous-menu : un article par format qu'une app reçoit d'un autre logiciel, contrats
// 2.7, point 4). Quand rien ne peut s'enregistrer (`opts.writeLock()`, js/explorer/explorer-write-lock.js) : « Nouveau dossier » est grisé avec la mention et
// la raison du contrôleur, et, quand c'est l'accès complet qui manque, « Depuis un modèle… » et « Importer » le sont aussi (comme les types) ; le clic dit la
// raison, rien ne démarre.
// x : { t, opts (newTypes(), importTypes(), onNew(entrée), onImport(entrée), onTemplates(), notice(texte), writeLock()), newFolder() }
export function newItems(x) {
  const { t, opts } = x;
  const lock = opts.writeLock ? opts.writeLock() : null;
  const grey = (on, run) => (on ? { greyed: true, hint: lock.hint, title: lock.text, run: () => opts.notice(lock.text) } : { run });
  const article = (entry, run) => ({ label: entry.label, icon: entry.icon, family: entry.family, greyed: entry.greyed, hint: entry.hint, run });
  const create = entry => article(entry, () => opts.onNew(entry));
  const types = opts.newTypes();
  const once = types.filter(entry => ONCE.has(entry.kind));
  const toInstall = types.filter(entry => entry.greyed && entry.focus);
  // Prêt à créer (ou grisé pour une raison qui ne s'installe pas) : le rappel d'un module de GFS (« Script Python ») passe dans l'infobulle, le menu reste
  // étroit.
  const ready = types.filter(entry => !once.includes(entry) && !toInstall.includes(entry))
    .map(entry => (entry.kind && !entry.greyed ? { ...create(entry), hint: '', title: entry.hint } : create(entry)));
  const others = grouped(toInstall, { label: t('ex.otherTypes'), icon: 'modules', hint: t('ex.otherTypes.hint', { n: toInstall.length }) },
    entry => ({ ...create(entry), hint: entry.needs || entry.hint, title: entry.reason }));
  const items = [{ label: t('ex.newFolder'), icon: 'folder-plus', ...grey(lock, x.newFolder) }];
  if (ready.length || others.length) items.push('-', ...ready, ...others);
  // Un format grisé garde sa mention courte, coupée si le panneau est étroit : l'infobulle dit la raison en entier (le clic aussi).
  // Les formats prêts d'abord, ceux dont l'app manque ensuite, sous un trait : Board+ en déclare douze à elle seule.
  const formats = opts.importTypes().map(entry => ({ ...article(entry, () => opts.onImport(entry)), title: entry.greyed ? entry.reason : null }));
  const [open, missing] = [formats.filter(entry => !entry.greyed), formats.filter(entry => entry.greyed)];
  const imports = [...open, ...(open.length && missing.length ? ['-'] : []), ...missing];
  const noAccess = lock && lock.access;
  const shut = noAccess ? { greyed: true, hint: lock.hint } : {};
  if (once.length) items.push('-', ...grouped(once, { label: t('ex.once'), icon: 'annuaire', ...shut }, create));
  items.push('-', { label: t('ex.templates'), icon: 'template', ...grey(noAccess, () => opts.onTemplates()) });
  if (imports.length) items.push({ label: t('ex.import'), icon: 'import', submenu: imports, ...shut });
  return items;
}

// « Ouvrir dans un nouvel onglet du navigateur » (js/explorer/explorer-newtab.js ; le clic molette le fait aussi) : le premier article de « Plus » ; grisé
// quand la ligne ne s'ouvre pas ainsi, le clic dit pourquoi. Rien (liste vide) sans l'ouverture (les essais de l'explorateur seul).
function newTabItem(x, key) {
  const { t, opts, newTab } = x;
  if (!newTab || !newTab.available) return [];
  const why = newTab.why(key);
  return [{ label: t('otab.menu'), icon: 'tab-open', hint: t('key.ctrlEnter'), greyed: why !== null, run: () => (why ? opts.notice(why) : newTab.open(key)) }];
}

// Les articles de la ligne `key` (« dir:<chemin> » pour un dossier), ou `null` quand le fichier n'est plus dans la vue.
export function rowItems(x, key) {
  const { t, opts, choice, act } = x;
  if (x.view === 'pj') return pjItems(x, key);
  if (key.startsWith('grp:')) return groupItems(x, key);
  if (key.startsWith('lost:')) return lostItems(x, key);
  if (key.startsWith('dir:')) {
    const path = key.slice(4);
    const { filing } = opts;
    const link = opts.links ? opts.links.linkAt(path) : null;
    if (link) return linkFolderItems(x, key, link);
    return [item(t('ex.open'), 'open', () => act.activate(key), t('key.enter')), ...downloadFolderItem(x, path), shareFolderItem(x, path),
      pinFolderItem(x, key),
      item(t('ex.rename'), 'edit', () => void filing.renameFolder(path), 'F2'),
      item(t('ex.move'), 'move', () => void filing.moveFolder(path), choice ? undefined : 'Ctrl+X, V'),
      ...underMore(t, [...newTabItem(x, key), ...lookItem(x, path), ...linkFolderItem(x, path)]), '-', deleteFolderItem(x, key)];
  }
  const file = x.shown.find(entry => entry.key === key);
  if (!file) return null;
  if (file.shortcut) return shortcutItems(x, file);
  return ({ trash: () => trashItems(x, file), shared: () => sharedItems(x, file) })[x.view]?.() || fileItems(x, file);
}

// « Télécharger (ZIP) » (js/explorer/download-control.js) : le dossier et ses sous-dossiers dans un ZIP ; grisé pendant un choix, pendant un autre
// téléchargement et quand aucun de ses fichiers ne peut entrer, le clic dit pourquoi. Rien (liste vide) sans le contrôle (les essais de l'explorateur seul).
function downloadFolderItem(x, path) {
  return x.opts.downloads ? [x.opts.downloads.folderItem(path, x.choice)] : [];
}

// « Apparence… » (js/explorer/look-gestures.js) : sous « Plus », sur un dossier de « Moi » ; grisé pendant un choix et pour un dossier d'un espace,
// le clic dit pourquoi. Rien (liste vide) sans les gestes (les essais de l'explorateur seul).
function lookItem(x, path) {
  const { t, opts } = x;
  if (!opts.lookGestures) return [];
  const why = x.choice ? t('ex.choose.newOff') : opts.lookGestures.whyNot(path);
  return [{ label: t('lk.menu'), icon: 'droplet', greyed: why !== null, run: () => (why ? opts.notice(why) : void opts.lookGestures.change(path)) }];
}

// « Créer un raccourci… » (js/explorer/shortcut-gestures.js) : sur tout fichier, dans toutes les vues ; grisé pendant un choix, pour un raccourci et pour une
// arrivée d'un autre document pas encore acceptée, le clic dit pourquoi. Rien (liste vide) sans le contrôle des raccourcis (les essais de l'explorateur seul).
function shortcutCreateItem(x, file) {
  const { t, opts } = x;
  if (!opts.shortcuts) return [];
  const why = x.choice ? t('ex.choose.newOff') : opts.shortcuts.whyNot(file);
  return [{ label: t('sc.menu'), icon: 'shortcut', greyed: why !== null, run: () => (why ? opts.notice(why) : void opts.shortcuts.create(file)) }];
}

// « Suivre » / « Ne plus suivre » (js/explorer/watch-gestures.js) : sur tout fichier, dans toutes les vues ; grisé pendant un choix, pour un raccourci, une
// arrivée d'un autre document, un document qui ne s'écrit pas et quand les notifications du document n'existent pas encore : le clic dit pourquoi. Rien (liste
// vide) sans le contrôle du suivi (les essais de l'explorateur seul).
function watchItem(x, file) {
  const { t, opts } = x;
  if (!opts.watching) return [];
  const why = x.choice ? t('ex.choose.newOff') : opts.watching.whyNot(file);
  return [{ label: file.watched ? t('wa.menuOff') : t('wa.menu'), icon: 'watch', greyed: why !== null,
    run: () => (why ? opts.notice(why) : void opts.watching.toggle(file)) }];
}

// Le menu d'un raccourci : l'ouvrir (c'est la cible qui s'ouvre), aller au fichier d'origine, le renommer, le déplacer, le retirer. Renommer et retirer ne
// touchent que le raccourci, jamais le fichier visé ; déplacer le range dans un autre dossier de « Moi ».
function shortcutItems(x, file) {
  const { t, opts, choice, act } = x;
  const missing = file.shortcut.state === 'missing';
  const why = choice ? t('ex.choose.newOff') : null;
  const gesture = (label, glyph, run, hint) => ({ label, icon: glyph, hint, greyed: why !== null, run: () => (why ? opts.notice(why) : void run()) });
  const open = x.openAs(file);
  return [{ ...item(open.label, open.icon, () => act.activate(file.key), t('key.enter')), greyed: open.greyed },
    { label: t('sc.origin'), icon: 'move', greyed: missing, run: () => (missing ? opts.notice(t('sc.missing')) : act.showOrigin(file)) },
    gesture(t('ex.rename'), 'edit', () => opts.shortcuts.rename(file), 'F2'),
    gesture(t('ex.move'), 'move', () => opts.filing.moveFile(file), choice ? undefined : 'Ctrl+X, V'), ...newTabItem(x, file.key), '-',
    gesture(t('sc.remove'), 'trash', () => opts.shortcuts.remove(file), t('key.delete'))];
}

// Le menu d'un dossier reçu d'un autre document (« Partagés avec moi », clé « grp:<id> ») : l'ouvrir, le mettre en favori, et répondre pour tous ses fichiers à
// accepter. Il n'est pas à la personne : ni renommer, ni déplacer, ni supprimer.
function groupItems(x, key) {
  const { t } = x;
  const row = x.rows.find(entry => rowKey(entry) === key);
  if (!row) return null;
  return [item(t('ex.open'), 'open', () => x.act.activate(key), t('key.enter')),
    item(row.pinned ? t('ex.unpin') : t('ex.pin'), 'pin', () => void x.opts.filing.togglePinFolder(pinPathOf(row))),
    ...(row.pending ? [item(t('rx.folder.answer'), 'check', () => void x.shared.askFolder(row))] : [])];
}

// « Épingler en favori » d'un dossier de « Moi », d'un espace ou d'un de ses dossiers (ou « Retirer des favoris », quand il l'est) : juste après « Ouvrir le
// dossier », comme dans le menu d'un fichier. « Espaces » seul ne s'épingle pas : l'article reste grisé et le clic dit pourquoi.
function pinFolderItem(x, key) {
  const { t, opts } = x;
  const path = key.slice(4);
  if (path === SPACES_ROOT) return { label: t('ex.pin'), icon: 'pin', greyed: true, run: () => opts.notice(t('ex.favRoot')) };
  const row = x.rows.find(entry => entry.kind === 'folder' && `dir:${entry.path}` === key);
  return item(row && row.pinned ? t('ex.unpin') : t('ex.pin'), 'pin', () => void opts.filing.togglePinFolder(path));
}

// Le menu de l'épingle grisée d'un espace qu'on ne lit plus (clé « lost:<chemin> », js/explorer/explorer-lost.js) : « Retirer des favoris » seul agit ; les
// autres articles restent là, grisés, et le clic redit pourquoi.
function lostItems(x, key) {
  const { t, opts } = x;
  const row = x.rows.find(entry => rowKey(entry) === key);
  if (!row) return null;
  const grey = (label, glyph) => ({ label, icon: glyph, greyed: true, run: () => opts.notice(lostSentence(t, row)) });
  return [grey(t('ex.open'), 'open'), grey(t('share.menu'), 'user'), item(t('ex.unpin'), 'pin', () => void opts.filing.togglePinFolder(pinPathOf(row))),
    grey(t('ex.rename'), 'edit')];
}

// « Partager… » d'un dossier ou d'un espace (js/sharing/share-control.js) : les dossiers et les espaces se partagent (la ligne d'un espace ouvre le partage de
// l'espace, demande du 25/11) ; les autres, l'article reste grisé et le clic dit pourquoi.
function shareFolderItem(x, path) {
  const { t, opts } = x;
  const { sharing } = opts;
  const whyNot = sharing && (sharing.whyNotShareFolder || sharing.whyNotFolder);
  const fileOf = sharing && (sharing.shareFolderFile || sharing.folderFile);
  const why = x.choice ? t('ex.choose.newOff') : (whyNot ? whyNot.call(sharing, path) : t('share.unsupported'));
  return { label: t('share.menu'), icon: 'user', greyed: why !== null, run: () => (why ? opts.notice(why) : void sharing.open(fileOf.call(sharing, path))) };
}

// Le lien porte la clé du dossier : pour un dossier de « Moi », le numéro de sa ligne d'état (le lien suit le dossier quand on le renomme), que GFS écrit au
// besoin.
async function linkFolder(sharing, links, path) {
  const folder = sharing.folderFile(path);
  const target = sharing.keyOf ? await sharing.keyOf(folder) : folder.key;
  return links.open({ target, name: folder.name, kind: 'folder', mine: folder.mine === true, path: folder.path });
}

// « Lier dans un espace… » d'un dossier (js/sharing/link-control.js) : un dossier d'espace ou de « Moi » se montre dans un autre espace ; les autres, l'article
// reste grisé et le clic dit pourquoi. Rien (liste vide) sans le contrôle des liens (les essais de l'explorateur seul).
function linkFolderItem(x, path) {
  const { t, opts } = x;
  const { links, sharing } = opts;
  if (!links) return [];
  const other = x.choice ? t('ex.choose.newOff') : (sharing && sharing.whyNotFolder ? sharing.whyNotFolder(path) : t('share.unsupported'));
  const why = other || links.whyNot(); // ce que dit le contrôle des liens se propose avec son bouton au clic (`links.open`)
  return [{ label: t('slink.menu'), icon: 'link', greyed: why !== null,
    run: () => { if (other) opts.notice(other); else void linkFolder(sharing, links, path); } }];
}

// Le menu du dossier d'un lien (un autre espace y montre ses fichiers) : l'ouvrir, ou retirer le lien. Le reste est grisé : le nom, la place et le partage se
// règlent dans l'espace d'origine ; le clic dit pourquoi.
function linkFolderItems(x, key, link) {
  const { t, opts, choice, act } = x;
  const fixed = (label, glyph) => ({ label, icon: glyph, greyed: true, run: () => opts.notice(t('slink.fixed')) });
  const why = choice ? t('ex.choose.newOff') : null;
  return [item(t('ex.open'), 'open', () => act.activate(key), t('key.enter')),
    { label: t('share.menu'), icon: 'user', greyed: true, run: () => opts.notice(t('share.folder.link')) }, fixed(t('ex.rename'), 'edit'),
    fixed(t('ex.move'), 'move'), ...newTabItem(x, key), '-',
    { label: t('slink.remove'), icon: 'trash', greyed: why !== null, run: () => (why ? opts.notice(why) : void opts.links.remove(link)) }];
}

// L'article « Supprimer le dossier » : grisé tant qu'un fichier est dans le dossier (ou un de ses sous-dossiers) et pendant un choix ; le clic dit pourquoi.
function deleteFolderItem(x, key) {
  const { t } = x;
  const row = x.rows.find(entry => entry.kind === 'folder' && `dir:${entry.path}` === key);
  const why = x.choice ? t('ex.choose.newOff') : (row && row.count > 0 ? t('ex.folderNotEmpty') : null);
  return { label: t('ex.deleteFolder'), icon: 'trash', hint: t('key.delete'), greyed: why !== null,
    run: () => (why ? x.opts.notice(why) : void x.act.deleteFolder(key)) };
}

function trashItems(x, file) {
  const { t, act } = x;
  return [{ label: t('trash.restore'), icon: 'restore', hint: t('key.enter'), run: () => void act.restore(file.key) }, '-',
    { label: t('trash.purge'), icon: 'trash', hint: t('key.delete'), run: () => void act.purge(file.key) }];
}

// Le menu d'une ligne de « Partagés avec moi » : répondre à une arrivée en attente ; lire ou télécharger une arrivée acceptée (comme un PDF que GFS garde).
function sharedItems(x, file) {
  if (file.direct) return fileItems(x, file);
  const open = x.openAs(file);
  return x.shared.menu(file) || [{ label: open.label, icon: open.icon, hint: x.t('key.enter'), greyed: open.greyed, run: () => x.act.activate(file.key) },
    ...x.kept.extras(file), ...atelierItem(x, file), ...underMore(x.t, [...documentKept(x, file), ...shortcutCreateItem(x, file)])];
}

// Pourquoi un geste (la corbeille ou la copie) est grisé pour ce fichier : { text, offer } (la phrase, et vrai quand elle renvoie à l'app : le clic propose
// alors « Ouvrir le fichier », js/explorer/explorer-offer.js), ou null. Pendant un choix ; pour un fichier qu'aucun gardien ne connaît (`unknown`) ; quand
// l'app doit être ouverte et ne l'est pas (`openText` : sa phrase ; un document en lecture grise aussi le geste, mais ouvrir l'app n'y changerait rien).
function whyGreyed(x, file, gesture, unknown, openText) {
  if (x.choice) return { text: x.t('ex.choose.newOff'), offer: false };
  if (!gesture.handles(file)) return { text: unknown, offer: true };
  const wait = typeof gesture.appLockOf === 'function' ? gesture.appLockOf(file) : null;
  return wait ? { text: wait.text, offer: wait.text === openText } : null;
}

// « Lier dans un espace… » d'un fichier : grisé pour ce qui ne se partage pas (même raison que « Partager… »), sans partage activé et sans espace.
function linkFileItem(x, file, whyShare) {
  const { t, opts } = x;
  const why = whyShare || opts.links.whyNot();
  // Ce que dit le contrôle des liens (le partage pas activé, aucun espace) se propose avec son bouton au clic (js/sharing/link-control.js, `open`) ; le reste
  // se dit.
  return { label: t('slink.menu'), icon: 'link', greyed: why !== null, run: () => (whyShare ? opts.notice(whyShare) :
    void opts.links.open({ target: file.key, name: file.name, kind: 'file' })) };
}

// « Télécharger » d'un document d'app (js/explorer/download-control.js, `fileItem` ; décidé le 11/12 : un fichier = un fichier) : le document sort seul dans le
// format que son app fabrique, sans ZIP, grisé avec sa raison quand son app ne sait pas l'exporter. Le PDF que GFS garde a déjà le sien (`kept.extras`).
function downloadFileItem(x, file) {
  return x.opts.downloads && !x.kept.has(file) ? [x.opts.downloads.fileItem(file, x.choice)] : [];
}

// « Atelier PDF » (js/atelier/) : sur un PDF que GFS garde, juste après ses gestes d'ouverture ; pas pendant un choix, ni sans la porte de l'atelier (les
// essais de l'explorateur seul).
function atelierItem(x, file) {
  const { t, opts } = x;
  if (!opts.onAtelier || x.choice || !x.kept.has(file)) return [];
  return [{ label: t('at.menu'), icon: 'atelier', run: () => opts.onAtelier(file) }];
}

// « Ouvrir comme document » : sur un PDF que GFS garde, juste après « Atelier PDF » (le même fichier, le même PDF).
const documentKept = (x, file) => (x.kept.has(file) ? documentItem(x, file) : []);

function fileItems(x, file) {
  const { t, opts, choice, act } = x;
  const { filing, sharing } = opts;
  const grey = (label, glyph, notice, offer = false) => ({ label, icon: glyph, greyed: true,
    run: () => (offer ? offerOpen(opts, file, notice) : opts.notice(notice)) });
  const app = opts.appName(file.app);
  const appOnly = t('ex.notice.appOnly', { app });
  const open = choice ? { label: t('ex.choose.pick'), icon: 'open', greyed: false } : x.openAs(file);
  const extras = x.kept.has(file) && !choice ? x.kept.extras(file) : [];
  // Mettre à la corbeille et dupliquer : grisés pendant un choix, pour un fichier qu'aucun gardien ne connaît, et pour un fichier que seule l'app ouverte sait
  // fermer ou copier (contrats 2.4 `appel`) ; le clic dit pourquoi. Le presse-papiers (Ctrl+C puis Ctrl+V, Ctrl+X puis Ctrl+V) et Ctrl+D ne sont pas offerts
  // pendant un choix.
  const whyRemove = whyGreyed(x, file, x.bin, t('trash.appOnly', { app }), t('trash.openApp', { app }));
  const remove = whyRemove ? grey(t('trash.move'), 'trash', whyRemove.text, whyRemove.offer) :
    item(t('trash.move'), 'trash', () => void act.trashKey(file.key), t('key.delete'));
  const whyDuplicate = whyGreyed(x, file, x.copying, appOnly, t('copy.openApp', { app }));
  const duplicate = whyDuplicate ? grey(t('ex.duplicate'), 'copy', whyDuplicate.text, whyDuplicate.offer) :
    item(t('ex.duplicate'), 'copy', () => void act.duplicate(file), 'Ctrl+D');
  // « Partager… » (js/sharing/share-control.js) : grisé pendant un choix et pour un fichier qui ne se partage pas encore, le clic dit pourquoi.
  const whyShare = choice ? t('ex.choose.newOff') : (sharing ? sharing.whyNot(file) : t('share.unsupported'));
  const share = whyShare ? grey(t('share.menu'), 'user', whyShare) : item(t('share.menu'), 'user', () => void sharing.open(file));
  // Dans « Ouverts » : sortir le fichier de la liste, sans le fermer ni le toucher.
  const drop = x.view === 'opened' ? [item(t('ex.openedDrop'), 'x', () => void act.dropOpened(file.key))] : [];
  const linkTo = opts.links ? [linkFileItem(x, file, whyShare)] : [];
  return [{ ...item(open.label, open.icon, () => act.activate(file.key), t('key.enter')), greyed: open.greyed }, ...drop, ...extras,
    ...downloadFileItem(x, file), ...atelierItem(x, file), share,
    item(file.pinned ? t('ex.unpin') : t('ex.pin'), 'pin', () => void filing.togglePin(file)),
    item(t('ex.rename'), 'edit', () => void filing.rename(file), 'F2'),
    item(t('ex.move'), 'move', () => void filing.moveFile(file), choice ? undefined : 'Ctrl+X, V'),
    ...underMore(t, [...newTabItem(x, file.key), duplicate, ...shortcutCreateItem(x, file), ...linkTo, ...watchItem(x, file), ...documentKept(x, file)]),
    '-', remove];
}
