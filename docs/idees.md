# Idées de nouvelles fonctions

Le coin du dépôt où l'on note les idées de nouvelles fonctions que le porteur donne, avant toute étude ou tout code. Une idée notée
n'est **ni une décision ni un go** : rien n'est codé tant qu'Antoine n'a pas choisi sur une carte de décision (`CLAUDE.md`, « Travailler
avec le porteur »). Une étude plus longue vit dans son propre fichier (`docs/etude-<sujet>.md`) ; ici, une fiche courte par idée, avec ce
que GFS a déjà, les limites connues, l'avis donné et la suite possible.

| # | Idée | Donnée le | État |
|---|---|---|---|
| 1 | Un chat dans GFS | 01/12/2026 | avis donné, rien d'étudié en détail, rien codé |
| 2 | Une app d'archivage, type Archifiltre et ReSIP | 01/12/2026 | notée, rien lancé |
| 3 | Un tableau blanc, façon Miro | 01/12/2026 | notée, rien lancé |
| 4 | Le menu « Nouveau » au clic droit dans une zone vide de l'explorateur | 02/12/2026 | **livrée le 03/12/2026** (go du porteur) |
| 5 | Des listes de diffusion dans l'annuaire (formats d'adresses, listes sur mesure) | 08/12/2026 | étude et maquette rendues, trois cartes posées, rien codé |
| 6 | Choisir plusieurs fichiers dans l'explorateur (Ctrl+clic, Maj+clic, rectangle tiré à la souris) | 08/12/2026 | lots 1 et 2 livrés (choisir, ranger, rectangle depuis la marge ; contrats 6.4 point 20) ; Atelier PDF sur plusieurs PDF (lot 3) à suivre |
| 7 | Les badges (modèles de Publipostage+) rattachés à l'annuaire : les imprimer depuis l'annuaire, et un modèle comme « carte » par défaut | 10/12/2026 | notée, rien étudié, rien codé |
| 8 | La liste des fonctions d'un GFS autonome : économie de jetons d'un seul MCP, e-mail et visio (benchmark à faire) | 10/12/2026 | notée, rien étudié, rien codé |
| 9 | Importer des vidéos et du son (mp4, m4a) dans le drive de GFS, avec un lecteur intégré simple | 10/12/2026 | notée, rien étudié, rien codé |

## 1. Un chat dans GFS

**Demande d'Antoine, le 01/12/2026 :** un chat dans GFS. Avis donné le même jour, sans étude détaillée.

**C'est faisable, en prolongeant les notifications** (contrats 11.18). Trois morceaux existent déjà :

- **Une table de messages dans le document**, sur le modèle de `GFS_Notifications` : GFS écrit déjà des lignes dans une table du
  document, relues avec la liste de l'explorateur, et la cloche les annonce.
- **Les tags d'annuaire** : citer une personne (`@[Nom](adresse)`) l'annonce déjà dans la cloche, même si elle ne suit pas le fichier.
- **Une discussion rattachée à un fichier ou à un dossier** : « Suivre » un fichier et les commentaires d'une app lus par GFS
  (`commentaires` du manifeste, rattachés à l'`id` du fichier) posent déjà la même idée : un fil par fichier, annoncé à ceux qui le suivent.

**Limites, à dire d'emblée :**

- **Pas de temps réel.** GFS relit le document à intervalles (quelques secondes pour la liste, au plus quinze pour les commentaires) :
  un message arrive en une quinzaine de secondes environ, et seulement chez une personne qui a GFS ouvert. Rien ne tourne document fermé,
  et GFS n'envoie aucun e-mail (le bouton « Prévenir par e-mail » ouvre seulement le courrier de la personne).
- **Chaque message alourdit le document** : c'est une ligne de plus, qui compte dans le poids que GFS surveille. Un chat très bavard
  demanderait une durée de garde ou un archivage des vieux fils (à étudier, pas décidé).
- **Les droits de Grist s'appliquent.** Une personne en lecture seule ne peut rien écrire dans le document (Grist refuse, mesuré le 25/11 pour
  les notifications) : elle lirait le fil sans pouvoir répondre. Et l'auteur d'une ligne écrite à l'intention d'un autre se forge, sauf règle
  d'accès qui compare l'auteur à la personne connectée : à écrire et à mesurer dans un vrai Grist avant tout code.

