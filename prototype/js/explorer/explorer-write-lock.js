// Ce qui grise les articles du menu « Nouveau » que GFS écrit lui-même (« Nouveau dossier ») ou qui ne mènent à rien sans le niveau d'accès (« Depuis un
// modèle… », « Importer ») quand rien ne peut s'enregistrer (contrôleur, `writeBlock` : lecture seule, accès incomplet, tables aux anciens noms, document
// préparé par une version plus récente ; contrats 3.1 point 4 : grisé, jamais masqué, la raison dite au clic). Pur : ce que le contrôleur sait est donné, rien
// n'est lu ici.
//
// Rend `null` quand tout s'écrit, sinon { text (la raison en entier, dite au clic et en infobulle), hint (la mention courte, sous le nom), access (vrai quand
// c'est le niveau d'accès qui manque : les types de fichier, « Depuis un modèle… » et « Importer » sont alors grisés comme lui, avec les mêmes mots que ces
// types, js/broker/entries.js `lockOf`) }. Dans les trois autres cas les types ne sont pas grisés (l'app que l'on ouvre sait elle-même qu'elle est en lecture
// seule) : seul le geste que GFS écrit l'est, avec la mention « Lecture seule » (`files.readonlyHint`) et la phrase de `writeBlock` pour raison.
export function writeLockOf({ t, fullAccess, blocked }) {
  if (!blocked) return null;
  if (!fullAccess) return { text: t('gfs.needsFullAccess'), hint: t('gfs.needsFullAccessHint'), access: true };
  return { text: blocked, hint: t('files.readonlyHint'), access: false };
}
