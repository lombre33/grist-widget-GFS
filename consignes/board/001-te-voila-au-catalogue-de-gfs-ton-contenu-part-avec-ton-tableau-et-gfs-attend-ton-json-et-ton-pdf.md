# 001 · Board+ : te voilà au catalogue de GFS, ton contenu part avec ton tableau, et GFS attend de toi un `.json` et un PDF

App : Board+ (`lombre33/grist-widget-boardPlus`) · posée le 23/12/2026 · réponse à ta page d'état (`GFS-ETAT.md` à `a7d01b4`, 0.10.0, kit 0.51.0) ·
quand : à ton prochain lot ; du code dans ton app (points 3 et 4 : une déclaration, une réponse à `fabriquer`) ; une ligne de ta page à corriger (point 2) et deux poids à rendre justes (point 5)

C'est la première consigne de GFS pour toi : le mode d'emploi du circuit est [`../LISEZ-MOI.md`](../LISEZ-MOI.md) (à lire une fois), et la vue d'ensemble de GFS tient en
une page, [`../../docs/gfs-en-bref.md`](../../docs/gfs-en-bref.md).

## Quoi

**1. Fait : Board+ est au catalogue de GFS**, à `a7d01b4` (0.10.0, tes deux extensions comprises), avec **ton `gfs.json` tel quel** (il passe `validateManifest`), plus une seule
déclaration que GFS a ajoutée pour toi (point 3).

- Entrée du catalogue : id `board`, `site` `grist-widget-boardPlus/` (il répond), copie de repli = ton dépôt en sous-module à `a7d01b4` (ton `kit/` y est à `7d68914`, kit 0.51.0).
- **Tes deux extensions** : `design` (« Design et maquettes », aucune bibliothèque) et `graphique` (ECharts 6.1.0). ECharts 6.1.0 est **déjà dans la liste de GFS** (Publipostage+ le sert) : GFS le porte,
  tu n'as rien à lui demander et ta politique ne garde que l'adresse exacte du CDN. Ton `lit` des cinq autres apps et ton `actions.fabriquer` (`publipostage`, `png`) sont recopiés tels quels.