**Avis donné : un fil de discussion par fichier ou par dossier vaut le coup** (il vit avec le fichier, là où sont déjà les droits, le suivi
et la cloche) ; **une messagerie générale, non** : elle concurrencerait Tchap et les messageries déjà en place, sans rien de ce qui fait
l'intérêt de GFS.

**Suite possible**, seulement quand Antoine veut avancer, sur une carte de décision : une étude courte (forme de la table, règle d'accès qui
vérifie l'auteur, plafond de poids, annonce dans la cloche), mesurée dans un vrai Grist à plusieurs comptes (labo).

## 2. Une app d'archivage, type Archifiltre et ReSIP

**Idée donnée par Antoine le 01/12/2026.** Rien n'est étudié ni lancé.

Le repère : Archifiltre et ReSIP sont deux outils libres de la sphère publique pour préparer l'archivage (Archifiltre aide à explorer, trier
et nettoyer une arborescence de fichiers avant de l'archiver ; ReSIP prépare des paquets de versement pour un système d'archivage
électronique). Cette description est de mémoire : **à relire sur leurs sites au moment d'une étude**, avec leurs licences.

Ce qu'on peut déjà dire, sans étude :

- Ce serait **une app de la suite** (un dépôt public complet, qui tourne seule, référencé par GFS), pas une fonction de GFS : ses fichiers
  apparaîtraient dans l'explorateur comme ceux des autres apps, et elle parlerait aux autres par la donnée et par les contrats.
- GFS a déjà de quoi lui servir de point de départ : l'explorateur (dossiers, corbeille, poids de chaque fichier), l'annuaire (les
  structures et les personnes) et le partage.

À trancher à l'étude, pas avant : **ce qu'on archive** (des documents et des pièces jointes d'un Grist, ou des fichiers de l'ordinateur) ;
**le format de sortie** (un paquet de versement ou un simple export) ; **la licence** (GPL 3.0 pour la suite : le code d'un tiers garde
sa licence et ne se reprend qu'après vérification, « repris, jamais copié »).

## 3. Un tableau blanc, façon Miro

**Idée notée le 01/12/2026**, rien d'autre : ni étude, ni carte, ni code. À préciser avec Antoine quand elle devient utile (ce qu'on y
poserait, qui le voit, où il vit dans le document).

## 4. Le menu « Nouveau » au clic droit dans une zone vide de l'explorateur

**Idée donnée par Antoine le 02/12/2026 :** faire apparaître le menu « Nouveau » par un clic droit dans une zone vide de l'explorateur
(ailleurs que sur un fichier ou un dossier), pour gagner du temps. Rien n'est étudié ni codé.

Ce que le code faisait avant (lu le 02/12/2026) :

- **Le clic droit dans le vide n'avait pas de menu de GFS.** Le clic droit sur une ligne ouvre le menu de la ligne ; sur le vide, `#onContext`
  (`prototype/js/explorer/explorer.js`) s'arrêtait sans rien faire, et c'était le menu du navigateur qui s'affichait.
- **Le menu « Nouveau » existait déjà** : dossier, un fichier par type d'app, « Depuis un modèle… », « Importer ». Il s'ouvrait sous le bouton
  « Nouveau » de la barre, auquel `openMenu` (`js/ui/menu.js`) l'accroche.

**Livrée le 03/12/2026** (« oui stp » du porteur ; contrats 6.4, point 11 ; faits vérifiés 239) : un clic droit dans le vide de la liste ouvre
le même menu « Nouveau », **sous le pointeur**, au dossier ouvert. Ce qui a été pris sans carte, au plus prudent :

