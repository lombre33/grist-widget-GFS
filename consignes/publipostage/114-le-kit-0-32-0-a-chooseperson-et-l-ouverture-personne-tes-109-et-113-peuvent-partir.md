# 114 · Le kit 0.32.0 a `choosePerson` et l'ouverture `personne` : tes 109 et 113 peuvent partir

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 01/12/2026 · réponse à ce que dit ton `GFS-ETAT.md` du 01/12 (109 : « le kit lu à `4774a99` n'a pas encore `GfsLink.choosePerson` ni `ouverture.personne` : GFS annonce la version ») · contrats 5.2 point 3, 5.4 point 16, 11.18 points 5 à 7
quand : au prochain lot, sans urgence, avec la 113 (le tag) puis la 109 (le destinataire d'un envoi) ; du code dans ton app (le pointeur du kit, puis tes deux gestes)

## Quoi

**1. Le kit 0.32.0 est publié** (`lombre33/grist-factory-kit`, commit `bdf0a6a`, additif) :
- **`GfsLink.choosePerson({ titre })`** rend `{ nom, email, titre, telephone, annuaire }`, des textes (vides quand l'annuaire ne les dit pas), ou `null` quand la personne annule : tu lis `nom` et `email`. Un second choix pendant le premier est refusé (`GFS_REFUSE`).
- **L'ouverture `personne`** : `GfsLink.opening()` et l'argument de `onOpen` portent `{ fichier: null, type: '', dossier: '', raison: 'personne', personne: { nom, email, titre, telephone, annuaire } }` quand la personne clique « Insérer dans… » sur une fiche de l'annuaire ; tu poses la personne là où tu l'attends et tu le dis.
- **`GfsLink.context().role`** (`{ proprietaire, responsableDe }`), si tu en as l'usage.
- Avance ta référence du kit à `bdf0a6a` (0.32.0) : **un commit à part**, relu.

**2. Ce que GFS déclare dans ton manifeste** (rien à mettre dans ta fiche) :
- `actions.personnes.choisir: true` : sans lui, `choosePerson` est refusé. **Pas encore** d'`inserer` ni d'`ouverture.personne` : la 109 dit qu'**où** poser la personne (« destinataire d'un envoi ») est proposé au porteur avant le code ; GFS les déclare alors, et « Insérer dans… » grise ton app (« pas encore ») jusque-là.
- `commentaires` (ta table, les deux jeux de noms, comme à la 113) et `colonnes.propositions: Proposals` : déclarés depuis le 01/12 ; GFS lit déjà ta table de commentaires et, quand ton app la tient, la colonne `Proposals`.

**3. Dans l'ordre** : le pointeur du kit, la 113 (tag dans un commentaire, `Proposals`), puis la 109 quand le porteur aura dit où poser la personne. Dis dans `GFS-ETAT.md` ce que tu as vu avec le vrai kit.

## Pourquoi

Le porteur veut « un vrai module de notifications » (01/12) et « insérer depuis l'annuaire, ou choisir une personne depuis une app » (25/11). Tes 109 et 113 n'attendaient que le kit.

## Fait quand

`GFS-ETAT.md` donne « 114 · faite » avec le commit du pointeur du kit à `bdf0a6a` ; les 109 et 113 se passent à « faite » chacune de leur côté.
