# Grist Factory Suite (GFS) : consignes pour Claude

## Ce dépôt

GFS est le widget Grist qui héberge les apps Grist Factory (Publipostage+, Form+, Automation+, Grist-BI, puis Dashboard et
Thusday) : un courtier qui relaie l'API de Grist vers l'app active, un explorateur de fichiers, l'installation des apps et
des extensions, et les références aux apps (sous-modules Git).

Dépôt de développement : `lombre33/grist-widget-GFS`.

À lire avant tout code :

- `docs/cahier-des-charges-gfs.md` : « En bref », puis les sections 2 (décisions), 4 (architecture) et 5 (contrats) ;
- `docs/guide-des-apps.md` : ce que chaque app doit respecter ;
- `docs/faits-verifies.md` : ce qui a été lu dans le code de Grist et mesuré, avec fichier et ligne ;
- la charte Grist Factory, section 1, avant toute interface.

Le dossier de lancement complet (études, charte, maquettes, labo « vrai Grist ») est dans les fichiers du projet Claude.
Dans ces documents, `contexte/`, `maquettes/` et `outils/` désignent des dossiers de ce dossier de lancement, pas du dépôt.

## Décisions à ne pas rouvrir

- Une app = un dépôt public complet, qui tourne seule. GFS **référence** chaque app à un commit (sous-module), sans copie.
  Précisé par le porteur le 22/10 (« servir les dépôts live, pas une copie figée ») : les essais ouvrent chaque app sur son site en
  ligne (`site` du catalogue, `live=0` pour la copie), la référence sert aux mesures du labo et de repli ; la livraison à un client
  reste figée (contrats 1.3, point 2).
- Bibliothèques : **CDN par défaut**, version vendorisée seulement si le RSSI d'un client l'exige ; les deux depuis une
  liste : celle de l'app pour ses bibliothèques natives, celle de GFS pour les non natives (celles des extensions, que GFS
  porte : le dépôt d'une app n'en garde ni liste ni import map, et sa CSP ne garde que l'adresse du CDN que donne GFS, car
  GFS ne peut imposer aucune politique à un sous-cadre : mesuré à l'étape 2). Pas « tout vendoriser ».
- Choix d'une dépendance (décidé le 23/12) : **le moins possible** ; **reprendre celles déjà utilisées dans GFS et ses apps** (même bibliothèque, même version) ; sinon **la plus à jour et maintenue**
  (guide des apps, règle 19). Si la bibliothèque de la suite n'est plus maintenue : pas une deuxième à côté, une carte au porteur. Chaque app signale au porteur, tout de suite (23/12), celles de ses dépendances d'aujourd'hui qui n'y répondent pas, sans rien changer d'elle-même.
- Le kit propre et à jour pour chaque app qui l'utilise (le porteur, 23/12 : « garder le kit propre et à jour pour chaque app qui l'utilise ») : pas de code mort ni de doublon dans le kit, son README et son CHANGELOG justes, ses essais verts ; une version nouvelle du kit part avec une consigne aux apps dont la référence est en retard, et GFS avance la sienne dans la foulée. À chaque lecture des apps, dire laquelle est en retard.
- Isolement : une app par sous-cadre, sans `allow-same-origin` ; GFS est le seul à parler à Grist.
  Sans `allow-popups` depuis le 23/12 (audit de sécurité ; décidé par le porteur : « GFS ouvrira les liens à la place des apps ») : une app demande à GFS d'ouvrir un lien (`ouvrirLien`, contrats 5.4 point 31), GFS montre l'adresse entière
  et la personne dit « Ouvrir » ou « Annuler » ; le droit ne vient que de la ligne `fenetres` du catalogue (`js/apps/catalogue.js`) : `diaporama` pour Publipostage+ (une vraie deuxième fenêtre, durable), `transition` pour les apps qui n'ont pas encore pris
  le geste du kit, ligne retirée le jour où leur page d'état dit qu'elles l'ont pris (jamais retirée d'avance : le lien d'une app mourrait en silence).
- Interopérabilité par la donnée et par des contrats écrits, jamais par l'import du code d'une app dans une autre.
- Fonctions sans leur extension : grisées, jamais cachées ; un clic explique comment passer à GFS (changer l'adresse dans le
  champ du panneau de droite de Grist, jamais par la galerie).