- **Le vide** : la zone de la liste, hors d'une ligne, d'un titre de colonne, d'un bouton et de la barre de défilement (sous les dernières
  lignes, entre les vignettes, la phrase d'une liste vide). Le volet des dossiers et les titres de colonne gardent le menu du navigateur.
- **Corbeille et « Partagés avec moi »** : le même menu que le bouton, qui y est ouvert aussi. **Pendant le choix d'un fichier pour une app** :
  grisé, la phrase du bouton s'affiche, aucun menu.
- **Au clavier** : Maj+F10 ou la touche Menu dans une liste vide ouvre aussi le menu (Chromium donne un point dans la liste).
- **Le code** : `js/explorer/explorer-context.js` (« est-ce du vide ? »), `newItems` dans `js/explorer/explorer-menus.js` (les articles, communs au
  bouton et au clic droit), l'option `point` d'`openMenu`. Essais : `test/explorer-context.test.mjs`, `labo/run-nouveau-clic-droit.mjs`.

**Pas fait, à proposer sur une carte si le porteur le veut** : d'autres articles dans ce menu du vide (« Coller », « Actualiser »…), un menu
au clic droit sur le volet des dossiers (« Nouveau dossier ici »), le menu du vide dans les autres fenêtres de GFS.

## 5. Des listes de diffusion dans l'annuaire

**Idée donnée par Antoine le 08/12/2026 :** que l'annuaire serve à gérer des listes de diffusion : afficher vite l'adresse e-mail de toutes les
personnes d'une liste dans plusieurs formats (une par ligne, avec séparateur, CSV…), et créer des listes sur mesure en reprenant la hiérarchie
ou les tags, chaque ligne reliée à un poste ou à une personne. L'envoi d'e-mails reste en pause : il s'agit de listes et d'export, pas d'envoi.

Ce que le code a déjà (lu le 08/12/2026) :

- **La fenêtre « Écrire »** (`prototype/js/annuaire/annuaire-mail.js`, `annuaire-mail-window.js`) : les adresses des personnes **affichées** (nœud, recherche
  et filtres), la jauge du lien « mailto: » (1 800 caractères), copier toutes les adresses, des messages de 40 adresses, un seul message, CSV.
  **Rien ne s'enregistre** : fermer la fenêtre, c'est perdre la sélection.
- **La définition d'un annuaire** vit dans la colonne `Config` (JSON) d'une ligne de `GFS_Directories` : des clés additives, une clé inconnue est
  perdue à la réécriture par une version plus ancienne (`annuaire-config.js`, `readConfig`).
- **Les groupes de l'organigramme** (`GFS_Groups`) servent aux droits de Grist : autre usage, plus lourd, à ne pas réutiliser ici.
- **« Ma présence »** masque des fiches aux non-administrateurs : elles sortent des listes qu'ils voient.

