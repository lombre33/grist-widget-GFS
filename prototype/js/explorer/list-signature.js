// L'empreinte de ce qu'une lecture des fichiers a rendu (js/explorer/files-reading.js) : deux lectures qui donnent la même empreinte donnent la même liste, et
// la relecture automatique (js/explorer/live-list.js) ne redessine alors rien. Elle ne porte que ce que la liste montre ou en déduit : les noms, les dossiers
// (et ceux qui sont en favori), les espaces, les dates, le poids, l'apparence des dossiers, les arrivées d'un autre document, les apps illisibles et les
// commentaires
// que les apps déclarent (un commentaire de plus se dit à la cloche, js/sharing/watch-model.js).
// `typeInfo` et `search` se déduisent du reste (le manifeste, le nom), `pieces` aussi (le poids les compte).
import { commentsSignature } from '../sharing/comments-reader.js';

const SKIPPED = new Set(['typeInfo', 'search', 'pieces']);
const drop = (key, value) => (SKIPPED.has(key) ? undefined : value);

export function listSignature({ files, trash, folders, pinned, received, spaces, notices, problems, shortcutFiles, looks, comments }) {
  const places = spaces ? [spaces.spaces, spaces.links, [...spaces.placed]] : null;
  const told = notices ? [notices.shares, notices.data] : null; // les partages lisibles et les notifications : ce que la cloche annonce
  return JSON.stringify([files, trash, folders, pinned, received, places, told, problems, shortcutFiles || [], looks ? [...looks] : [],
    commentsSignature(comments)], drop);
}
