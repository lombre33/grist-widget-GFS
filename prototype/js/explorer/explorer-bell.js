// Le menu de la cloche de l'explorateur (js/explorer/explorer.js) : les arrivées qui attendent une réponse et ce qu'on a donné à la personne dans le document
// (js/sharing/notifications.js, js/sharing/notice-store.js). Sorti de l'explorateur pour qu'il reste sous les 600 lignes de code de l'outil d'audit. Rien ne
// s'y
// garde : l'explorateur donne, à chaque ouverture, ce qu'il montre.
//
// x : { opts (i18n, notice, notices, now, locale, onOpen), choice (un mode choix est ouvert), arrivals, shared (js/sharing/received-control.js), notices
//   (l'état :
//   { items, unread }), files (les fichiers vivants), anchor (la cloche), host, goView(vue), goFolder(chemin) }

import { notificationItems, noticeOpening } from '../sharing/notifications.js';
import { pendingOf } from '../sharing/received-files.js';
import { formatDate } from './explorer-model.js';
import { openMenu } from '../ui/menu.js';

// Un clic sur ce qui est donné : il se marque lu et s'ouvre (l'espace, ou « Partagés avec moi » pour un fichier ou un dossier donnés). Une nouveauté d'un
// fichier (sa ligne mère se déplie, js/sharing/notifications.js) ouvre le fichier et marque lues toutes celles de ce fichier.
function openNotice(x, item) {
  const opening = noticeOpening(x.notices.items, item);
  void x.opts.notices.markRead(opening.keys);
  const file = opening.file ? x.files.find(each => each.key === item.cible) : null;
  if (file) x.opts.onOpen(file); else if (item.path) x.goFolder(item.path); else x.goView('shared');
}

// La cloche : les arrivées qui attendent une réponse ; pendant un choix, elle est grisée et le clic le dit.
export function openBellMenu(x) {
  const { opts } = x;
  const { t } = opts.i18n;
  if (x.choice) { opts.notice(t('ex.choose.newOff')); return; }
  const marks = opts.notices;
  const items = { t, pending: pendingOf(x.arrivals), notice: opts.notice, ask: file => x.shared.activate(file), askFolder: folder => x.shared.askFolder(folder),
    openShared: () => x.goView('shared'), when: item => (item.quand ? formatDate(item.quand, opts.now(), opts.locale, t) : ''),
    ...(marks ? { notices: x.notices, openNotice: item => openNotice(x, item), markAll: () => void marks.markRead() } : {}) };
  openMenu(x.anchor, notificationItems(items), { host: x.host, align: 'right', label: t('nt.menu') });
}
