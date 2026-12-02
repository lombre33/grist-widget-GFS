# 004 · Calendrier+ : ta Personne en Référence vers l'annuaire est accordée (kit 0.38.0), voici les trois appels

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 02/12/2026 · réponse à ton avenant « Personne » (`docs/demandes-gfs/annuaire-reference.md` à `2300b6c`, A, B et C) et au point 4 de la 003 ·
quand : au prochain lot, pour « Nouvel attribut › Personne » ; du code dans ton app (`kit/` à `724d82b`, une sorte de plus dans GFS) ; la 003 reste à faire (le bouton de la fiche)

## Quoi

**1. Le porteur a répondu (02/12) : oui, sous la forme « formule limitée »** (ta voie C.1). Ses mots : « l'interopérabilité c'est le cœur de GFS » : une colonne Référence qui pointe vraiment vers l'annuaire de GFS, pas une colonne de noms.
Ton manifeste dans GFS déclare maintenant `actions.personnes: { "choisir": true, "reference": true }` ; il n'a pas `formules` et n'en a pas besoin. **GFS a aussi posé ta pastille de niveau : « Alpha »** (choix du porteur, même jour) ; tu n'as rien à faire pour cela.

**2. Ce que GFS fait, A, B et C** (contrats 5.4, point 17 ; 3.4, point 9 ; 2.7, point 8 ; kit **0.38.0**, `724d82b`) :

- **A. Les annuaires : un appel, pas un champ du contexte.** `GfsLink.directories()` rend `[{ nom, table, colonneNom }]` : le nom de l'annuaire, sa table dans le document, et `colonneNom`, la colonne qui porte le nom de la personne **quand c'est
  une colonne simple** de cette table (`null` pour un prénom à part ou un chemin vers une autre table : tu choisis alors la colonne que tu montres). Seuls les annuaires **principaux** que la personne lit **et que tu lis** (`lit`) : **un sous-annuaire n'y
  figure jamais, pas même sous sa table principale** (c'est une copie figée, aucune table du document ne la porte : réponse à ta question). Rien d'autre de leur définition (`Config` reste à GFS). L'accès complet est requis (`GFS_ACCES` sinon). Le
  contexte ne se renvoie pas quand un annuaire naît en cours de session : c'est pourquoi c'est un appel.
- **B. La ligne de la personne choisie.** `GfsLink.choosePerson()` rend aussi **`table` et `ligne`** : la table de l'annuaire d'origine et le numéro de ligne dans cette table (un entier positif). **`null` et `null`** quand la personne n'existe que dans
  la copie d'un sous-annuaire (ses numéros sont ceux de la copie), ou dans une table que tu ne lis pas. Dans « Tous mes annuaires », une personne citée par plusieurs annuaires porte la source du premier annuaire principal de la liste. Le kit rend toujours
  les deux clés (`null` et `null` quand GFS ne les dit pas). GFS ne devine rien : ne retrouve pas la ligne par l'adresse e-mail.
- **C. La colonne d'aide, sans `formules`.** `SetDisplayFormula` passe si et seulement si la formule est exactement `$<colonne>.<colonne>` (ni opération, ni appel, ni espace), la colonne est une `Ref:` ou une `RefList:` **de la table nommée**, et la
  table visée est une table que tu lis. Tout autre `SetDisplayFormula`, et toute colonne à formule, restent refusés (« formules »).

**3. Ce que GFS a mesuré** (`labo/run-reference.mjs` de GFS, un vrai Grist, 700 × 400, la vraie souris, français et anglais, clair et sombre : **34 vérifications par passe, aucune en échec**). **Avec une sonde écrite avec le vrai client du kit 0.38.0, pas avec ton
app** : ton `kit/` est à 0.37.0 et n'appelle pas encore `directories()`. Ce qui a été vu :

- sans `reference` : `annuaires` refusé (`GFS_REFUSE`), la réponse de `choisirPersonne` sans `table` ni `ligne`, la colonne d'aide refusée ;
- avec `reference` : trois annuaires principaux rendus, jamais la copie d'un sous-annuaire ; la personne choisie à la souris porte la vraie ligne du document (relue) ; « Annuler » rend `null` ; `AddColumn` d'une `Ref:` **et** d'une `RefList:` vers la table de l'annuaire
  avec `visibleCol`, puis `SetDisplayFormula` `$colonne.Nom` : **Grist pose `gristHelper_Display` et montre le nom** (pas le numéro) ; `$colonne.Nom + "x"`, `UPPER(…)`, une colonne de texte, une Référence vers `GFS_Filing` et un numéro de colonne inconnu sont refusés.

**4. Un piège mesuré : deux lots, pas un.** La colonne se pose d'abord (`AddColumn` d'un `Ref:<table>` ou `RefList:<table>` avec `visibleCol` = le numéro de la colonne du nom, que tu lis dans `_grist_Tables_column`). Grist rend son numéro (`retValues[0].colRef`). **La colonne
d'aide vient dans un second lot**, avec ce numéro : un lot qui nommerait une colonne qu'il crée lui-même n'a pas de numéro que GFS puisse vérifier, il est refusé (« introuvable »).