**Proposé, sur une maquette de sept écrans (rien codé) :** la fenêtre devient « Listes de diffusion » (« Personnes affichées » = l'existant, puis les
listes enregistrées) ; formats : une par ligne, séparateur au choix, avec les noms (« Nom <adresse> »), tableau à coller, CSV à colonnes au choix ;
une liste = des lignes structure, tag, poste (suit celui qui l'occupe) ou personne (reste), plus « sauf » ; un poste vacant ou une personne sans
adresse reste visible, en gris, avec un bouton. Trois cartes posées au porteur : comment une liste désigne ses personnes, qui crée et qui voit,
par quoi commencer. Mémoire du projet : `annuaire-listes-diffusion-etude-08-12`.

## 6. Choisir plusieurs fichiers dans l'explorateur

**Demande d'Antoine, le 08/12/2026**, avec la même demande qui remonte de Publipostage+ (pas encore lue) : Ctrl+clic et Maj+clic pour gérer plusieurs
fichiers dans l'explorateur, et le choix par un rectangle tiré à la souris. Étude : `docs/etude-selection-multiple.md`.

Ce que GFS a déjà : une seule ligne choisie à la fois, des gestes qui visent un fichier chacun, et un **Ctrl+clic déjà pris** depuis le 04/12 (ouvrir dans
un onglet du navigateur). Mesuré sous Firefox : Ctrl+clic et Maj+clic arrivent bien ; une ligne tirée lance le glissement du fichier, donc le rectangle doit
démarrer hors du nom ; à 700 × 400, la liste ne laisse aucun vide. Proposé : choisir (Ctrl/⌘+clic, Maj+clic, Maj+flèches, Ctrl+A), ranger en lot (corbeille,
déplacer, copier, épingler, restaurer) avec un seul Ctrl+Z, puis le rectangle, puis l'Atelier PDF sur plusieurs PDF. **Choisi par le porteur le 08/12 et livré : le lot 1** (choisir et
ranger ; Ctrl+clic choisit, l'onglet reste au clic molette, à Ctrl+Entrée et au menu). Le rectangle « seulement dans le vide » est livré le 09/12 (marge vide de 18 px à droite des lignes, choisie par le porteur) ; reste l'Atelier PDF
sur plusieurs PDF.

## 7. Les badges (modèles de Publipostage+) rattachés à l'annuaire

**Idée donnée par Antoine le 10/12/2026 :** rattacher les badges, qui sont des modèles de Publipostage+, à l'annuaire, pour deux gestes : **imprimer les
badges en publipostage depuis l'annuaire** relié à Publipostage+, et **laisser la personne désigner un modèle de Publipostage+ comme la « carte » de l'annuaire**,
celle qui s'affiche par défaut dans la liste. Rien n'est étudié ni codé.

Ce que GFS a déjà (lu le 10/12/2026) :

- **Un annuaire est une ligne de `GFS_Directories`** qui désigne une table du document (les personnes, les lieux) ; sa définition est le JSON de la
  colonne `Config`, en clés additives (`js/annuaire/annuaire-config.js` ; contrats 11.22 pour un annuaire dont la table est celle des lieux).
- **La carte d'aujourd'hui est dessinée par GFS** : deux styles, « Classique » et « Vitrine », réglés par `look` (`js/annuaire/annuaire-look.js`), avec les champs
  qui s'écrivent sur la carte. **La photo et le logo sont des pièces jointes de Grist** (contrats 11.15) : de quoi remplir un badge.
- **Les personnes « affichées »** (un nœud de l'organigramme, une recherche, des filtres) alimentent déjà la fenêtre « Écrire » et les listes de diffusion
  (contrats 11.24) : le même choix peut dire quelles personnes reçoivent un badge.
- **GFS sait déjà faire fabriquer un PNG ou un PDF par Publipostage+ pour une autre app** (`fabriquer`, contrats 5.4 point 20, kit 0.45.0, demande de Calendar+, livré
  le 04/12, faits vérifiés 255, à rejouer avec les vraies apps) : l'app qui fabrique tourne cachée, la personne ne quitte pas l'app où elle est.
- **Choisir une personne et poser une Référence vers l'annuaire** : une app le fait par `choisirPersonne` et `annuaires` (contrats 5.4 points 16 et 17).
  C'est le sens « app vers annuaire » ; le sens « annuaire vers app » (des lignes envoyées à un modèle) n'existe pas encore.

Limites et questions, à dire d'emblée :

- **Aucun geste de GFS ne demande aujourd'hui un fichier à Publipostage+.** `fabriquer` est un appel d'app à app ; l'annuaire est un module de GFS. Il
  faudrait une demande de GFS à Publipostage+ (« ces personnes, ce modèle, un PDF »), donc un point de contrat et **une consigne à l'app** (GFS ne pousse jamais
  dans une app), sur carte de décision d'abord. L'échange reste par la donnée et par un contrat écrit, jamais par le code d'une app dans une autre.
- **Un modèle comme carte de la liste est le point dur.** Une liste de centaines de personnes ne peut pas faire tourner l'app une fois par carte (un seul
  sous-cadre caché à la fois, et « pas de calcul dans le widget »). Pistes à mesurer : l'image de chaque carte fabriquée une fois et gardée (elle pèse dans le
  document) ; ou le modèle comme carte de la **fiche** d'une personne seulement, pas de la liste.