- Pas de calcul dans le widget (lu par le porteur le 23/12 : **pas de calcul permanent dans un affichage** ; un script que la personne lance, dont le résultat s'écrit dans Grist après un aperçu et sur son clic, est permis : la console Python) ; limiter le nombre de tables ; ne pas dupliquer de code.
- Licence : GPL 3.0 pour tous les dépôts de la suite (GFS, kit, apps, outil d'audit) : `LICENSE` à la racine,
  `GPL-3.0-only` dans les `package.json` ; le code d'un tiers garde sa licence, compatible (21/10).

Si un fait nouveau remet en cause une de ces lignes : le dire au porteur, avec le fait, sur une carte de décision.

## Architecture en une minute

- Couches : kit (sans bibliothèque) ← apps (+ extensions) ← GFS. Le kit n'importe rien ; une app importe le kit, jamais une
  autre app ; une extension importe son app et le kit, jamais une autre extension.
- Dossiers : `apps/<id>/` (sous-modules des apps), `kit/` (sous-module du kit), `docs/` (dont `contrats.md`, étape 1 du
  plan), `prototype/` (étape 2).
- `prototype/js/` est rangé par sujet (11/11, `annuaire/` ajouté le 25/11) : `broker/` (courtier, session, contexte, ouvertures), `apps/`
  (catalogue, manifestes, bibliothèques, fenêtres des apps), `explorer/` (la liste et le rangement), `files/` (fichiers que GFS garde,
  corbeille, copie ; « Télécharger en ZIP », 10/12 : `zip-store.js`, `download-plan.js`, `downloads.js` ici, `explorer/download-control.js` et `download-panel.js` côté explorateur ; contrats 6.4 point 30 ; essais `labo/run-zip.mjs` (PDF gardés), `labo/run-zip-pj.mjs` (pièces jointes de Grist, via `pj-folder.js` `fetch`) et `labo/run-zip-app.mjs` (documents d'apps dans leur format naturel : `broker/fabrication.js` `exportFile`, `actions.exporter`, contrats 5.4 point 29, la sonde E ; la vraie Publipostage+ : `labo/run-zip-pp.mjs`, fait 302)), `sharing/` (partage, réception, moteur de Sync+), `rights/`, `weight/`, `theme/`, `shell/` (barre, réglages,
  langue), `annuaire/` (le module Annuaire, chargé au premier clic), `atelier/` (l'Atelier PDF, chargé au premier clic ; ses bibliothèques tournent dans le cadre isolé `prototype/atelier/`, jamais dans la page ; numéros, filigrane, en-tête, pied et informations : `atelier-marks.js` pour ce qui s'écrit, le moteur l'écrit et dessine l'aperçu ; images vers PDF dans `prototype/atelier/images.js`, pages en images par `atelier-export.js` et `files/zip-store.js` ; compression des images dans `prototype/atelier/compress.js` (moteur : rien n'est remplacé qu'un flux plus léger), la fenêtre dans `atelier-compress.js` et `atelier-compress-window.js`, le niveau est une marque de la ligne finale, `decor.compress` ; « Modifier la page » (texte, formes, surlignage posés sur la page) : le moteur dessine dans `prototype/atelier/edits.js`, le modèle est `atelier-edits.js` (coordonnées en points, origine en haut à gauche, dans le repère de la page droite avant la rotation du plan ; tableaux jamais mutés), `atelier-edit.js` (branchement), `atelier-edit-session.js` (outil, sélection, annuler), `atelier-edit-stage.js` (souris, clavier, saisie), `atelier-edit-draw.js` (SVG sans attribut `style`, la CSP l'interdit), `atelier-edit-props.js`, `atelier-edit-window.js` et `i18n-atelier-edit.js` ; le texte tapé est gardé dans le brouillon dès le premier caractère ; essai `labo/run-atelier-edit.mjs` ; « Modifier le texte » (retoucher et, depuis le 17/12, **déplacer** le texte déjà écrit : le moteur lit et réécrit dans `prototype/atelier/retext-*.js`, la fenêtre est `atelier-retext-{model,session,stage,window,zoom,drag}.js` ; une retouche est une entrée `retext` de `page.edits`, avec `dx`, `dy` quand elle est déplacée ; contrats 6.4 points 22 à 24 et 36 ; essais `labo/run-atelier-retext.mjs` et `labo/run-atelier-retext-deplacer.mjs`, aides communes `labo/lab-retext.mjs`) ; « Ouvrir comme document dans Publipostage+ » (11/12, un PDF devient un fichier Word que l'app qui reçoit le Word ouvre) : le moteur est dans le cadre isolé, `prototype/atelier/docconv*.js` (il lit le PDF, écrit le `.docx` avec `docx` 9.15.1 servi par GFS ; lot 2 : `docconv-tables.js` les tableaux à bordures, `docconv-images.js` les images, `docconv-emit.js` les tableaux, images et colonnes côte à côte du fichier ; lot 3a, 17/12 : `docconv-grid.js` fait un tableau sans bordure des rangées de textes alignées en colonnes, et Publipostage+ ne lit pas le retrait d'un tableau : une colonne vide le remplace, contrats 6.4 point 37, essai `labo/run-pdf-document-grille.mjs` ; lot 3b, 17/12 : `docconv-metrics.js` dit où le texte se pose dans sa ligne dans Publipostage+ (marque de paragraphe à la taille du texte, espace avant d'après la ligne de base, marges « Compact » des tableaux, colonnes sans marge placées par des retraits), contrats 6.4 point 39, mesure `labo/run-pdf-document-ecarts.mjs` sur n'importe quel PDF ; lot 3c, 17/12 : `docconv-rules.js` fait du trait posé sur toute la largeur un paragraphe à filet que Publipostage+ lit comme son trait, `docconv-notes.js` fait de vraies notes de bas de page des renvois et des notes du bas de la page, contrats 6.4 point 40), le geste et le compte rendu dans `atelier-document.js` et `atelier-document-report.js`, la porte dans `shell/document-entry.js`, l'article dans `explorer/explorer-document.js`, la remise à l'app dans `broker/openings.js` `openDocumentFile` ; contrats 6.4 point 33 ; essais `test/atelier-docconv.test.mjs`, `test/atelier-docconv-blocks.test.mjs`, `test/atelier-document.test.mjs`, `labo/run-pdf-document.mjs`, `labo/run-pdf-document-blocs.mjs`), `console/` (la console, 23/12 : lot 1 le SQL en lecture, chargée au premier clic ; `console-guard.js` ne laisse partir que `SELECT`/`WITH`/`VALUES`, `console-sql.js` lit par `c.transfer.sql` et reprend avec le jeton qui peut écrire, `console-schema.js`, `console-result.js`, `console-window.js`, `console-control.js` ; contrats 6.4 point 45, fait 365 ; lot 2, Python (23/12) : un script lit et PROPOSE, rien ne s'écrit sans « Appliquer » : le moteur est dans un travailleur du cadre isolé `prototype/python/` (Pyodide 314.0.8 épinglé : `pyodide.json`, `outils/python.mjs`, jamais une alpha ; `engine.js` relaie et contrôle les empreintes, `worker.js` fait tourner, `gfs-module.js` est le module `gfs`), le client est `python-frame.js`, `python-read.js` lit les tables, `console-python-plan.js` fait les pas (mêmes plafond, aperçu, empreinte, journal et retour en arrière que le SQL qui modifie), `console-python.js`, `console-python-pane.js` et `python-edit.js` font le volet ; contrats 6.4 point 52, fait 377 ; essais `test/console-python-plan.test.mjs`, `test/python-*.test.mjs`, `labo/run-python-moteur.mjs`, `labo/run-console-python.mjs` ; lot 3, les scripts enregistrés (23/12) : un script est un fichier de l'explorateur (type « Script Python », table `GFS_Scripts` créée avec l'accord de la personne, manifeste intégré `gfs-scripts` dans `files/script-files.js`, `files/script-table.js` lit et fabrique le `.py`, `console/script-store.js` écrit en file, `console/script-session.js` garde le fichier de l'éditeur et refuse de perdre un texte : rien ne s'enregistre seul, ouvrir un autre script demande d'abord d'enregistrer, `shell/script-entry.js` la porte « Nouveau » et le double-clic ; corbeille, copie, renommer, ZIP, `.py` par les gestes communs ; lot 3b, le partage (23/12) : `SCRIPTS_TARGET` dans `sharing/sharing-model.js`, `GFS_Scripts` naît avec `GFS_Author`, un script en lecture seule propose « Enregistrer une copie » (`ScriptReadOnly`) : le texte tapé ne se perd pas) ; contrats 6.4 point 55, faits 380 et 389 ; essais `test/script-store.test.mjs`, `test/script-session.test.mjs`, `labo/run-console-scripts.mjs`, `labo/run-partager-scripts.mjs` ; lot 5, le SQL qui modifie (23/12) : `console-write-parse.js` découpe un `INSERT`/`UPDATE`/`DELETE`, `console-write-plan.js` en fait une lecture puis des actions `Bulk*` avec leurs inverses, `console-write-values.js` traduit les types, `console-write.js` fait l'aperçu, l'application (qui relit et compare l'empreinte) et l'annulation, `console-journal.js` garde les modifications, `console-grid.js` et `console-write-view.js` dessinent ; rien ne s'écrit sans le clic « Appliquer », plafond de 5 000 lignes, aucune table de Grist ni de GFS ; contrats 6.4 point 47, fait 368 ; essais `test/console-*.test.mjs`, `labo/run-console-sql.mjs`, 80 contrôles ; lot 4, les commandes de fichiers (23/12, onglet « Fichiers ») : `shell-parse.js` (la ligne, les guillemets, les opérateurs refusés), `shell-paths.js` (chemins et jokers), `shell-commands.js` (`pwd`, `ls`, `cd`, `undo`, `help`) et `shell-moves.js` (`mkdir`, `mv`, `cp`, `rm`, `rmdir`), `console-shell-pane.js` (le journal et la ligne) ; elles n'écrivent que par `explorer/explorer-door.js`, qui appelle les gestes publics de `Filing` (`makeFolder`, `renameFolderTo`, `renameFileTo`) et `explorer.gestures` (corbeille, copie, annulation), jamais l'état de l'explorateur ; `controller.tapNotices` reprend les phrases de GFS dans le journal ; contrats 6.4 point 48, fait 372 ; essais `test/console-shell.test.mjs` (porte de doublure `test/fake-door.mjs`), `labo/run-console-fichiers.mjs` ; retours du 23/12 : Tab qui complète (`shell-complete.js` les commandes, les dossiers et les fichiers de la ligne de commande, `sql-complete.js` les tables, les colonnes et les mots de SQL dans la requête ; le clavier ne reste jamais enfermé : sans nom à écrire Tab passe au bouton suivant), `ls` qui colore le nom d'un fichier de sa famille (mêmes jetons que l'explorateur, `ls -l` dit aussi le type en mots), la console « Fichiers » fixée en bas de GFS (`console-dock.js` : la page devient une colonne, la scène perd la hauteur du panneau, fermé rien ne change, aucun module de la scène n'est touché) et le commutateur du dossier à trois positions (23/12, `shell-follow.js` + `follow-switch.js` : « La console suit » au départ, « L'explorateur suit » où `cd` déplace aussi l'explorateur, « Désactivé » ; sous 520 px un bouton qui passe à la suivante) ; contrats 6.4 point 50, faits 375 et 384 ; essais `test/console-shell-complete.test.mjs`, `test/console-sql-complete.test.mjs`, `test/console-shell-follow.test.mjs`, `labo/run-console-barre.mjs`), `ui/` (fenêtres, menus, icônes ; `color-pick.js` : le sélecteur de couleur du kit, pour la fenêtre « Thème » et les couleurs de l'Atelier PDF) et `i18n/`. Seuls `gfs.js` et
  `controller.js` restent à la racine ; un module nouveau va dans le dossier de son sujet (`test/hygiene.test.mjs` le garde).
- Le courtier relaie le protocole de l'API des widgets (`grain-rpc`, `mtype` 1 à 5), renumérote les appels, filtre d'après
  le manifeste `gfs.json` de l'app (tables lues, tables écrites, clés de réglages, `_grist_*` refusé sauf déclaration),
  et fournit le contexte, le stockage, l'impression et les actions « ouvrir », « choisir », « insérer », « fermer ».

## Règles de code

- JavaScript en modules ES, HTML et CSS, sans framework. Aucune étape de construction pour servir les pages : ce qu'un outil
  génère (import map, liens de préchargement, CSP, empreintes) est commité.
- Le courtier reste petit, sans bibliothèque, avec ses propres tests. Il ne charge jamais de code depuis une adresse lue
  dans des réglages, une table ou un message.
- Messages : `addEventListener('message')` et vérification de `event.source`, jamais `window.onmessage =` (cela
  remplacerait l'écoute du script d'API de Grist).
- Aucun accès au stockage du navigateur hors d'un `try/catch` ; le code marche sans lui.
- Données : changements additifs seulement ; ne jamais écrire une colonne absente (une seule annule tout le lot) ; relire
  l'identifiant réel après un `AddTable` ; aucune table créée sans l'accord de la personne.
- Réglages de la vue : jamais écrits sans un geste de la personne (Grist afficherait « Enregistrer » pour rien) ; clés de
  GFS préfixées `gfs.`.
- Pas de `console.log` dans le code publié (avertissements et erreurs seulement). Aucun prénom de personne dans le code
  publié, commentaires compris.
- GitHub Pages ne sert aucun fichier ni dossier dont le nom commence par « _ » ou « . », et met tout en cache 10 minutes :
  tout fichier CSS ou JS modifié monte son `?v=` dans la page qui le charge.
- Politique de sécurité du contenu stricte ; toute adresse ajoutée l'est consciemment, avec ce qu'elle sert à faire.
- Code repris, jamais copié : chercher ce qui existe (dans le kit, dans Publipostage+) avant d'écrire, et relire son diff à
  la recherche de copies.
- Fichiers et fonctions sous les seuils de l'outil d'audit : 600 lignes de code par fichier, moins de 81 lignes par
  fonction, complexité 15 au plus. `explorer/explorer.js` et `controller.js` sont ceux qui grossissent le plus vite (18/11, après
  découpe : 518 et 451 lignes de code) : une fonction nouvelle va dans un module voisin (`explorer-keyboard.js` pour les touches,
  `files-reading.js` pour la lecture des fichiers, `explorer-assembly.js` et `shell/dock-assembly.js` pour le montage), pas dans
  le fichier quand il dépasse 540. Le 08/12, `explorer.js` a frôlé les 600 lignes avec le dossier « Pièces jointes de Grist » : son menu de
  cloche, son menu de type et son raccourci d'origine sont partis dans `explorer-bell.js`, `explorer-type-menu.js` et `explorer-origin.js` ;
  le dossier lui-même vit dans `pj-folder.js` (lecture), `explorer-pj-view.js` (barre, fil d'Ariane, légendes) et `explorer-pj-menus.js`
  (menu), les lectures de cellules « Pièces jointes » communes avec l'Atelier PDF dans `files/attachment-cells.js`. Le téléchargement d'une pièce refait un 403 une fois avec un jeton qui peut écrire (`broker/transfer.js`, fait 266 : un document à règle d'accès refuse la pièce au jeton en lecture seule, même au propriétaire) et dit le code du serveur (`files/download-reason.js`). Le double-clic (et Entrée) sur un PDF du dossier le LIT dans l'app qui lit les PDF (décidé le 08/12 ; `pj-folder.js` `open`, `broker/openings.js` `readPiece`) : `lecture.id` est le numéro de la pièce en négatif, écrit comme un texte (`broker/reading.js` `pieceReadingId`, contrats 5.4 point 8, consigne 125) ; « Télécharger » reste dans le menu ⋯ ; essai `labo/run-pj-lire.mjs`. La recherche de l'explorateur reste dans le dossier ouvert et ses sous-dossiers jusqu'à « Partout » (décidé le 08/12 ; `explorer-model.js` `searchesHere`, `explorer-scope.js` : bouton, bascule `ScopeControl`, phrase d'une liste vide ; contrats 6.4 point 21 ; essai `labo/run-recherche-dossier.mjs`) ; `explorer.js` est à 600 lignes de code ou presque : tout geste nouveau va dans un module voisin.
- Le moteur de l'Atelier PDF (`prototype/atelier/`) est sous les mêmes seuils (17/12, audit du 15/12, défaut 22) : `test/hygiene-atelier.test.mjs` refuse un fichier de plus de 600 lignes de code et toute fonction nouvelle au-dessus de 80 lignes
  ou de la complexité 15, et tient une liste datée de la dette d'aujourd'hui (onze fonctions) qui ne peut que diminuer : une fonction qui grandit, ou qui baisse sans que son chiffre baisse dans la liste, ou qui passe sous les seuils sans que sa
  ligne soit retirée, fait échouer l'essai. L'analyse commune est `test/hygiene-mesure.mjs`.
- Coupes du 17/12 (audit du 15/12, défaut 23 : sept fichiers à 569-600 lignes de code ; déplacements purs, corps inchangés, essais existants inchangés sauf une expression régulière qui lit le nouveau fichier) :
  `controller.js` 600 → 527 (`shell/controller-assembly.js` : le montage ; il ne lit `#reading` et `#docApi()` que par deux accesseurs, `#inner`), `explorer/explorer.js` 599 → 524 (`explorer-events.js` : les clics et
  la pose des écouteurs), `annuaire/annuaire-control.js` 600 → 538 (`annuaire-picker.js` : le choix d'une personne qu'une app demande), `annuaire/annuaire-window.js` 598 → 567 (`annuaire-window-filters.js`,
  par `window_.filterGestures` dans `annuaire-actions.js`), `i18n/i18n-annuaire.js` 598 → 493 (`i18n-annuaire-set.js`), `sharing/sharing-model.js` 589 → 548 (`sharing-spaces-model.js`) ; `i18n-guide.js` (569) reste à couper
  avant qu'un texte le fasse buter. **Alerte à 540 lignes (90 %)** : le relevé du labo (`labo/resultats/RESULTATS.md`, écrit par `labo/lanceur.mjs`) liste les fichiers à 540 lignes de code ou plus ; elle ne fait rien
  échouer : on coupe avant le plafond, pas le jour où `hygiene.test.mjs` échoue. Une coupe d'un fichier que d'autres chantiers modifient se refait sur le nouvel arbre, jamais par une fusion à la main.
- Lignes de 160 caractères au plus dans `prototype/js/` et `prototype/transfer/` (11/11) : `node prototype/outils/couper-lignes.mjs`
  les coupe sans changer le programme (vérifié sur l'arbre) ; `test/hygiene.test.mjs` refuse celles qu'il sait couper. Les phrases
  des tables `i18n*.js` et les chaînes longues restent permises. Couper ajoute des lignes : une fonction proche de 80 lignes peut
  passer la limite.

## Interface

- Charte Grist Factory, section 1 : base de gris et un seul bleu d'accent ; couleurs par les jetons, jamais en dur ;
  contraste de 4,5:1 en clair et en sombre (`--danger-ink` pour un texte rouge, `--accent-solid` sous un texte blanc) ;
  police du système, jamais une police d'un autre site ; icônes SVG au trait, ni emoji ni police d'icônes ; une icône = une
  fonction.
- Grisé, jamais masqué. On ajoute, on ne retire rien sans l'accord du porteur.
- Cadre de l'explorateur (23/12, changement 1 de l'audit de l'interface du 22/12) : les modules sont dans une barre à gauche (`nav.ex-rail` : icône et nom, « Fichiers » enfoncé, « Réglages » en bas), l'en-tête tient sur
  **une rangée** et le pied sur **une ligne** : dix lignes de fichiers à 700 × 400. Un bouton nouveau n'ajoute ni rangée ni ligne : un module va dans la barre, un geste sur la liste dans la rangée du haut ou dans un
  menu, un réglage du total dans la fenêtre « Poids du document » (la case des pièces jointes y est : `weight/weight-pj.js`). Largeurs : 700 px tout ; de 600 à 699 sans « Par » ; sous 640 deux rangées en haut ; sous 600
  la barre en icônes ; sous 520 px de large, ou sous 320 px de haut, la barre se couche en haut. `labo/mesures-liste.mjs` `columnsAt(largeur)` dit les colonnes attendues ; contrats 6.4 point 42, fait 359 ; essai
  `labo/run-explorateur-une-rangee.mjs`.
- Une seule barre de modules (23/12, changement 2 du même audit) : la barre posée sur une app (`index.html`, `shell/dock.js`) suit l'ordre et les icônes de `nav.ex-rail`, en trois groupes (se déplacer ; ce document ;
  les modules), puis « LanguageTool » et « Réglages », qui ouvre le même menu (`c.settingsMenu`) ; « Position de la barre » n'est qu'une ligne de ce menu. **Un module nouveau entre dans les deux barres, au même rang** ;
  sur une app son nom reste une info-bulle. Sur un bord trop court la barre passe à la rangée (file en `writing-mode`, pas une grille : mesuré). Le point rouge de « Réglages » (`shell/risk-mark.js`) est le même
  sur les deux. Contrats 6.4 point 43, fait 362 ; essais `test/dock-bar.test.mjs`, `labo/run-barre.mjs`.
- Le bleu va à l'action (23/12, changement 4 du même audit) : **un seul bouton plein (`.btn.primary`) par écran** (la page, une fenêtre, un menu, un formulaire), celui de l'action ; « Fermer » et « Annuler » sont
  toujours neutres, à droite ; une fenêtre où tout est déjà enregistré n'en a pas ; plusieurs gestes de même rang côte à côte (les « Installer » de la mosaïque) n'en ont aucun ; pas de coche devant un bouton qui valide ;
  les boutons d'un pied de fenêtre sont à droite. Un essai ne cherche pas un bouton par sa couleur. Contrats 6.4 point 46, fait 366 ; essais `test/un-seul-bleu.test.mjs`, `labo/run-un-seul-bleu.mjs`.
- L'annuaire est dans le cadre, à la place de la liste (23/12, changement 3 du même audit) : `explorer/explorer-module.js` (`ModuleSlot`, un module à la fois) et `shell/annuaire-place.js` ; la barre des modules reste et
  sert de sortie avec Échap, donc ni titre, ni « Fermer », ni pied ; une seule rangée en haut, la même dans toutes les vues, « Ajouter » au bout ; une ligne en bas seulement quand il y a quelque chose à dire. Par-dessus
  une autre fenêtre il reste une fenêtre, avec « Retour ». Contrats 6.4 point 49, fait 374 ; essais `test/annuaire-cadre.test.mjs`, `labo/run-annuaire-cadre.mjs`.
- Une fenêtre qui crée des tables les dit en liste (23/12, demande du porteur) : une puce par table, **son nom puis son rôle**, par `ui/ask-tables.js` (`tablesAsk`), jamais des noms à la suite dans une phrase ni dans un
  titre ; ce qui n'aide pas à décider est replié sous « Détails ». Le rôle est écrit une fois : `tbl.<table>` (`i18n/i18n-tables.js`) pour une table de GFS (une table nouvelle y ajoute sa ligne, français et anglais),
  `tables.roles` du manifeste pour celle d'une app. Contrats 6.4 point 51, fait 376 ; essais `test/ask-tables.test.mjs`, `labo/run-tables-questions.mjs`.
- Un seul grisé (23/12, changement 5 du même audit) : il s'écrit dans `css/greyed.css`, nulle part ailleurs (valeurs de `.gf-greyed` du kit) ; un contrôle nouveau pose `aria-disabled="true"` et un `title` qui dit
  pourquoi, sans classe ni règle à lui ; un morceau d'un ensemble (ligne de menu, segment, icône seule) s'ajoute aux deux listes de la feuille ; le pointillé veut dire « indisponible » et rien d'autre ; jamais d'opacité sur
  un texte. Contrats 6.4 point 53, fait 378 ; essais `test/greyed.test.mjs`, `labo/run-grise.mjs`.
- Un seul écran vide (23/12, changement 6 du même audit) : une place qui n'a rien à montrer passe par `emptyState` (`ui/empty.js`) : icône, titre sans point, une phrase, un bouton **quand un geste sort de là** ; jamais
  un chemin de menus écrit. Les mesures sont celles du kit (`.gf-empty`), aucune feuille de GFS n'en refait. Une section vide dans une fenêtre pleine reste une ligne de texte. Une vue (Récents, Favoris…) n'est pas sous
  « Moi » dans le fil d'Ariane. Contrats 6.4 point 54, fait 379 ; essais `test/empty.test.mjs`, `labo/run-ecran-vide.mjs`.
- Trois tailles (23/12, changement 7 du même audit) : bouton, groupe de boutons collés, onglet et titre de section s'écrivent dans `css/controls.css`, nulle part ailleurs, avec les valeurs du kit. Un bouton : `btn` (30 px, une
  fenêtre ou à côté d'un champ), `btn sm` (26, une barre, un bandeau), `btn xs` (24, une ligne, une tuile) ; une rangée = une hauteur. Une fenêtre : `--win-s` (400), `--win-m` (480), `--win-l` (toute la place), jamais un
  nombre. Un groupe ou un titre nouveau ajoute sa classe à la liste de la feuille. Rien ne se clique sous 24 px (cible en `::before`). Contrats 6.4 point 57, fait 383 ; essais `test/tailles.test.mjs`, `labo/run-tailles.mjs`.
- Des menus courts (23/12, changement 8 du même audit) : « Nouveau » montre ce qui est prêt à créer ; les types à installer vont sous « Autres types », l'annuaire, le guide et le répertoire sous une ligne. Le menu d'une
  ligne a **un seul ordre** pour tous (ouvrir, télécharger, Atelier PDF, partager, épingler, renommer, déplacer, « Plus », corbeille) ; un geste nouveau va sous « Plus » (`underMore`, `explorer/explorer-menus.js`), et
  l'ordre se recopie dans `explorer-batch.js`. Un seul mot pour ouvrir : « Ouvrir ». Une ligne ne range jamais deux articles ou moins. Contrats 6.4 point 58, fait 386 ; essai `labo/run-menus.mjs` ; dans un autre essai
  du labo, `openLine(frame, 'more')` puis `closeMenus`.
- Des demandes d'accord courtes (23/12, changement 9 du même audit) : ce qui se crée, à quoi ça sert, ce qui ne change pas, sans défiler ; tout le reste replié sous « Détails », jamais retiré ; ce qui engage (page rechargée, qui
  pourra changer les colonnes) reste visible. Une question seule : `tablesAsk` ; dans une fenêtre qui a déjà ses boutons : `tablesPlan` (`ui/ask-tables.js`). Contrats 6.4 point 59, fait 387 ; essai `test/ask-tables.test.mjs`.
- « Réglages » a deux groupes (23/12, changement 10 du même audit) : « Pour moi », « Pour ce document », puis « À propos ». Un réglage nouveau entre dans le groupe de ceux qu'il touche ; les essais du labo nomment les lignes par `ROW`
  (`labo/reglages-gestes.mjs`). Contrats 6.4 point 60, fait 388.
- Créer un annuaire, un guide ou un répertoire : une seule fenêtre courte (23/12, changement 11 du même audit), `annuaire/create-window.js` : le nom, un choix, les tables en puces, « Réglage avancé… » à gauche, « Créer … »
  à droite, qui est l'accord (aucune deuxième question). Un objet de plus que GFS créerait passe par `createWindow`, jamais par une fenêtre à lui ; le réglage complet reste derrière « Réglage avancé… ». Contrats 6.4
  point 61, fait 391 ; essais `test/creer-court.test.mjs`, `labo/run-creer-court.mjs` ; dans un autre essai du labo, `fillShort` et `openAdvanced` (`labo/lab-gestes.mjs`).
- « Gérer les partages » (23/12) : onglets dans l'ordre d'usage, « Groupes » d'abord, « Options » en dernier ; partage pas activé = un seul écran sans onglets (`js/sharing/manage-inactive.js`). Contrats 11.7 points 13.i et 13.s, fait 390.
- Le rouge veut dire « vous avez un geste à faire » (23/12, fenêtre « Sécurité ») : ce qui revient à l'équipe d'une app est en orange, sans nombre au menu ni bouton bleu (`isYours`, `apps/security-points.js`). Contrats 2.6 point 16.
- Marque blanche (décidée le 04/12) : `?marque=0` dans l'adresse du widget retire le logo et « Grist Factory », sauf la licence, sans rien mettre à la place ; c'est la seule
  exception à « le logo reste » de la charte. GFS le lit (`controller.whiteLabel`), le donne aux sous-cadres (`frameUrl`) et chaque app l'applique elle-même (kit 0.43.0,
  `Marque`), par une consigne (`docs/etude-marque-blanche.md`). **Le nom de la suite est à un seul endroit, `kit/js/noms.js`** (décidé le 04/12 : GFS sera peut-être renommé) : un texte n'écrit jamais
  « GFS » ni « Grist Factory Suite » mais `{nom.gfs}`, `{nom.suite}`, `{nom.marque}`, `{nom.site}` (`createI18n` de GFS et `I18n.t` du kit les mettent) ; avec `marque=0` le nom de l'hôte devient « Explorateur+ »
  (« Explorer+ »). `test/marque-blanche.test.mjs` refuse un nom en dur dans les tables. Un identifiant n'est pas un nom : tables `GFS_*`, `gfs.json`, `gfs=`, clés `gfs.`, codes `GFS_*`, notes de règles d'accès.
- Avancement d'un import (décidé le 11/12, « Étapes, secondes et barre ») : la ligne d'un fichier qui part dit son étape, ses secondes (dès la troisième) et une barre ; **un pourcentage seulement quand il se
  mesure** (l'envoi d'un PDF, par `XMLHttpRequest` dans le cadre d'envoi) ; une app n'en a jamais, sa barre est indéterminée (rien d'inventé). `explorer/import-list.js` se met à jour **sur place** : ne jamais
  redessiner le panneau pour un nombre, une étape ou une seconde (un clic dont le bouton a été enfoncé avant se perd) ; contrats 6.4 point 31, fait 305 ; essai `labo/run-import-avancement.mjs`.
- Un geste sur plusieurs fichiers d'une app est un lot, pas un tour complet par fichier (décidé le 11/12, « les suppressions, ça devrait aller vite ») : chaque table lue une fois, une écriture pour le lot (`Trash.moveMany`,
  `AppFiles.trashMany`), et **jamais une table que GFS écrit relue en entier pour y écrire** (`GFS_Trash` garde la copie de chaque fichier supprimé et grossit : `OwnTable.ready(colonnes, { data: false })`, qui lit les colonnes
  dans les tables internes de Grist) ; contrats 6.4 point 34, fait 311 ; essai `labo/run-suppression-lot.mjs`. Restaurer et supprimer pour de bon en lot relisent encore tout à chaque fichier : pas encore traité.
- Fenêtres sur une seule base (titre et boutons fixes) ; saisies et confirmations par des fenêtres du widget, jamais
  `prompt()` ni `confirm()` ; le dernier menu ouvert passe au-dessus (`Layers.raise`, jetons `--z-*`).
  Un clic sur le voile d'une fenêtre ne ferme rien (charte ; seuls « Annuler », « Fermer » et Échap ferment, décidé le 09/11).
- Tout choix de colonne, de table, de modèle ou de fichier par la liste avec recherche (mots dans n'importe quel ordre,
  accents, casse et ponctuation ignorés).
- Panneau de référence : 700 × 400. Vérifier à la vraie souris et au vrai clavier, en clair et en sombre, en français et en
  anglais.
- Français et anglais dans le même lot. « modèle », jamais « template » ; pluriels par `{n|singulier|pluriel}` ; le vide
  d'une liste s'écrit « — Choisir … — ». Marque « Grist Factory ».
- Textes français de GFS : **vouvoiement partout** (décidé par le porteur le 09/11, comme les apps) : « vous », « votre », impératif
  en « -ez » ; l'anglais ne change pas. `test/i18n.test.mjs` refuse « tu », « ton », « t' » et l'impératif en « tu » ; un texte
  qui décrit un geste à la 3e personne (« Retire les règles… ») va dans la liste de ce test, avec sa raison.
- Couleurs par type dans l'explorateur seulement : document bleu, grille vert, présentation orange ; l'icône et le mot du
  type toujours ensemble. Exception décidée par le porteur le 23/12 (« une légère coloration des fichiers par type, par exemple quand on fait un `ls` ») : le journal de la console « Fichiers » (`ls`, `ls -l`) colore le nom d'un fichier de sa famille, par les mêmes jetons ; le type s'écrit toujours en mots dans `ls -l`. Seule exception, décidée par le porteur le 04/12 : la carte « Vitrine » de l'annuaire, sur option éteinte au départ
  (« une couleur par champ »), reprend les sept teintes des dossiers par leurs jetons (`annuaire/annuaire-look.js`). Même esprit, décidé le 08/12 : l'organigramme de l'annuaire (`look.org`,
  `annuaire/annuaire-org-look.js`), où la couleur (une seule teinte, par étage, par branche) reste éteinte au départ et prend les mêmes sept teintes par leurs jetons.
  Sens de lecture (décidé le 09/12) : `look.org.flow` = `down` (au départ) ou `right` ; réglage commun, écrit au clic sur « Enregistrer », valable aussi chez les responsables ;
  `annuaire/annuaire-org-flow.js` (`layoutRight`) place un niveau par colonne et garde la forme de retour de `layoutOrg`, donc traits, cartes posées et repli suivent le sens (`flow` passé à `edgePaths`, `linkPaths`).
- Liens fonctionnels de l'organigramme (décidé le 08/12, d'après l'organigramme DIESE ; `annuaire/annuaire-org-links.js`) : un lien relie une personne à une structure (colonne de noms de structures, `config.structLinks`)
  ou à une autre personne (une relation de l'onglet « Relations », `rel.link`) ; pointillés = lien fonctionnel, trait plein = appui. Rien n'est écrit sans un réglage de la personne ; la carte posée à côté
  de la structure garde son fond (un cadre en pointillés dit aussi « estompé » ailleurs : la légende, sous le dessin, jamais posée dessus, dit le trait).

## Tests et vérification

- Une seule passe ciblée juste avant chaque push : les tests de ce que le push change. La suite complète seulement à la
  demande du porteur. Lire le résumé et les échecs, pas tout le journal.
- Chaque correction a son test, qui échoue sur l'ancien code.
- Ce qui dépend de ce que Grist envoie (accès, messages, réglages, cadre reconstruit) se mesure dans un vrai Grist (labo
  grist-static), jamais contre un faux Grist écrit par nous.
- Une interface se mesure à 700 × 400 à la vraie souris (pas de `dispatchEvent`), en clair et en sombre.
- Une interface se mesure aussi sous Firefox, le navigateur du porteur (décidé le 03/11, après le trait qui barrait le
  texte de la liste) : `prototype/test/interfaces-firefox.test.mjs` ouvre l'explorateur, son menu « Réglages » et la fenêtre « Thème » dans un
  vrai Firefox sans écran ; toute nouvelle interface y ajoute ses mesures (mode d'emploi : `prototype/labo/LISEZ-MOI.md`,
  « L'interface sous Firefox »). Dans le cloud, d'abord `bash prototype/labo/installer-firefox.sh` (deux minutes) : sans
  Firefox, l'essai est sauté et ne mesure rien.
- Pas de relecture ni de vérification à plusieurs agents, même avec `ultracode` : c'est une règle de coût du porteur.

## Git et publication

- Push direct sur `main`, sans demande de fusion, par petits lots ; `git fetch origin main` juste avant (même règle que
  Publipostage+ ; le porteur peut la changer).
- Avancer la référence d'une app ou du kit, c'est un commit à part, relu (Dependabot le propose).
- Les dépôts des apps et de l'outil d'audit se lisent depuis ce projet, sans s'y modifier : un changement dans une app
  s'écrit comme une consigne (section suivante), que le projet de l'app lit lui-même.
- Seul ce projet pousse dans le dépôt de GFS (décision du porteur, 14/10) : un projet d'app y **demande** (section « Demandes
  à GFS » de son `GFS-ETAT.md`) et teste dans une copie à lui (`consignes/TESTER-AVEC-GFS.md`).
- Jamais de commit vide pour relancer une publication ; vérifier que Pages a publié et sert les fichiers.
- Les dépôts publics de l'organisation `grist-factory` ne se poussent jamais depuis le cloud : un outil d'envoi prépare le
  dépôt propre, le porteur pousse depuis sa machine.

## Les apps : consignes et état

Les dépôts servent de boîte aux lettres ; chaque côté ne lit qu'une page (mode d'emploi : `consignes/LISEZ-MOI.md`).

- **Écrire à une app** : une consigne est un fichier `consignes/<app>/NNN-sujet.md` (Quoi, Pourquoi, Fait quand) avec sa ligne
  dans l'`INDEX.md` de l'app, dans le même commit. Une consigne publiée ne change pas : un changement de fond est une nouvelle
  consigne qui remplace l'ancienne. Elle ne dit que ce que le cahier, le guide, les contrats relus ou une décision du porteur
  disent déjà ; sinon, carte de décision d'abord.
- **Se mettre à jour sur une app** : lire son `GFS-ETAT.md` (racine de son dépôt), puis le journal des commits depuis le
  « dernier commit lu » de `docs/apps.md`, jamais tout le dépôt (commandes et pièges : `docs/apps.md`). Ensuite, passer les
  consignes faites à « faite » dans l'`INDEX.md`, avancer la ligne de `docs/apps.md` et répondre aux questions par une consigne.
- **Traiter une demande d'app** (le porteur dit « demande de Publipostage+ », ou d'une autre app) : lire la section
  « Demandes à GFS » de son `GFS-ETAT.md` ; ajouter la bibliothèque à la liste de GFS et lancer l'outil (catalogue,
  empreintes, copie vendorisée) ; déclarer l'extension dans le manifeste ; avancer la référence de l'app (commit à part,
  relu) ; pousser ; répondre par une consigne. **Décidé le 04/11 (« Dès la lecture »)** : quand la demande porte sur une fonction que GFS
  propose déjà (le geste existe dans GFS, grisé jusque-là : « Lire » un PDF, par exemple), la bibliothèque ou l'extension s'ajoute dès que GFS lit
  la demande, sans attendre le « demande de… » du porteur ; une fonction nouvelle attend encore son mot.
- **Montée de version (décidé le 18/11)** : quand GFS voit qu'une bibliothèque qu'une app porte a une version plus récente (relevé des
  dernières versions, lecture de l'app), il lui pose une consigne : « avant le reste » si la version a un avis de sécurité publié,
  « sans urgence » sinon (correctif et mineure à prendre, majeure à étudier). L'app dit sa montée dans « Changements qui touchent
  GFS » ; GFS réécrit alors sa copie. Une bibliothèque que GFS sert lui-même pour une extension se monte par GFS (Dependabot) : l'app
  n'a de consigne que si l'adresse de son CDN change (sa politique de sécurité nomme l'adresse exacte).
- On ne pousse jamais dans le dépôt d'une app.

## Travailler avec le porteur

- En français, en le tutoyant. Il parle à un seul Claude : ne jamais parler de coordinateur, de fil ni de session.
- Ce qui dépasse sa demande se propose sur une carte de décision (une question par carte, deux à quatre options, une
  conseillée), écrite avec ce qu'il verra dans son document, pas avec des noms d'écrans ou de fichiers. Rien n'est codé
  avant son choix. Son « oui » à une étude n'est pas un go pour coder.
- Une question produit qui n'est pas encore utile attend le moment où on l'implémente ; si les deux réponses ne changent pas
  l'architecture, prendre la plus prudente et le dire en une ligne.
- Un récapitulatif sépare les défauts (avec leur impact) des vraies nouveautés, en mots simples, sans codes.
