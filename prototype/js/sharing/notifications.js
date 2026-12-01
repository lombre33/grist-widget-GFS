// La cloche Notifications (maquette du 09/11, à droite de l'en-tête de l'explorateur) : ce qu'il y a à dire à la personne. Deux sortes de choses : les fichiers
// reçus d'un autre document Grist, qui attendent sa réponse (js/sharing/received-files.js : la cloche les lit dans la liste déjà chargée), et ce qu'on lui a
// donné dans ce document (un fichier, un dossier, un espace : js/sharing/notice-model.js, ses lignes dans la table `GFS_Notifications`, choix du porteur du
// 25/11). La cloche n'écrit rien elle-même : « lu » passe par js/sharing/notice-store.js, et la table ne naît qu'avec le partage, avec l'accord du
// propriétaire.
import { person } from '../explorer/explorer-model.js';
import { receivedFolders } from './received-folders.js';
import { isEvent } from './watch-model.js';

export const SHOWN = 6; // les arrivées nommées dans le menu ; les autres se trouvent dans « Partagés avec moi »

// Une chose donnée à la personne, en une phrase : « Camille vous a donné « Contrat.pdf » », ou sans le nom de qui l'a donnée quand GFS ne le sait pas.
export function givenLabel(t, item) {
  const by = item.par ? person(item.par).name : '';
  const name = item.nom || t('ex.untitled');
  if (isEvent(item.type)) return t(variant('nt.ev', item.type, by), { name, by });
  return t(`nt.given.${item.type}${by ? 'By' : ''}`, { name, by });
}

// Le texte d'une clé « avec » ou « sans » le nom de la personne (`...No`) ; une proposition n'a jamais d'auteur à nommer.
const variant = (base, type, by) => `${base}.${type}${by || type === 'proposition' ? '' : 'No'}`;

// L'icône d'une nouveauté : un crayon pour ce qui change, une bulle pour ce qui se dit, deux personnes pour ce qui est donné.
const iconOf = type => ({ modifie: 'edit', proposition: 'edit', commentaire: 'chat', mention: 'chat' }[type] || 'users');

// Les nouveautés d'un même fichier (ce qui lui arrive et le fait qu'on l'ait donné) se rangent sous une seule ligne mère : « 3 modifications sur « Contrat » »,
// dépliée en un détail en retrait (demande du porteur, 01/12). Une seule nouveauté reste une ligne simple.
const inGroup = item => item.cible && (item.type === 'fichier' || isEvent(item.type));

// Ce qu'un clic sur une nouveauté fait : les notifications qui se marquent lues (`keys`) et si le fichier s'ouvre (`file`). Une nouveauté d'un fichier, ou
// l'une de celles qu'une ligne mère range, marque lues toutes celles du fichier et ouvre le fichier ; une chose donnée seule garde son geste d'avant (l'espace,
// ou « Partagés avec moi »).
export function noticeOpening(items, item) {
  const same = items.filter(each => !each.lu && inGroup(each) && each.cible === item.cible);
  const group = inGroup(item) && (isEvent(item.type) || same.length > 1);
  return { keys: group ? [...new Set([item.cle, ...same.map(each => each.cle)])] : [item.cle], file: group };
}

// Une nouveauté dans le détail d'une ligne mère : « Camille a modifié » et l'heure, un clic ouvre le fichier.
function childOf(x, item) {
  const by = item.par ? person(item.par).name : '';
  const key = item.type === 'fichier' ? `nt.child.fichier${by ? '' : 'No'}` : variant('nt.child', item.type, by);
  return { label: x.t(key, { by }), icon: iconOf(item.type), hint: x.when ? x.when(item) : '', run: () => x.openNotice(item) };
}

// La ligne mère d'un fichier : son nombre de nouveautés, dites par type quand elles sont toutes du même (« 3 commentaires »), sinon « 4 nouveautés ».
function groupLine(x, items) {
  const { t } = x;
  const types = new Set(items.map(item => item.type));
  const name = items[0].nom || t('ex.untitled');
  const kind = types.size === 1 && isEvent([...types][0]) ? [...types][0] : 'mixed';
  return { label: t(`nt.group.${kind}`, { n: items.length, name }), icon: types.size === 1 ? iconOf([...types][0]) : 'bell', title: t('nt.group.tip'),
    fold: items.map(item => childOf(x, item)) };
}

// Ce que la cloche range : les fichiers d'un dossier reçu (une ligne), les autres arrivées, ce qu'on donne (une ligne, ou une ligne mère par fichier quand il a
// plusieurs nouveautés), dans l'ordre où la liste les rend (les plus récentes d'abord).
function entriesOf(pending, given) {
  const { folders, loose } = receivedFolders(pending);
  const entries = [...folders.map(folder => ({ folder })), ...loose.map(file => ({ file }))];
  const groups = new Map();
  for (const item of given) {
    if (!inGroup(item)) { entries.push({ item }); continue; }
    if (!groups.has(item.cible)) { const group = { items: [] }; groups.set(item.cible, group); entries.push(group); }
    groups.get(item.cible).items.push(item);
  }
  return entries.map(entry => (entry.items && entry.items.length === 1 ? { item: entry.items[0] } : entry));
}

// Les articles du menu de la cloche. x : { t, pending (les arrivées à accepter), notices? ({ items, unread } : ce qui est donné, js/sharing/notice-store.js),
// notice(texte), ask(arrivée) (la question « Accepter … ? »), askFolder(dossier) (celle d'un dossier reçu), openNotice?(item) (ouvre ce qui est donné et le
// marque lu), markAll?() (tout marquer comme lu), when?(item) (l'heure d'une nouveauté, pour le détail), openShared() (la vue « Partagés avec moi ») }. Sans
// notification, la ligne reste, grisée : son clic dit ce qui s'annonce ici (charte : grisé, jamais masqué).
export function notificationItems(x) {
  const { t, pending } = x;
  const given = ((x.notices && x.notices.items) || []).filter(item => !item.lu);
  const entries = entriesOf(pending, given);
  const lines = entries.slice(0, SHOWN).map(({ folder, file, item, items }) => {
    if (items) return groupLine(x, items);
    if (item) return { label: givenLabel(t, item), icon: iconOf(item.type), run: () => x.openNotice(item) };
    const by = person((folder || file).by).name;
    if (folder) return { label: t(by ? 'nt.folder' : 'nt.folderUnknown', { name: folder.name, by, n: folder.pending }), icon: 'users',
      run: () => x.askFolder(folder) };
    const name = file.name || t('ex.untitled');
    return { label: by ? t('nt.arrival', { name, by }) : t('nt.arrivalUnknown', { name }), icon: 'users', run: () => x.ask(file) };
  });
  const more = entries.length - lines.length;
  const markAll = given.length ? { label: t('nt.markAll'), icon: 'check', run: () => x.markAll() }
    : { label: t('nt.markAll'), icon: 'check', greyed: true, run: () => x.notice(t('nt.markAllWhy')) };
  return [...(lines.length ? lines : [{ label: t('nt.none'), icon: 'info', greyed: true, run: () => x.notice(t('nt.noneWhy')) }]), '-',
    ...(x.markAll ? [markAll] : []),
    { label: more > 0 ? t('nt.openMore', { n: more }) : t('nt.open'), icon: 'open', run: () => x.openShared() }];
}
