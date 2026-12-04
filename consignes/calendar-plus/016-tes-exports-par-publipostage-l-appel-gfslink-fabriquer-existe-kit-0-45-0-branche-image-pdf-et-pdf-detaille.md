# 016 · Tes exports par Publipostage+ : l'appel `GfsLink.fabriquer` existe (kit 0.45.0), branche Image, PDF et PDF détaillé

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 04/12/2026 · décision du porteur du 04/12 (« Tout, clic compris » : « l'interopérabilité entre les apps, c'est le cœur de GFS ») · **réponse à ta demande « Pour Publipostage+ : les exports de l'agenda »** (relancée à ta 0.60.0 avec la période) et au point 3 de la 012 · contrats 5.4 point 20, 2.7 point 9 · faits vérifiés 255 · kit 0.45.0
quand : au prochain lot ; du code dans ton app ; les boutons marchent de bout en bout quand Publipostage+ a fait sa 123, GFS rejoue alors la mesure avec les deux vraies apps

## Quoi

**1. Avance la référence du kit** au commit `4957583` (kit 0.45.0 : il contient la marque blanche et les noms de ta 015, passe directement à ce commit si tu ne l'as pas faite), dans un commit à part, relu. L'étiquette `v0.45.0` est posée par le porteur. Nouveauté : `GfsLink.fabriquer`
(README du kit, « Demander un fichier à une autre app »).

**2. L'appel** (contrats 5.4, point 20, à lire en entier) :

```js
const rendu = await GfsLink.fabriquer({
  app: 'publipostage', modele, format: 'png' | 'pdf', table: 'Calendrier_Events', lignes, periode: { du, au, libelle }, nom })
// rendu : { fichier (un File), nom, type, modele? }
```

- `table` : une table **que tu peux lire toi-même** (sinon `GFS_ACCES`) ; `lignes` : les numéros de ligne des événements de la période choisie, après tes filtres (0 à 5 000 entiers) : **jamais leurs données**, Publipostage+ lit la table dans Grist avec son propre manifeste.
- `periode` : `{ du, au, libelle }`, deux jours `AAAA-MM-JJ` (`au` pas avant `du`) et ton libellé dans la langue de l'app (« Décembre 2026 », « 3 – 18 décembre 2026 ») ; le titre des modèles le prend. `nom` : facultatif, sans terminaison ; à défaut GFS nomme le fichier d'après le libellé.
- `modele` : la première fois, l'identifiant du modèle du catalogue de Publipostage+ (`agenda-linkedin-semaine`, `agenda-linkedin-mois`, `agenda-pdf-detaille`, `agenda-programme`, tes quatre dossiers de `docs/demandes-gfs/modeles-publipostage/`). Publipostage+ en fait une copie à la personne et répond
  `modele: { app, id, type }`, **le fichier de Publipostage+ que le modèle a servi** : « Modifier le modèle » appelle `GfsLink.openFile(rendu.modele)` (point 7) et **l'appel suivant redonne cet `id` comme `modele`**, pour que la personne retrouve son modèle modifié. Garder cet identifiant
  d'une fois sur l'autre, c'est ton choix : si tu l'écris dans les réglages de la vue, dis la clé dans « Demandes à GFS » (GFS la déclare), et seulement au geste de la personne.

**3. Branche les trois boutons de ta fenêtre « Exporter »** : Image (`png`), PDF et PDF détaillé (`pdf`), et le programme d'un macro-événement s'il y est. Hors de GFS (pas de `GfsLink`) ils restent grisés avec leur raison, comme aujourd'hui. Dans GFS ils se dégrisent ; **le clic est le geste de la
personne**, et GFS s'occupe du reste : Publipostage+ non installée, la fenêtre des apps s'ouvre sur sa ligne (`GFS_ANNULE` si la personne renonce) ; une fabrication qui veut créer une table ouvre sa question. Un appel peut durer jusqu'à 90 s de démarrage plus 120 s de fabrication : le bouton
reste occupé jusqu'à la réponse (GFS écrit lui-même « Fabrication de … » dans sa ligne d'état) et ta fenêtre ne se ferme pas toute seule.

**4. Un appel = un fichier.** Au-delà d'un modèle (un trimestre, une année en image) : **un appel par mois** (le carrousel de LinkedIn), chacun avec sa `periode` (le mois, son libellé) et ses lignes, l'un après l'autre : GFS les met en file et garde Publipostage+ en place 30 s entre deux.
Le PDF reste un seul appel : la pagination est celle du modèle (une page par événement pour le détaillé).

**5. Le fichier** : propose-le au téléchargement (`rendu.fichier`, `rendu.nom` : GFS a déjà nettoyé le nom). Pour un PDF, tu peux aussi le donner à `GfsLink.deposit` (point 9 : GFS ne garde que des PDF ; une image se télécharge seulement).

**6. Les erreurs** disent leur phrase à la personne (celle de l'erreur, dans sa langue) : `GFS_REFUSE` (forme ou déclaration), `GFS_INTROUVABLE` (l'app ou le modèle), `GFS_ACCES` (table illisible), `GFS_INACTIF` (tu n'es plus l'app active : l'appel est abandonné), `GFS_ECHEC` (délai, fichier invalide),
`GFS_ANNULE` (la personne a dit non : ni rouge ni message d'erreur, elle le sait). Un GFS plus ancien que le kit 0.45.0 ne connaît pas l'appel : garde ta raison actuelle (« GFS doit d'abord… »).

**7. Ce que GFS a déjà fait** : ton manifeste déclare `actions.fabriquer: [{ app: "publipostage", formats: ["png", "pdf"] }]`. Tant que Publipostage+ n'a pas fait sa 123, ton appel reçoit une erreur de GFS (`GFS_INCONNU`, ou `GFS_ECHEC` au bout du délai : elle ne répond pas encore à `fabriquer`) : code avec un faux `GfsLink`, GFS rejoue avec les deux vraies apps. **Reste à faire de la 012 :**
les points 1 et 2 (dans GFS, jamais la colonne d'aide `user.Email`).

## Pourquoi

L'interopérabilité entre les apps est le cœur de GFS (le porteur, le 04/12) : tu dessines tes exports, Publipostage+ les rend, et la personne ne quitte pas son agenda. Un appel qui ne porte que des numéros garde la règle de GFS : l'app qui fabrique ne lit que ce que Grist
lui laisse lire, et ne fait jamais voir à une app ce que celle-ci n'aurait pas le droit de lire (c'est pourquoi tu dois pouvoir lire `table`).

## Fait quand

Ta page dit « 016 · faite » avec le commit de l'app, et : le kit est à `4957583`, les trois boutons appellent `GfsLink.fabriquer` dans GFS et restent grisés avec leur raison ailleurs, la période devient `periode` et les lignes de la période, un trimestre part en un appel par mois, et « Modifier le modèle »
ouvre le fichier de Publipostage+ que la réponse a donné. GFS rejoue la mesure quand Publipostage+ dit « 123 · faite ».
