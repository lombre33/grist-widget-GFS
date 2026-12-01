# 113 · Taguer une personne dans un commentaire, et compter les propositions de modification (le choix du porteur du 01/12)

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 01/12/2026 · demande du porteur du 01/12 (« un vrai module de notifications » : être prévenu quand on est tagué, et suivre un fichier pour ses commentaires et ses propositions de modification) · contrats 11.18, points 5 à 7, et 5.4, point 16
quand : au prochain lot, sans urgence, après la 112 ; du code dans ton app ; le tag attend, comme la 109, que le kit expose `GfsLink.choosePerson` (GFS annonce la version) ; le compteur (point 3) n'attend rien

## Quoi

**1. Ce que GFS fait.** GFS annonce dans sa cloche : une modification d'un fichier suivi, un commentaire sur un fichier suivi, une proposition de modification de plus, et le fait d'être **tagué** dans un commentaire. Il **lit** pour cela ta table de commentaires (`ModeleId` → `TemplateId`, `Auteur` → `Author`, `Texte` → `Text`, `CreeLe` → `CreatedAt` : il lit les deux noms) avec les droits de la personne, et la colonne de compteur du point 3. Il ne reçoit rien de toi et n'écrit jamais ta table.

**2. Taguer dans un commentaire** (après la 112 et `GfsLink.choosePerson`) :
- **a.** Dans la zone d'un commentaire, taper « @ » **en début de mot** appelle `GfsLink.choosePerson({ titre })` (`titre` : « Taguer une personne » / « Tag a person ») ; la réponse est la personne ou `null` (tu ne changes rien, le « @ » tapé reste du texte).
- **b.** Tu écris dans le **texte** du commentaire `@[Nom](adresse)` : `Nom` (la réponse `nom`, 80 signes au plus, sans `]` ni retour à la ligne ; l'adresse e-mail à défaut) et `adresse` (la réponse `email`, sans espace ni parenthèse). Une réponse sans adresse n'est pas taguée : tu le dis à la personne, tu n'écris rien. **Tu le montres en pastille avec `Nom`** ; la valeur stockée reste ce texte (GFS le lit tel quel, sans le rendre).
- **c.** Hors de GFS (l'app seule), « @ » reste du texte et rien n'est grisé. Tu ne lis jamais l'annuaire et tu n'en gardes aucune liste (5.4, point 16).
- **d.** Un commentaire modifié ou supprimé retire ses tags avec lui : GFS lit l'état de la table, jamais un historique.

**3. Compter les propositions de modification.** Dans ta table des modèles (`Publipostage_Modeles` ; `Publipostage_Templates` si elle est déjà renommée), **une colonne entière `Proposals`**, créée par ton app comme tes autres colonnes (jamais écrite avant d'exister : une seule colonne absente annule tout le lot) : **le nombre de propositions de modification en attente** du modèle (les modifications suivies que personne n'a encore acceptées ni refusées). Tu l'écris **dans le même enregistrement que `DateModif` et `ModifiePar`**, et à chaque « Accepter » ou « Refuser ». Une colonne absente ne casse rien : GFS n'annonce alors aucune proposition.

**4. `GFS-ETAT.md`**, « Changements qui touchent GFS » : le format du tag (`@[Nom](adresse)`), la colonne `Proposals`, les commits. GFS déclare alors la colonne et la table de commentaires dans ton manifeste (la table, elle, est déclarée dès aujourd'hui).

**5. Tes essais** : un tag dont la personne annule ; un tag dont le nom contient `]` ou une parenthèse ; un commentaire sans tag ; `Proposals` qui monte à l'ajout d'une proposition et redescend à son acceptation ; l'app seule, sans GFS.

## Pourquoi

Le porteur veut « un vrai module de notifications » : les partages, être prévenu quand on est tagué, et une case « suivre » sur un fichier pour recevoir ses commentaires et ses propositions de modification. Les commentaires et les propositions sont à ton app : GFS n'a pas de moyen de les compter sans lire un contenu, qu'il ne lit jamais.

## Fait quand

`GFS-ETAT.md` donne « 113 · faite » avec les commits ; un commentaire qui tague une personne l'écrit sous la forme `@[Nom](adresse)` et la montre en pastille ; `Proposals` suit le nombre de propositions en attente dans un document de l'app.
