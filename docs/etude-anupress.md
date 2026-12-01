# Étude : les widgets Grist de l'organisation `anupress` (01/12/2026)

Étude, **rien n'est codé, rien n'est copié** : le porteur a demandé un avis sur `github.com/anupress` (« des outils proches de ce que j'ai : à prendre,
à s'en inspirer ? »). Lecture seule, faite le 01/12/2026 sur la branche `main` de chaque dépôt. Aucun widget n'a été lancé, aucun essai exécuté : les chiffres
viennent de la lecture des fichiers (README, `LICENSE`, `THIRD-PARTY-NOTICES.md`, `package.json`, `build.mjs`, `src/`, `tests/`).
Les dates de dernier commit viennent du flux de commits de chaque dépôt.

## En bref

- **Quatre widgets Grist, tous sous licence MIT** (© 2026 ANUPRESS) : on peut en reprendre du code dans un dépôt GPL-3.0-only, en gardant l'avis de copyright
  et le texte MIT dans les notices de tiers. Un cinquième dépôt est un plugin WordPress (GPL v2 ou plus), sans rapport.
- Ils recoupent **des apps de la suite**, pas GFS : planning (Tuesday, Calendar+), fichiers (l'explorateur), graphiques (Grist-BI), courrier. Rien de comparable
  à l'annuaire, au guide des démarches, au plan des bâtiments, au partage entre documents, aux notifications, ni à l'isolement par sous-cadre.
- **À s'en inspirer plutôt qu'à reprendre en bloc** : les versions servies sont obfusquées, les gros fichiers dépassent de loin les seuils de GFS (section 4), et
  l'éditeur est récent. Quelques fichiers de calcul, petits et sans écran, sont reprenables ; le reste donne des idées.

## 1. Qui et quoi

Organisation « ANUPRESS » (site de critiques de produits et d'outils gratuits). Son profil dit ne publier aucun nom de personne ; 1 abonné ; dépôts d'octobre 2026.

| Dépôt | Version lue | Ce que c'est | Fichiers d'essais Node | Dernier commit lu |
|---|---|---|---|---|
| `grist-plan-studio` | non relevée | tâches en Gantt, chronologie, tableau, calendrier, réservation, charge, agenda, vue d'ensemble | 40 | 04/11/2026 |
| `grist-file-studio` | 1.23.0 | fichiers des colonnes « Pièces jointes » : cartes, mur, liste, dossiers, recherche dans les PDF et les scans, édition d'images et de PDF | 25 | 03/11/2026 |
| `grist-advanced-charts` | 3.11.0 | tableaux de bord « façon page web » : 26 types de blocs, filtres de page, 10 modèles par métier | 25 | 22/10/2026 |
| `grist-invoice-studio` | 1.29.0 | factures, devis, avoirs ; PDF, Factur-X, UBL, XRechnung ; envoi par webhook | 53 | 21/10/2026 |

17 000 à 24 000 lignes de JavaScript par widget (hors fichiers partagés). Chacun tourne sans serveur, sans étape de construction en développement (modules ES servis tels quels).

## 2. Licences

- Code d'ANUPRESS : MIT, les quatre. Compatible avec la GPL 3.0 de GFS (une direction seulement : on peut les reprendre chez nous, pas l'inverse).
- Bibliothèques qu'ils embarquent : Apache-2.0 (pdf.js, Tesseract, ECharts), MIT (Sortable, CodeMirror, marked, pdf-lib), BSD 2 (Leaflet),
  LGPL 3 (libheif, HEIC), licence Bitstream Vera (police DejaVu). Toutes compatibles GPL 3.0. GFS a déjà son propre catalogue de bibliothèques :
  rien à reprendre de ce côté.
- Avant toute reprise, relire la licence du fichier précis et poser une carte (CLAUDE.md : une reprise n'est pas une copie sans nom).

## 3. Ce qui est à prendre ou dont s'inspirer, de la plus à la moins intéressante

1. **Tuesday et Calendar+ : Plan Studio** (le plus proche). Ce que la personne verrait dans son document :
   une vue « charge » par personne avec un bouton « Niveler » qui montre les déplacements avant d'écrire (un seul Annuler) ;
   des liens entre tâches avec un type et un décalage en jours ; l'ajout de plusieurs tâches en collant une liste ;
   « Ajouter à mon agenda » (fichier .ics dont l'identifiant reste le même, donc un second import met à jour au lieu de doubler) ;
   un résumé quotidien des tâches en retard par un script Google collé par la personne ; la reconnaissance des colonnes par leur nom
   (anglais, allemand, français), comme la piste « partir de la table de la personne » de Tuesday.
   Fichiers de calcul sans écran, reprenables : `src/model/schedule.js` (174 lignes), `links.js` (61), `workload.js` (381), `ics.js` (69), `series.js` (46),
   `outline.js` (135), `tree.js` (130), `reminders.js` (164), `roles.js` (357), `overview.js` (125), `find.js` (195), `selection.js` (50).
   Passerait par une consigne à Tuesday (GFS ne pousse jamais dans une app).
2. **Courrier : Invoice Studio a la même idée que `GFS_Courrier`** (étude du 13/11, en pause) : une table « boîte d'envoi » avec une colonne « prête »,
   un webhook Grist, et des recettes toutes faites sous `recipes/` : Worker Cloudflare (passe par un service d'envoi dont le domaine est vérifié), relais Node,
   n8n, Make, Zapier. Cela confirme la piste. Leçon à garder : répondre à Grist tout de suite et envoyer ensuite, sinon Grist relance le webhook et la personne
   reçoit deux courriers (leur Worker le fait ; notre accusé par formulaire public est plus strict). À relire au chantier « services tiers » de la bêta.
3. **Explorateur : File Studio.**
   Des étiquettes et une note sur un fichier, gardées dans une table du document, avec un filtre par étiquette (`src/model/notes.js`, 128 lignes) ;
   Ctrl+K pour trouver un fichier, un dossier ou une commande ; cocher plusieurs fichiers en tirant un rectangle à la souris (appui long pour le menu sur tablette) ;
   une recherche dans le contenu qui demande d'abord l'accord (« lira 12 fichiers, 48 Mo ») et garde le texte lu dans le navigateur, jamais dans le document ;
   une vue « où va la place » (`model/storage.js`, 122 lignes), proche de l'alerte de poids de GFS.
   Pas d'équivalent trouvé dans GFS à la lecture rapide du code : à confirmer avant d'en parler comme d'un manque.
   **Petit écart de recherche mesuré à la lecture** : `prototype/js/ui/search.js` (`normalize`) plie déjà les accents, les ligatures (NFKD), œ æ ß et la ponctuation,
   mais pas ø ł đ ð þ ħ ŧ ı : « soren » ne trouve pas « Søren », « lodz » ne trouve pas « Łódź ». Leur `fold` (`src/model/files.js`) les plie, plus le trait d'union
   conditionnel et l'espace de largeur nulle. Une ligne à ajouter, avec son test.
4. **Grist-BI : idées pour sa feuille de route** (Advanced Charts) : un assistant « quel graphique pour ces données ? » (`charts/recommend.js`, 64 lignes),
   des modèles par métier avec données d'exemple et « nettoyer ce que le widget a créé, jamais ce qui est à vous », des mises en page imprimables en A4,
   un encodeur de code QR (278 lignes) et de code-barres (246 lignes) sans bibliothèque. C'est un constructeur de pages web plus qu'un outil de BI : idées oui, code non.
5. **Petits plus d'interface** : une phrase de conseil affichée une fois par vue avec un bouton Aide et la touche ? ; une recherche dans les Réglages ;
   509 icônes au trait 24 × 24 dessinées par eux (`src/assets/icon-library.js`, MIT), qui pourraient servir à choisir l'icône d'un dossier ou d'un type de démarche
   (conforme à la charte : SVG au trait) ; chaque changement est une seule action Grist, donc un seul Annuler.
6. **À garder en tête, pas maintenant** : le Factur-X / UBL d'Invoice Studio (`src/einvoice/`, 113 à 155 lignes par fichier) si une app de facturation naît un jour ;
   un mode démo sur données d'exemple (`?demo=1`), proche de l'idée « GFS autonome hors de Grist » que le porteur a écartée : seulement comme vitrine, à décider.

## 4. À savoir avant d'utiliser ou de reprendre

- **Versions servies obfusquées** : le `build.mjs` de chaque dépôt passe esbuild puis `javascript-obfuscator` en intégration continue. Le code lisible est sur `main`.
  Un RSSI n'acceptera pas le bundle servi par `anupress.github.io`.
- **Chargées depuis leur site, avec l'accès complet au document** : leur code peut changer à tout moment sans que le document le sache. À ne jamais mettre sur des données
  réelles sans les servir soi-même, depuis un commit figé, sans obfuscation.
- **Aucune politique de sécurité du contenu** dans leurs `index.html` ; `new Function` dans Advanced Charts (bloc « HTML/CSS/JS ») et `window.onmessage =` dans son
  `grist/bridge.js` (règle de GFS : jamais).
- **Seuils de GFS dépassés** : `main.js` de 3 761 lignes (Plan Studio), 2 190 (File Studio), 2 068 (Invoice Studio) ; 2 à 7 fichiers de plus de 600 lignes par dépôt
  (hors traductions et CSS). Rien ne se range tel quel comme app de GFS ; seuls leurs fichiers `model/` (sans écran) s'y prêtent.
- **Jeunesse** : dépôts d'octobre 2026, 1 à 11 étoiles, aucun commit depuis 4 à 6 semaines à la lecture. Reprendre une idée ou un fichier une fois, ne pas en dépendre.
- **Appels sortants** : seulement les pièces jointes de Grist (avec le jeton), les tuiles OpenStreetMap, Esri ou OpenTopo du bloc Carte, et l'adresse d'envoi que la personne
  règle dans Invoice Studio. Rien d'autre dans `src/`. Les textes français de Plan Studio sont au vouvoiement.

## 5. Ce qu'on laisse

- Leur partage de code entre widgets (fichiers copiés tels quels avec une empreinte, `core.lock.json` et `scripts/sync-core.mjs`) : les sous-modules de GFS et le kit font mieux.
- Leur choix de tout embarquer dans le dépôt : la règle « CDN par défaut, copie figée pour qui l'exige » reste la bonne.
- Les widgets eux-mêmes comme apps de GFS : ils n'ont ni manifeste `gfs.json`, ni politique de sécurité, et leurs fichiers sont trop gros.

## 6. Suite

Une carte de décision a été posée au porteur le 01/12 (idées pour Tuesday, étude de l'explorateur, correction de la recherche, ou rien pour l'instant).
Rien ne se code avant son choix.
