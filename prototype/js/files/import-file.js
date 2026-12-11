// « Importer » du menu « Nouveau » (contrats 2.7, point 4, et 5.4, point 1) : un fichier d'un autre logiciel (un classeur Excel, un Markdown, un PowerPoint)
// que la personne choisit dans le sélecteur de GFS et que l'app lit pour en faire un modèle vierge. Du code sans effet de bord, sauf le sélecteur.

// Les formats qu'une app reçoit (`actions.importer` du manifeste), chacun avec le type de fichier qu'il crée : [{ item, type }]. Un format dont le type n'est
// pas déclaré est écarté.
export function importFormats(manifest) {
  const types = new Map();
  for (const spec of manifest.fichiers || []) for (const type of spec.types || []) types.set(type.valeur, type);
  const declared = (manifest.actions && manifest.actions.importer) || [];
  return declared.filter(item => types.has(item.type)).map(item => ({ item, type: types.get(item.type) }));
}

// Le fichier choisi porte-t-il l'une des extensions du format ? Le sélecteur les propose, mais la personne peut choisir « Tous les fichiers ».
export const acceptsFile = (name, extensions) => extensions.some(extension => String(name).toLowerCase().endsWith(extension.toLowerCase()));

// L'ouverture qu'on passe à l'app (contrats 5.2, point 3) : « Nouveau » d'un type, avec le fichier à lire. `valeur` dit lequel des formats de l'app, `fichier`
// est l'objet `File` du navigateur (le sous-cadre le lit comme n'importe quel fichier choisi ; GFS ne le lit pas).
export const importOpening = (entry, file, folder) => ({ fichier: null, type: entry.type, dossier: folder, raison: 'importer',
  importation: { valeur: entry.valeur, fichier: file } });

// L'article « Word » de « Importer » qui reçoit un PDF converti (« Ouvrir comme document », demande du porteur du 11/12) : celui d'une app prête s'il y en a
// un, sinon le premier (grisé, avec sa raison), sinon null (aucune app ne déclare la valeur `word`). `entries` : la liste de `importTypes`
// (js/broker/entries.js).
export function wordEntryOf(entries) {
  const words = entries.filter(entry => entry.valeur === 'word' && !entry.action && !entry.kind);
  return words.find(entry => !entry.greyed) || words[0] || null;
}

// Le genre d'ouverture, tel que `ouverture` du manifeste le range : ouvrir un fichier précis, en créer un vierge (« Nouveau »), en créer un d'après un fichier
// (« Importer »), en créer un d'après un modèle de départ de l'app (« Depuis un modèle », contrats 5.4, point 13) ou lire un fichier que GFS garde
// (js/broker/reading.js), recevoir une personne de l'annuaire (« Insérer dans… », contrats 5.4, point 16) ou une salle et un créneau (« Réserver », contrats
// 5.4, point 22).
export function openingKind(opening) {
  if (opening.lecture) return 'lire';
  if (opening.importation) return 'importer';
  if (opening.modele) return 'modele';
  if (opening.personne) return 'personne';
  if (opening.reservation) return 'reservation';
  return opening.fichier ? 'fichier' : 'nouveau';
}

// L'ouverture d'un modèle de départ (contrats 5.2, point 3, et 5.4, point 13) : « Nouveau » d'un type, avec l'identifiant du modèle du catalogue de l'app.
export const templateOpening = (entry, folder) => ({ fichier: null, type: entry.type, dossier: folder, raison: 'modele', modele: { id: entry.id } });

// La personne que l'annuaire pose dans une app (contrats 5.2, point 3, et 5.4, point 16) : `{ nom, email, titre, telephone, annuaire }`, des textes.
// L'ouverture n'a ni fichier ni type ni dossier.
export const personOpening = person => ({ fichier: null, type: null, dossier: '', raison: 'personne',
  personne: { nom: String(person.nom ?? ''), email: String(person.email ?? ''),
  titre: String(person.titre ?? ''), telephone: String(person.telephone ?? ''), annuaire: String(person.annuaire ?? '') } });

// La salle et le créneau que « Réserver » pose dans une app (contrats 5.2, point 3, et 5.4, point 22) : `{ lieu: { nom, table, ligne }, debut, fin }`, `debut`
// et `fin` en secondes UTC (comme les cellules Date et heure de Grist). L'ouverture n'a ni fichier ni type ni dossier.
export const reservationOpening = ({ lieu, debut, fin }) => ({ fichier: null, type: null, dossier: '', raison: 'reservation',
  reservation: { lieu: { nom: String(lieu.nom ?? ''), table: lieu.table ? String(lieu.table) : null, ligne: Number.isInteger(lieu.ligne) ? lieu.ligne : null },
    debut, fin } });

// L'app sait-elle ce genre d'ouverture (contrats 2.2, `ouverture`) ? Sans la déclaration, GFS ouvre l'app sur son modèle habituel et le dit ; `manifest` peut
// être null (une app absente ou invalide).
export const acceptsOpening = (manifest, kind) => Boolean(manifest && manifest.ouverture && manifest.ouverture[kind] === true);

// L'ouverture que GFS passe à l'app qu'il rouvre lui-même (la personne change la table de travail : le cadre est refait, contrats 4.5, point 3 et 5.2, point
// 3). Une app qui déclare `ouverture.rechargement` sait quel document elle avait à l'écran, GFS non : elle reçoit la raison `rechargement`, sans fichier, et
// rouvre ce document. Les autres reçoivent ce que GFS avait gardé, comme avant.
export const reopeningFor = (opening, manifest) => (acceptsOpening(manifest, 'rechargement') ?
  { fichier: null, type: null, dossier: '', raison: 'rechargement' } : opening);

// L'ouverture porte-t-elle un fichier du navigateur (`importation`, `lecture`), une personne de l'annuaire (`personne`) ou une réservation (`reservation`) ?
// Cela part une seule fois, avec l'ouverture ou avec l'appel `ouvrir` : une réouverture de l'app ne le reprend pas.
export const carriesFile = opening => Boolean(opening && (opening.importation || opening.lecture || opening.personne || opening.reservation));

// Le sélecteur de fichier de GFS : un champ « file » caché, cliqué ici même, donc DANS le geste de la personne (le navigateur refuse sinon). `choose` rend la
// liste des fichiers choisis (vide si la personne annule : un navigateur qui ne dit pas l'annulation laisse la promesse en suspens, sans rien casser) ;
// `multiple` en permet plusieurs.
function choose(doc, accept, multiple) {
  return new Promise(resolve => {
    const input = doc.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.hidden = true;
    const finish = files => { input.remove(); resolve(files); };
    input.addEventListener('change', () => finish([...(input.files || [])]), { once: true });
    input.addEventListener('cancel', () => finish([]), { once: true });
    doc.body.append(input);
    input.click();
  });
}

// Le fichier choisi, ou `null` si la personne annule.
export const pickFile = (doc, accept) => choose(doc, accept, false).then(files => files[0] || null);

// Les fichiers choisis (une liste vide si la personne annule).
export const pickFiles = (doc, accept) => choose(doc, accept, true);
