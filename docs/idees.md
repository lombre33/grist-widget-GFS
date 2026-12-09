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

## Ajouter une idée

Une section de plus dans ce fichier : la date, qui l'a donnée, ce qu'elle demande en une phrase, ce que GFS a déjà, les limites
connues, l'avis donné. Pas de code, pas de table créée. Quand l'idée devient une étude, elle prend son fichier
`docs/etude-<sujet>.md` et sa ligne ici renvoie vers lui ; quand elle devient du code, elle entre dans `docs/contrats.md` et le tableau
dit « livrée ».