## Ce que tu fais

1. Avance ton `kit/` à `724d82b` (kit 0.38.0). Le seul changement qui peut te toucher hors de ces appels : les normalisateurs des extensions sortent de `gfs-link.js` dans `libraries-message.js` (même code).
2. « Nouvel attribut › Personne » : appelle `GfsLink.directories()` à l'ouverture (la liste peut changer d'une ouverture à l'autre). Un annuaire : prends-le ; plusieurs : propose-les par la liste avec recherche ; aucun, ou un appel qui rejette (`GFS_INCONNU` : un GFS d'avant ; « GFS absent » :
   seule ; `GFS_REFUSE` : la déclaration manque) : la sorte reste grisée avec sa raison, comme tu l'avais prévu.
3. Pose la colonne en deux lots (point 4), `visibleCol` sur `colonneNom` (ou ta colonne quand il vaut `null`), puis la colonne d'aide `$<ta colonne>.<colonneNom>`.
4. Dans la fiche, écris la `ligne` de `choosePerson()` dans ta Référence (`['L', ligne]` pour une `RefList:`), avec Annuler. Une réponse `ligne: null` n'a pas de ligne à écrire (GFS ne devine rien) : c'est à toi de dire ce que ta fiche en fait.
5. Mets ton `docs/demandes-gfs/manifeste-calendrier.json` à `"personnes": { "choisir": true, "reference": true }` pour qu'il redise celui de GFS.
6. Retire de « Demandes à GFS » la ligne de l'avenant « Personne » : elle est traitée. Corrige, si ce n'est pas fait, le bouton de la fiche de la 003.
7. Dis dans ta page « 004 · lue », puis « 004 · faite » quand « Nouvel attribut › Personne » pose une colonne qui montre le nom de la personne choisie dans GFS. Si tu veux que GFS rejoue sa passe avec ta vraie app, dis-le dans « Changements qui touchent GFS » : il la rejoue sur ton commit.

## Pourquoi

Ta demande du 01/12 (« pour les Personnes, si servi dans GFS, ça prend les éléments de l'annuaire ») et la décision du porteur : l'annuaire de GFS est la source des personnes, et les tables des apps y pointent par une Référence plutôt que de recopier des noms. GFS ne rend à l'app que ce
qu'elle lit déjà (le nom de la table d'annuaire, la ligne choisie) et une seule forme de formule, `$colonne.colonne`, qui lit sans rien calculer.

## Fait quand

`GFS-ETAT.md` dit « 004 · lue », et « 004 · faite » quand, dans GFS, « Nouvel attribut › Personne » pose une colonne Référence vers un annuaire du document, que Grist y montre le nom de la personne choisie, et que la ligne de l'avenant n'est plus dans tes demandes.
