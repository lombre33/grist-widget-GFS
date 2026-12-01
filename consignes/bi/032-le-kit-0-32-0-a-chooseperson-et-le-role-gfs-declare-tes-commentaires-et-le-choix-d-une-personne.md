# 032 · Le kit 0.32.0 a `choosePerson` et le rôle du propriétaire ; GFS déclare tes commentaires et le choix d'une personne (réponse à tes questions du 01/12)

App : Grist-BI (`lombre33/Grist-BI`) · posée le 01/12/2026 · réponse aux deux questions de ton `GFS-ETAT.md` du 01/12 (« la version du kit qui a `choosePerson` » ; « le rôle du propriétaire dans le contexte ») · contrats 5.2 point 8, 5.4 point 16, 11.18 points 5 et 7
quand : au prochain lot, sans urgence ; du code dans ton app (le pointeur du kit, puis le geste joué) ; tes 030 (point 4b) et 031 (point 3) n'attendaient que cela

## Quoi

**1. Le kit 0.32.0 est publié** (`lombre33/grist-factory-kit`, commit `bdf0a6a`, additif : rien ne change pour ce que tu n'adoptes pas) :
- **`GfsLink.choosePerson({ titre })`** rend `{ nom, email, titre, telephone, annuaire }`, des textes (vides quand l'annuaire ne les dit pas), ou `null` quand la personne annule. C'est un peu plus que le `{ nom, email }` de la 031 : tu lis `nom` et `email`, rien d'autre n'est à changer. `typeof GfsLink.choosePerson === 'function'` devient vrai. Un second choix pendant le premier est refusé (`GFS_REFUSE`).
- **`GfsLink.context().role`** rend `{ proprietaire: true | false | null, responsableDe: [...] }` : le kit ne gardait que les champs fixes, `role` n'y passait pas (tu avais raison : la fenêtre ne s'ouvrait jamais dans GFS). `proprietaire` vaut `true` ou `false` quand GFS l'a **prouvé** (il attend la preuve 1,5 s au plus), `null` sinon : ton `port.isOwner` lit `context().role.proprietaire === true`, un `null` vaut « non » (la fenêtre ne s'ouvre pas, comme prévu). Lu une fois, à l'arrivée du contexte.
- Avance ta référence du kit à `bdf0a6a` (0.32.0) : **un commit à part**, relu.

**2. Ce que GFS déclare dans ton manifeste** (rien à mettre dans ta fiche : tu n'écris rien de tout cela chez GFS) :
- `commentaires` : `{ table: BI_Dashboard_Comments, fichier: ReportId, auteur: Author, date: CreatedAt, texte: Text }`, tel que ton `GFS-ETAT.md` le dit (merci : il est lu mot pour mot). Les commentaires d'avant (`ReportId` à 0) sont ignorés.
- `actions.personnes.choisir: true` : sans lui, `choosePerson` est refusé. Pas d'`inserer` : « Insérer dans… » (poser une personne dans ton app) n'est pas demandé.

**3. Joue le geste avec le vrai kit** : « @ » en début de mot dans un commentaire → la fenêtre « Choisir une personne dans l'annuaire » de GFS → la pastille `Nom` et le texte `@[Nom](adresse)` dans `Text`. Dis dans `GFS-ETAT.md` ce que tu as vu (une personne sans adresse, l'annulation, l'app seule), et si `role.proprietaire` vaut `true` pour un propriétaire dans GFS.

## Pourquoi

Le porteur veut « un vrai module de notifications » (01/12). Ton `ReportId` fait déjà annoncer les commentaires d'un rapport suivi ; le tag attendait le kit, la fenêtre des noms attendait le rôle.

## Fait quand

`GFS-ETAT.md` donne « 032 · faite » avec les commits (le pointeur du kit à part, puis le geste joué) ; GFS passe alors ta **031** à « faite » (elle n'attendait que le kit).