- **Sans Publipostage+, la fonction est grisée, jamais cachée**, avec la phrase qui dit comment passer à GFS (changer l'adresse dans le champ du panneau de droite
  de Grist).
- **Les droits** : les badges suivent les personnes que la personne voit (« Ma présence » masque des fiches aux non-administrateurs) et les droits de Grist sur les
  pièces jointes de la photo.
- **À demander à Antoine** : un badge par page au format d'une carte, ou plusieurs par feuille (une planche) ; avec quels champs ; une photo obligatoire ou non.

**Suite possible**, seulement quand Antoine veut avancer, sur une carte de décision : commencer par **l'impression** (un geste, `fabriquer` existe déjà) et laisser
« le modèle comme carte par défaut » pour après, une fois mesuré ce que coûte une carte fabriquée. Une étude courte dirait la forme de la demande de GFS à
Publipostage+, le format d'un badge et le coût dans un vrai Grist (labo).

## 8. La liste des fonctions d'un GFS autonome

**Demande d'Antoine, le 10/12/2026 :** dresser **la liste des fonctions liées directement à l'idée d'un GFS autonome** (hors d'une vue de Grist), avec deux
questions à regarder : **les jetons**, et **l'e-mail et la visio**. Rien n'est étudié ni codé ; cette fiche pose les questions et renvoie vers ce qui existe.

Ce qui existe déjà :

- **L'étude du 03/12/2026, « GFS hors de Grist »** (rien codé dans GFS, dans les fichiers du projet : banc `gfs-autonome/banc/` ; mémoire du projet
  `gfs-hors-de-grist-etude-03-12`). L'idée avait été écartée avant (`docs/etude-anupress.md`, point 6) ; le porteur l'a reprise pour une **étude seulement**.
  Mesuré dans un vrai Grist 1.7.19 : la vraie page de GFS et la vraie Publipostage+ tournent dans une page hôte de quelques dizaines de lignes (REST à la place de
  l'API des widgets), mais **Grist refuse tout identifiant venu d'un autre nom d'hôte** : GFS autonome ne peut pas vivre sur GitHub Pages ni contre le Grist d'une
  instance qu'on ne tient pas, il faut le servir **à la même adresse que Grist, sur un Grist hébergé par nous**. Pas mesuré : Firefox, HTTPS et domaine, droits
  lecteur et éditeur, charge. Une estimation des abonnés à 15 € par place est dans les mêmes fichiers (04/12).
- **L'étude e-mails, en pause depuis le 18/11** (« le courrier est une ligne » : une table `GFS_Courrier`, un relais, un accusé ; citée dans `docs/etude-anupress.md`,
  point 2 ; mémoire du projet `envoi-courriel-etude-13-11` et `courrier-sans-serveur-13-11`). Elle est partie d'une contrainte qui **tomberait dans un GFS
  autonome** : le porteur n'a pas de serveur à lui, alors qu'un GFS autonome en aurait un. À reprendre, pas à refaire.

**Brouillon de la liste, à compléter avec Antoine** (rien n'est décidé) :

1. **Ce que Grist donne aujourd'hui à GFS et qu'il faudrait reprendre dehors** : la connexion et l'identité, le jeton de document, les droits (règles d'accès de Grist),
   les documents comme stockage. Mesuré le 03/12 : le jeton de document ne vient pas d'une route REST mais de la connexion WebSocket interne de Grist.
