// Les lignes de la fenêtre « Adresses à autoriser » (réglages ; demande du porteur du 23/12 : « inclus-tu dans le kit les url à whitelist ? api grist, les
// instances connues… » ; choix : « liste + fenêtre ») : la liste unique du kit (kit/js/adresses.js), plus ce qui dépend de l'installation et que le kit ne peut
// pas savoir : le site qui sert GFS et ses apps (la page elle-même : les apps en ligne sont à la racine de la même origine, contrats 1.3), et le serveur Grist
// du document (l'adresse du jeton de la session). Aucun DOM, aucun texte
// ici : le contrôleur donne les adresses, la fenêtre écrit les phrases d'après l'`id` de chaque ligne.

import { Adresses } from '../../kit/js/adresses.js';

// Le nom d'hôte d'une adresse (`https://exemple.fr:8443/chemin` -> `exemple.fr`), ou null quand ce n'en est pas une.
export function hostOf(address) {
  try {
    const url = new URL(String(address));
    return /^https?:$/.test(url.protocol) && url.hostname ? url.hostname.toLowerCase() : null;
  } catch { return null; }
}

// Les lignes, en deux blocs : `must` (à autoriser) et `optional` (seulement pour la fonction qu'elles servent). Une ligne : { id, hosts, need, apps, own }.
// `own` : propre à cette installation (lue à l'exécution). Une adresse n'est jamais écrite deux fois : le site de GFS et le serveur Grist du document passent
// en `must` et sont retirés des lignes du kit qui les nomment (le serveur d'une Suite numérique quitte donc « Seulement si vous en avez l'usage » : il y est
// nécessaire), la ligne du kit qui n'a plus d'hôte disparaît. Sauf quand le serveur Grist est déjà une ligne `requis` du kit (Grist public : son script et son
// API) : cette ligne le dit mieux, aucune ligne propre n'est ajoutée.
export function addressRows({ origin, gristBase } = {}) {
  const site = hostOf(origin);
  const grist = hostOf(gristBase);
  const required = new Set(Adresses.liste.filter(line => line.besoin === 'requis').flatMap(line => line.hotes));
  const own = [];
  if (site) own.push({ id: 'site', hosts: [site], need: 'requis', apps: ['gfs'], own: true });
  if (grist && grist !== site && !required.has(grist)) own.push({ id: 'grist-serveur', hosts: [grist], need: 'requis', apps: ['gfs'], own: true });
  const taken = new Set(own.flatMap(row => row.hosts));
  const kit = Adresses.liste
    .map(line => ({ id: line.id, hosts: line.hotes.filter(host => !taken.has(host)), need: line.besoin, apps: [...line.pour], own: false }))
    .filter(row => row.hosts.length);
  return { must: [...own, ...kit.filter(row => row.need === 'requis')], optional: kit.filter(row => row.need === 'option') };
}

// Les hôtes de la liste, sans doublon, dans l'ordre de la fenêtre.
export const allHosts = ({ must, optional }) => [...new Set([...must, ...optional].flatMap(row => row.hosts))];

// Le texte à donner au service informatique, dans la langue de `t` : un titre, puis une ligne par adresse (« hôte : à quoi elle sert »), le bloc à autoriser
// avant le bloc facultatif.
export function addressesText(rows, t) {
  const line = row => row.hosts.map(host => `- ${host}`).join('\n') + `\n  ${t(`addr.what.${row.id}`)}`;
  const block = (title, list) => (list.length ? [title, ...list.map(line)].join('\n') : '');
  return [t('addr.text.title'), block(t('addr.sec.must'), rows.must), block(t('addr.sec.optional'), rows.optional)].filter(Boolean).join('\n\n') + '\n';
}
