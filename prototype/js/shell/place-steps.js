// Les flèches « précédent / suivant » (demande du porteur, 04/12 ; contrats 5.2, point 7 et 6.4, point 19) : deux boutons à icône seule, dans la barre
// au-dessus d'une app (js/shell/dock.js) et dans l'explorateur (à gauche du fil d'Ariane, js/explorer/explorer-view.js), sur un seul historique
// (js/broker/place-moves.js). Un clic ramène à l'endroit d'avant ou d'après ; un clic droit sur l'une ou l'autre montre la liste des endroits (20 au plus, le
// plus récent en haut, celui où la personne est marqué), et un clic sur une ligne y va. Grisées quand il n'y a rien avant ou après, jamais masquées : un clic
// le dit. Le menu du navigateur ne change pas : GFS n'ajoute aucune entrée à l'historique du navigateur (mesuré le 04/12 : elles ne se retirent pas et
// rendraient « Retour » de Grist plus long à atteindre).

import { openMenu } from '../ui/menu.js';
import { folderLabel } from '../sharing/spaces-filing.js';
import { pathParts } from '../explorer/explorer-model.js';

// Un endroit des pièces jointes de Grist : « Pièces jointes de Grist » ou son dossier « Table/Colonne » (le nom du dernier étage, le chemin entier en
// infobulle).
function pjLook(record, t) {
  const names = String(record.path || '').split('/').filter(Boolean);
  if (!names.length) return { label: t('pj.view'), icon: 'paperclip', hint: '' };
  return { label: names[names.length - 1], icon: 'folder', hint: '', title: [t('pj.view'), ...names].join(' › ') };
}

// Le nom, l'icône et l'indice d'un endroit : le fichier tel que la liste le montre aujourd'hui (renommé, déplacé), sinon tel qu'on l'a noté.
// opts : { t, files (les fichiers vivants), appName(id) }
export function placeLook(record, { t, files, appName }) {
  if (record.lieu === 'fichier') {
    const file = files.find(item => item.key === record.key);
    return { label: (file && file.name) || record.name || t('ex.untitled'), icon: (file && file.icon) || 'doc',
      hint: appName((file && file.app) || record.app) };
  }
  const views = { recent: ['ex.recent', 'clock'], fav: ['ex.fav', 'pin'], shared: ['rx.view', 'users'], trash: ['trash.view', 'trash'] };
  if (views[record.view]) return { label: t(views[record.view][0]), icon: views[record.view][1], hint: '' };
  if (record.view === 'pj') return pjLook(record, t);
  const parts = pathParts(record.path);
  if (!parts.length) return { label: t('ex.me'), icon: 'user', hint: '' };
  const last = parts[parts.length - 1];
  return { label: folderLabel(t, last.path, last.name), icon: 'folder', hint: '', title: parts.map(part => folderLabel(t, part.path, part.name)).join(' › ') };
}

// Les articles du menu : un titre, puis un article par endroit (du plus récent au plus ancien) ; celui où la personne est porte le mot « ici » et ne fait rien.
// opts : { t, list (PlaceMoves.list()), files, appName, onGo(index) }
export function placeItems({ t, list, files, appName, onGo }) {
  const rows = list.map(({ index, record, current }) => {
    const look = placeLook(record, { t, files, appName });
    return { label: look.label, icon: look.icon, hint: look.hint || undefined, title: look.title || `${look.label}${look.hint ? ` · ${look.hint}` : ''}`,
      current: current ? t('pl.here') : null, run: () => { if (!current) onGo(index); } };
  });
  return [{ heading: t('pl.list') }, ...rows];
}

// Le dessin d'une flèche : grisée (`data-empty`, `aria-disabled`) quand il n'y a rien dans ce sens ; le bouton garde sa place.
export function paintStep(button, enabled) {
  button.dataset.empty = String(!enabled);
  button.setAttribute('aria-disabled', String(!enabled));
}

// Où le menu s'ouvre : sous le pointeur (le clic droit, ou le bas du bouton au clavier) ; pour la barre posée sur un bord (`side` : 'right', 'left', 'below',
// 'above'), à côté du bouton, jamais dessus (comme le menu des fichiers ouverts).
export function menuPoint(event, rect, side) {
  if (side) return { x: side === 'right' ? rect.right : rect.left, y: side === 'below' ? rect.bottom : rect.top };
  return event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: rect.left, y: rect.bottom };
}

// Les deux boutons d'une barre : le clic, le clic droit (la liste). opts : { back, forward (les boutons), moves (PlaceMoves), t(), files(), appName(id),
// notice(texte), host (où se pose le menu), side() (le côté où la barre ouvre ses menus : seulement pour la barre de l'app) }.
export function bindSteps({ back, forward, moves, t, files, appName, notice, host, side = null }) {
  const show = event => {
    event.preventDefault();
    const list = moves.list();
    if (!list.length) { notice(t('pl.noBack')); return; }
    const where = side ? side() : null;
    openMenu(event.currentTarget, placeItems({ t, list, files: files(), appName, onGo: index => void moves.goTo(index) }),
      { host, side: where || 'below', point: menuPoint(event, event.currentTarget.getBoundingClientRect(), where), label: t('pl.list'),
        className: 'menu-opened',
        start: list.findIndex(item => item.current) });
  };
  const press = (can, why, go) => () => { if (can()) void go(); else notice(t(why)); };
  back.addEventListener('click', press(() => moves.canBack, 'pl.noBack', () => moves.back()));
  forward.addEventListener('click', press(() => moves.canForward, 'pl.noForward', () => moves.forward()));
  back.addEventListener('contextmenu', show);
  forward.addEventListener('contextmenu', show);
}

// Les flèches suivent l'historique : à chaque changement, leur état se redessine (`paint(canBack, canForward)` pour chaque barre).
export function followSteps(moves, paints) {
  const paint = () => { for (const each of paints) each(moves.canBack, moves.canForward); };
  paint();
  return moves.onChange(paint);
}
