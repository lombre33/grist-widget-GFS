# 031 · Chaque commentaire dit son rapport, et se tague (le choix du porteur du 01/12)

App : Grist-BI (`lombre33/Grist-BI`) · posée le 01/12/2026 · demande du porteur du 01/12 (« un vrai module de notifications » : suivre un fichier pour ses commentaires, être prévenu quand on est tagué) · contrats 11.18, points 5 et 7, et 5.4, point 16
quand : au prochain lot, sans urgence ; du code dans ton app ; le tag (point 3) attend que le kit expose `GfsLink.choosePerson` (GFS annonce la version), la colonne du point 2 n'attend rien

## Quoi

**1. Ce que GFS fait.** Sa cloche annonce les commentaires d'un fichier que la personne **suit** et les commentaires qui la **taguent**. Un rapport de ton app est un fichier de l'explorateur (une ligne de `BI_Dashboard_Config`). GFS lit pour cela ta table `BI_Dashboard_Comments` avec les droits de la personne ; il ne reçoit rien de toi et n'écrit jamais ta table.

**2. Dire de quel rapport est un commentaire.** Aujourd'hui un commentaire n'a que `TableId` et `TileId` : GFS ne peut pas en tirer le rapport sans lire le contenu des rapports, qu'il ne lit jamais. Ajoute à `BI_Dashboard_Comments` une colonne entière **`ReportId`** (créée par ton app comme tes autres colonnes, jamais écrite avant d'exister) et écris-y, à chaque nouveau commentaire, **le numéro de ligne du rapport** dans `BI_Dashboard_Config` (celui que ton app garde déjà comme `currentReportId`). Les commentaires déjà écrits restent sans rapport : GFS les ignore, tu n'y touches pas. Un rapport pas encore enregistré (pas de ligne) : demande l'enregistrement avant, ou n'écris pas `ReportId`, et dis-le à la personne.

**3. Taguer dans un commentaire** (après `GfsLink.choosePerson`) :
- **a.** Dans la zone d'un commentaire, taper « @ » **en début de mot** appelle `GfsLink.choosePerson({ titre })` (« Taguer une personne » / « Tag a person ») ; la réponse est la personne ou `null` (tu ne changes rien, le « @ » reste du texte).
- **b.** Tu écris dans le **texte** `@[Nom](adresse)` : `Nom` (la réponse `nom`, 80 signes au plus, sans `]` ni retour à la ligne ; l'adresse à défaut), `adresse` (la réponse `email`, sans espace ni parenthèse). Sans adresse, pas de tag : tu le dis, tu n'écris rien. Tu le montres en pastille avec `Nom` ; la valeur stockée reste ce texte, que tu échappes comme tout texte de commentaire.
- **c.** Hors de GFS, « @ » reste du texte. Tu ne lis jamais l'annuaire et tu n'en gardes aucune liste (5.4, point 16).

**4. `GFS-ETAT.md`**, « Changements qui touchent GFS » : la colonne `ReportId`, le format du tag et les commits. GFS déclare alors ta table de commentaires dans ton manifeste (`commentaires` : `{ table, fichier: ReportId, auteur: Author, date: CreatedAt, texte: Text }`) ; **tant que tu ne l'as pas dit, rien ne change pour toi.**

**5. Tes essais** : un commentaire qui écrit `ReportId` ; un tag annulé ; un nom avec `]` ; l'app seule, sans GFS.

## Pourquoi

Le porteur veut « un vrai module de notifications ». Un commentaire de BI est à ton app ; sans le rapport auquel il appartient, GFS ne peut pas dire « Anne a commenté le rapport X ».

## Fait quand

`GFS-ETAT.md` donne « 031 · faite » avec les commits ; un nouveau commentaire porte le `ReportId` de son rapport, et un tag s'écrit `@[Nom](adresse)` et se montre en pastille.