2. **Hébergement et exploitation** : un Grist et GFS à la même adresse, les sauvegardes, les mises à jour, la sortie de ses données.
3. **Comptes, invitations, essai, facturation** (les estimations d'abonnés sont à reprendre avec ce que GFS offre vraiment).
4. **Ce qui est trop pauvre dans un widget et deviendrait possible** : des notifications hors ouverture (aujourd'hui, pas de temps réel : la cloche relit à quelques
   secondes d'intervalle et seulement chez qui a GFS ouvert), l'envoi d'e-mails, la visio, le chat (idée 1), la recherche sur toute l'instance.
5. **Les idées déjà notées qui y gagnent ou y perdent** : le chat (1), l'archivage (2), le tableau blanc (3), la vidéo et le son (9).

**Question des jetons : une macro-app avec un seul MCP, ou plusieurs apps ayant chacune leurs données et leur MCP ?** Rien n'est mesuré ; ce qui suit est une
hypothèse à vérifier, pas un avis. Le coût se partage en deux : (a) **les définitions d'outils** que le modèle charge à chaque conversation (autant de
descriptions que d'outils, pour chaque serveur MCP branché) ; (b) **les données que les appels rendent**. Un seul MCP aide si GFS offre **peu d'outils génériques
sur un seul catalogue** de tables et de fichiers (le courtier filtre déjà d'après le manifeste `gfs.json` de chaque app : tables lues, tables écrites, clés de
réglages) ; il n'aide pas en soi s'il remet à plat tous les outils de toutes les apps. Le chargement à la demande des définitions d'outils, quand le client le
fait, réduit (a) dans les deux montages. **Pour trancher** : un banc de cinq tâches réelles (publipostage depuis l'annuaire, retrouver un fichier, poser un
événement…) joué dans les deux montages, avec les jetons comptés en entrée et en sortie. Le dépôt ne parle d'aucun MCP aujourd'hui.

**E-mail et visio : un benchmark des solutions publiques est à faire**, avant de choisir entre intégrer, relier et ne rien faire. Axes à relever pour chaque
solution : licence (la suite est en GPL 3.0 : le code d'un tiers garde sa licence et se reprend après vérification), hébergement par nous ou service
tiers, intégration possible dans une page (cadre isolé, API, adresse à lier) et ce que cela demande à la politique de sécurité de GFS (`frame-src`,
`connect-src` : toute adresse ajoutée l'est consciemment), données et pays d'hébergement (le public visé est la sphère publique), coût par place. Pistes
à examiner, **citées de mémoire et à relire sur leurs sites au moment du benchmark** : pour la visio, les offres libres auto-hébergeables (Jitsi, BigBlueButton,
LiveKit et ce qui s'en sert) et celles que propose La Suite numérique ; pour la messagerie, un serveur de courrier libre avec son interface web, ou l'envoi
seul par un service d'envoi ; **le lien le plus léger** (un bouton qui ouvre la visio ou le courrier de la personne, comme « Prévenir par e-mail » ouvre déjà
son courrier) est à mettre dans le benchmark comme point de comparaison.

**Suite possible**, seulement quand Antoine veut avancer, sur une carte de décision : trois études courtes et séparées, **la liste des fonctions** (avec lui),
**le banc de jetons**, **le benchmark e-mail et visio**.

## 9. Importer des vidéos et du son dans le drive de GFS

**Demande d'Antoine, le 10/12/2026 :** un outil pour importer des **vidéos et du son (mp4, m4a)** dans le drive de GFS, avec **un lecteur intégré simple**. Rien
n'est étudié ni codé. À ne pas confondre avec `docs/etude-lecteur-video.md` : celle-ci pose les lecteurs YouTube et Vimeo pour Slides+, elle ne lit aucun fichier.

Ce que GFS a déjà (lu le 10/12/2026) :

- **L'import** : un fichier de l'ordinateur entre dans la liste d'import (un à la fois, contrats 5.4) ; **un PDF est gardé par GFS** (`GFS_Fichiers`, une ligne plus la
  pièce jointe de Grist, contrats 6.6) et « Lire » l'ouvre dans l'app du catalogue qui lit ce type. Un mp4 ou un m4a n'a aujourd'hui **aucun destinataire** : il tombe
  dans le cas « un format que personne ne reçoit », avec sa phrase et son bouton (jamais d'impasse).
- **Les pièces jointes de Grist se lisent et se téléchargent** (dossier « Pièces jointes de Grist », `js/explorer/pj-folder.js` ; téléchargement par la page de
  transfert, `prototype/transfer/`, qui porte sa propre politique de sécurité).
- **Le poids est surveillé** (alerte au-delà de 12 Go sur une instance de La Suite numérique, 15 Go pour toute la suite ; contrats 6.6).
- **Un lecteur posé par GFS existe** pour YouTube et Vimeo (contrats 5.2 point 11) : un repère pour l'endroit, le clavier et le panneau de 700 × 400, pas pour la lecture d'un fichier.

Limites, à dire d'emblée :

- **Le poids.** Un mp4 passe vite les centaines de mégaoctets. Gardé en pièce jointe, il pèse dans le document, dans le poids surveillé, et **les anciennes
  versions d'une pièce jointe restent** (mesuré le 25/11 sur un contenu remplacé). La taille maximale d'une pièce jointe d'une instance n'est pas relevée dans le
  dépôt : **à mesurer** sur `docs.getgrist.com` et sur l'instance de la DINUM (où le dépôt d'une pièce a répondu en erreur 500 le 09/12 : mémoire du projet
  `pj-erreur-500-dinum-09-12`).
- **Le partage entre documents s'arrête à 25 Mo** (contrats 6.6 : « Un fichier de plus de 25 Mo ne part pas », dit avant l'envoi) : la plupart des vidéos ne
  se partageraient pas par « Partager > Dans un autre document ».
- **La politique de sécurité de la page de GFS ne laisse lire aucun média** : `default-src 'none'`, sans `media-src`, donc un `<video>` ou un `<audio>` posé dans la page
  est refusé, même sur une adresse `blob:`. Deux voies : un **cadre isolé de GFS** avec sa propre politique, comme la page d'envoi (la page de GFS ne change pas), ou
  une ligne `media-src` de plus (une décision consciente, sur carte).
- **Lire sans tout télécharger n'est pas mesuré** : Grist rend la pièce jointe entière ; une longue vidéo attendrait son téléchargement, et le saut dans la vidéo
  dépend de la lecture par morceaux. À mesurer, sous Firefox aussi.
- **Les codecs ne sont pas ceux d'un nom de fichier.** « mp4 » et « m4a » sont des conteneurs : les plus courants (H.264 et AAC) passent partout, d'autres (H.265, par
  exemple) non. GFS ne convertit rien (« pas de calcul dans le widget ») : un fichier que le navigateur ne lit pas se **télécharge**, avec la phrase qui le dit.
- **Un lecteur simple** : lecture, pause, position, volume, plein écran si Grist le laisse (le cadre de GFS n'a pas `fullscreen` : mesuré le 06/11, faits vérifiés 50). Ni
  montage, ni enregistrement, ni sous-titres.

**Suite possible**, seulement quand Antoine veut avancer, sur une carte de décision : une étude courte et mesurée dans un vrai Grist (plus grosse pièce jointe acceptée,
lecture d'un mp4 de quelques dizaines de mégaoctets depuis un cadre isolé, Firefox, panneau de 700 × 400), qui dirait **un plafond de poids dit avant l'import** et la forme
du lecteur (fenêtre de GFS, comme l'aperçu, ou app du catalogue, comme pour les PDF). Avis sans étude : jouable pour des fichiers courts (une voix, un extrait de réunion) ;
un « drive de vidéos » se heurterait au poids avant de se heurter à la technique.

## Ajouter une idée

Une section de plus dans ce fichier : la date, qui l'a donnée, ce qu'elle demande en une phrase, ce que GFS a déjà, les limites
connues, l'avis donné. Pas de code, pas de table créée. Quand l'idée devient une étude, elle prend son fichier
`docs/etude-<sujet>.md` et sa ligne ici renvoie vers lui ; quand elle devient du code, elle entre dans `docs/contrats.md` et le tableau
dit « livrée ».
