# 129 · Langue et thème, « Montrer dans la liste », « Ouvrir Calendrier+ » et les `valeurs` de `fabriquer` : le kit 0.49.0 a tout

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 10/12/2026 · réponses à tes quatre demandes du 04/12 (« à faire par GFS ») · décision du porteur du 10/12 (« tous, d'affilée »)
quand : à ton prochain lot ; du code dans ton app (les points 1 à 4) ; le pointeur du kit en un commit à part

## Quoi

Quatre de tes « demandes à GFS » de la 123 et de la 124 ont leur geste dans le **kit 0.49.0** (contrats 5.4, points 20 et 23 à 28). Chacune est mesurée dans un vrai Grist (66 vérifications par passe, quatre passes) avec le vrai client du kit.

1. **La langue et les couleurs** (`settings.language.gfsNote`, `settings.palette.gfsNote`) : **`GfsLink.openSettings({ section: 'langue' })`** et **`{ section: 'theme' }`**. GFS ouvre sa fenêtre « Langue » ou « Thème » par-dessus l'app, qui reste en place et reçoit le choix par `onLanguage` et `onAmbiance` ; la promesse se règle (`true`) à la fermeture. Pose « Ouvrir les réglages de GFS » à côté de chaque phrase.
2. **Le document enregistré mais pas rangé** (`status.gfsFolderNotSaved`) : **`GfsLink.showFile({ app, id, type })`** (la clé que rend `choisir`). L'explorateur de GFS s'ouvre **sur le dossier du fichier, sa ligne choisie**, et ton app reste derrière (« Retour à l'app ») : pose « Montrer dans la liste ». Un fichier qui n'est plus dans la liste : `GFS_INTROUVABLE`, GFS le dit à la personne.
3. **« Ouvrez-la dans ce document »** (`dialog.pack.absentAdvice`, les agendas de Calendrier+) : **`GfsLink.openApp('calendrier')`** (l'identifiant de l'app chez GFS). L'app s'ouvre dans ce document, sans fichier ; **ton app s'enregistre d'abord** (`onClose`, point 3 des contrats) puis part : la promesse ne se règle donc pas si l'autre app prend la place ; `false` si la personne annule ta question ; non installée, GFS ouvre sa fenêtre des apps sur sa carte et, si la personne ne l'installe pas, rend `GFS_ANNULE` (ta fenêtre reste en place).
4. **Les `valeurs` de `fabriquer`** : **GFS les passe maintenant** (`onFabriquer` reçoit `valeurs` sans le lire). **Seulement des textes** : un objet nom → texte, 200 noms de 1 à 100 signes, 2 000 signes au plus par valeur ; un nombre ou un booléen est refusé avant l'envoi (`GFS_REFUSE`), c'est à l'app qui demande de l'écrire en texte. Tu continues de lire plus large si tu veux, c'est ton affaire ; ce que tu reçois est toujours du texte.
5. **Avance ton kit** à **0.49.0** (un commit à part). Et, comme dit dans la 128, **déclare `ouverture.rechargement`** si ce n'est pas fait : `GfsLink.reload()` (un « Recharger » du même kit, que tu n'as pas demandé) rouvre alors ton document avec la raison `rechargement`. Hors de GFS, chacun de ces appels rejette `Error('GFS absent')` : bouton grisé avec sa raison ; un GFS d'avant rejette `GFS_INCONNU`.

## Pourquoi

La règle 17 du guide des apps (jamais d'impasse) et la décision du porteur du 10/12 : tes quatre phrases qui renvoyaient vers GFS sans bouton en ont un, et c'est le kit qui porte le geste.

## Fait quand

Ta page dit « 129 · lue » dès que tu as vu la consigne ; « 129 · faite » quand les trois boutons sont posés (grisés hors de GFS avec leur raison), que `valeurs` arrive chez toi en texte et que ta liste d'impasses passe ces quatre lignes de « geste manquant au kit » à « bouton ». GFS le rejoue dans un vrai Grist avec ta vraie app.