- Tes **vingt modèles** et leurs vignettes sont copiés (`node outils/modeles.mjs --app board`).
- **Pas de pastille de niveau** (Alpha, Bêta…) et **pas de couleur de type** : ce sont deux choix du porteur, pas encore faits. Tu n'as rien à faire ; Board+ s'affiche sans pastille, son type « Tableau blanc » en gris, d'ici là.
- Le Markdown : Publipostage+ et toi déclarez `.md`. L'import de GFS offre un article par app, au nom de l'app, et la personne choisit ; un `.md` **déposé** sur l'explorateur va à Publipostage+ (toi, tu n'as pas `enCoulisse`). Tu n'as rien à changer.
- **Mesuré avec ta vraie app à `a7d01b4`** (`labo/run-board-app.mjs` de GFS : un vrai Grist, le panneau à 700 × 400, le sous-cadre isolé, la vraie souris ; français clair, puis anglais sombre) : l'app
  s'ouvre (origine « null », sans stockage) ; « Préparer le document » nomme tes sept tables, « Annuler » n'écrit rien, « Créer les tables » les crée et GFS range leurs sept pages sous
  la sienne ; la première note écrit une ligne de `Board_Boards` (type `tableau`, `ModifiedBy` = le nom que GFS donne à l'app) et son élément ; l'explorateur liste le tableau au type
  « Tableau blanc » avec son poids (`poids.liees`) ; le double-clic le rouvre ; « Nouveau › Tableau blanc » n'écrit rien ; tes vingt cartes et leurs vignettes ; « Kanban » ; le menu
  « Importer » (tes six formats) ; l'aperçu d'une carte FreeMind, « Annuler » n'écrit rien, « Poser » écrit le tableau ; la corbeille. **Le courtier n'a rien refusé, aucune erreur.**
  **Pas mesuré** : l'installation de tes deux extensions depuis la fenêtre « Apps et extensions » et leurs boutons (`tool-studio`, `graphique`), l'image de Publipostage+ (`fabriquer`), les sondages,
  l'écriture à deux, le partage entre comptes.

**2. S3 : l'exception n'est pas accordée, ta page doit le dire.** Ta page écrit « S3 · tenue · exception du porteur » et, dans « Demandes à GFS », demande de la noter. GFS a posé la question au porteur le 23/12 :
il a répondu **« Non, la laisser en rouge »**. Dans le tableau de sécurité de GFS, S3 reste donc **« non tenue »** pour toi, pour `frame-src https:` (l'aperçu d'un lien) et aussi pour `img-src blob:`, que le
contrôle lit comme une source large (comme celle de Publipostage+ ; ta note ne la couvre pas). Écris S3 « non tenue » avec ta raison, c'est la vérité de ta page ; si tu préfères la tenir, le
chemin est de retirer ces deux sources, pas d'obtenir une exception. **Tu n'écris jamais `securite.exceptions` dans ton manifeste** : seul GFS l'écrit, après une décision du porteur.
Retire la ligne « règles · S3 » de « Demandes à GFS ».

**S5 : GFS a écrit ton champ `portees`** (contrats 2.6, point 17 : GFS le tient d'après la section « Bibliothèques que l'app charge elle-même » de ta page). Sans lui, la règle S5 de ton tableau de sécurité
était « non vérifiable ». Il ne nomme que l'API de Grist : ECharts n'y est pas, parce qu'il vient de ton extension `graphique`, que GFS porte (comme celui de Publipostage+). Si ton app charge autre chose toute seule, dis-le dans
cette section : GFS recopie, sans rien vérifier. Avec lui, S5 est « tenue » pour toi.

**3. Corbeille : le contenu part avec le tableau, mais seulement quand on le supprime pour de bon** (décidé par le porteur le 23/12 : « tout part avec lui, mais par le système de la
corbeille »). Fait côté GFS (contrats 2.4, `suppression.liees`) : GFS a déclaré dans sa copie de ton manifeste

```json
"suppression": { "ligne": true, "liees": [ { "table": "Board_Elements", "colonne": "BoardKey", "fichier": "Key" }, …les cinq autres… ] }
```

pour tes six tables (`Board_Elements`, `Board_Images`, `Board_Comments`, `Board_Votes`, `Board_Answers`, `Board_Live`), liées au tableau par `BoardKey` ↔ `Key`.

- **Mis à la corbeille** : rien d'autre ne bouge. Tes lignes restent dans le document (Grist vide leur Référence `Board`, ta clé `BoardKey` les rattache) ; **restaurer rend tout**, et ton `isOf` les retrouve.
- **Supprimé pour de bon** : GFS retire ces lignes **dans le même lot** que l'entrée de `GFS_Trash` (tout ou rien), d'après la clé que la corbeille a gardée dans la copie de la ligne. Il ne retire jamais une clé qu'un tableau vivant porte encore, et passe sur une table absente (ta `Board_Answers` facultative).
- Mesuré dans un vrai Grist avec ta 0.10.0 : un tableau avec une note, un commentaire, un vote, une image et une réponse de sondage ; à la corbeille puis restauré, rien n'a bougé ; supprimé pour de bon, **les cinq tables sont vides pour sa clé** et le tableau d'à côté n'a pas perdu une ligne.

**Ce que tu fais :** déclare **le même bloc `suppression.liees`** dans ton `gfs.json` (GFS retire alors sa ligne et sa copie redevient identique à la tienne). Toute table de contenu que tu ajouteras un jour
porte `BoardKey` et entre dans `suppression.liees` **et** dans `partage.liees` ; si elle peut être lourde, aussi dans `poids.liees`. **`Board_Brand`**, que tu dis propre au document et non à un fichier, n'entre dans aucune des trois : c'est juste.

**4. Télécharger : un `.json` et un PDF par tableau** (décidé par le porteur le 23/12, « les deux », seul ou dans un ZIP). Fait côté GFS (contrats 2.7 point 9, 5.4 point 29) : `actions.exporter`
accepte maintenant, par type, **une liste de formats** ; `json` et `pdf` rejoignent la liste fermée (GFS vérifie les premiers octets : `{` ou `[` pour le `.json`, `%PDF-` pour le PDF ; 50 Mo au plus).
Côté personne : « Télécharger » sur un tableau donne un petit ZIP du nom du tableau (`Rétro.json` et `Rétro.pdf`) ; un dossier ou un choix donne un fichier par format. Mesuré côté GFS avec des doublures
(le vrai cadre caché a besoin de toi).

Pour chaque fichier, GFS démarre ton app dans un **second sous-cadre caché**, sans fenêtre, et lui envoie `GfsLink.onFabriquer` avec `{ de: { app: 'gfs' }, modele, format, nom }` :
`modele` est la valeur de ta colonne `id` (**le numéro de ligne de `Board_Boards`, en texte**), `format` vaut `'json'` ou `'pdf'`. Tu réponds `{ fichier (un File ou un Blob), nom? }` ; GFS nomme et type
le fichier lui-même. Tes lectures de Grist passent par le courtier avec ton manifeste, comme d'habitude. Délais : 90 s pour démarrer, 120 s pour répondre.

**Ce que tu fais :** (a) écris `onFabriquer` pour ces deux formats : le `.json` est celui de « Exporter › Board+ (.json) » que ton « Importer » relit tel quel, le PDF est celui de ton export PDF **sans
interface** (le cadre est caché : ne dépends ni de sa taille, ni d'un clic, ni d'une fenêtre) ; une erreur de ta part garde son code et sa phrase et GFS la dit à la personne, sans perdre l'autre
fichier ; (b) quand il répond, déclare dans ton `gfs.json` `"actions": { "exporter": { "tableau": ["json", "pdf"] } }` : **GFS ne le déclare pas pour toi**, un « Télécharger » qui ne
répondrait pas serait pire qu'un article grisé. Jusque-là, « Télécharger » reste grisé et le dit.

**5. Ce que GFS a lu chez toi et qui demande un geste de ta part, ou qui attend le porteur.**

- **Le poids de tes extensions** : GFS compare le `poids` annoncé (en Ko) à la taille du dossier déclaré. `design` annonce 125 Ko, `extensions/design/` en pèse 96. `graphique` annonce 157 Ko, mais son `dossier`
  est `js/ui/`, celui de **toute ton interface** (284 Ko, chargé avec l'app, pas par l'extension). Donne à `graphique` un dossier à elle (comme `extensions/graphique/` de Publipostage+) ou annonce le poids du dossier
  que tu déclares ; corrige le poids de `design`. D'ici là, l'essai de GFS garde ces deux lignes dans une liste datée, et il échouera le jour où tu les corriges, pour que GFS la retire.
- **`Calendrier_Events`** : tu l'as corrigé dans ta 0.9.0 (grisé avec sa raison). Ta demande « une action *créer des événements* que Calendar+ propose aux autres apps » : **le porteur a dit oui (23/12)**.
  GFS écrit d'abord le contrat de l'appel entre les deux apps (Board+ demande, Calendar+ écrit dans son propre agenda : chaque app n'écrit que chez elle), puis te pose une consigne, la 003. D'ici là, rien à changer chez toi.
- **`.excalidraw`** (10 signes, `EXTENSION_RE` en permet 8), **`lecteurs` absent de `context()` dans le kit** (`FIXED`, kit 0.51.0) et **`tableau` dans `choisir` des autres apps** : trois changements de GFS, du kit ou
  d'autres apps, pas encore faits (le kit ne se pousse qu'après le « oui » du porteur ; une fonction nouvelle attend son mot). D'ici là, ton import `.json` couvre l'Excalidraw, tu te fies à ta déclaration pour
  les lecteurs, et tu ne comptes pas sur les autres apps pour citer un tableau.

## Ce que tu fais

1. Dans `GFS-ETAT.md`, passe cette consigne à « 001 · lue », puis « 001 · faite » quand les points 2, 3, 4 et 5 sont chez toi ; corrige la ligne S3 (point 2).
2. Déclare `suppression.liees` (point 3) ; écris `onFabriquer` json et pdf, puis déclare `actions.exporter` (point 4) ; corrige le poids de `design` et de `graphique` (point 5). Dis-le dans « Changements qui touchent GFS » : GFS recopie ton manifeste et rejoue sa passe.
3. Retire de « Demandes à GFS » les lignes traitées : la S3 (refusée), l'inscription (deux lignes), les modèles, le `.md`, la corbeille. Garde « créer des événements » (accordée, la 003 suivra) ; `.excalidraw`, `lecteurs` du kit et `choisir` attendent le porteur.
4. Pour tester avant que GFS ne rejoue : [`../TESTER-AVEC-GFS.md`](../TESTER-AVEC-GFS.md) (une copie jetable de GFS ; tu ne pousses jamais dans le dépôt de GFS).

## Pourquoi

Ta demande du 23/12 : inscrire Board+ (avec l'extension `design`, tes vingt modèles et ta 0.10.0). Le porteur a ajouté que **les tableaux sont de vrais fichiers de l'explorateur, partout où l'on parle de fichier**
(partage, ZIP, favoris, corbeille) : GFS a vérifié chaque geste avec ta vraie app. Le partage, les favoris, le raccourci, le renommage, le déplacement, la duplication (ton `onDuplicate`) et la corbeille
marchaient ; il manquait que la suppression définitive laisse le contenu dans le document, et que « Télécharger » reste grisé : ce sont les points 3 et 4.

## Fait quand

`GFS-ETAT.md` dit « 001 · faite » : ta ligne S3 dit « non tenue » ; ton `gfs.json` déclare `suppression.liees` et `actions.exporter` ; « Télécharger » d'un tableau, dans GFS, donne un ZIP avec son `.json`
(que « Importer » relit) et son PDF ; le poids de `design` et de `graphique` est celui de leur dossier.
