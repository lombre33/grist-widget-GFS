# Choisir plusieurs fichiers dans l'explorateur : Ctrl+clic, Maj+clic, rectangle tiré à la souris

**Étude du 08/12/2026. Lot 1 (choisir et ranger) codé le même jour, lot 2 (le rectangle, depuis une marge de 18 px à droite des lignes) le 09/12, sur les choix du porteur : voir contrats
6.4 point 20 et faits vérifiés 269 ; le lot 3 (Atelier PDF sur plusieurs PDF : ils s'assemblent en une ligne) est codé le 09/12 : contrats 6.4 point 28 et faits vérifiés 289.** Demande du porteur : le projet Publipostage+ va faire remonter le même souhait (Ctrl+clic et Maj+clic pour gérer
plusieurs fichiers dans l'explorateur) ; le porteur y ajoute la sélection par un rectangle tiré à la souris. Sa demande à Publipostage+ n'est pas encore
lue : cette étude part de la phrase du porteur et sera relue contre elle à son arrivée.

## 1. Ce que l'explorateur fait aujourd'hui (lu le 08/12)

- **Une seule ligne est choisie à la fois** (`state.sel`, une clé). Tout s'en sert : la barre d'information du pied, « Ouvrir », « Atelier PDF », le menu
  de la ligne, le clavier (`explorer-keyboard.js`), la corbeille, le presse-papiers. Les flèches déplacent ce choix.
- **Tous les gestes visent un fichier** : corbeille (`Removal.trash(key)`), couper, copier, dupliquer (`Clipboard.take(key)`), glisser-déposer
  (`Dragging`, une clé tenue), épingler, restaurer. Aucun n'a de forme « plusieurs ». Exceptions déjà en lot : vider la corbeille, et l'écriture du
  rangement (`Filing.#write` reçoit une liste de lignes).
- **Ctrl+clic est déjà pris** : depuis le 04/12 il ouvre la ligne dans un onglet du navigateur (contrats 6.4 point 18, faits vérifiés 249 : « le Ctrl+clic
  est libre dans l'explorateur, pas de sélection multiple » était la raison). Maj+clic « garde son sens » (rien ne s'ouvre).
- **Toute la ligne se glisse** (`draggable`) : appuyer n'importe où sur une ligne et tirer déplace le fichier.
- Libres : Maj+flèches, Ctrl+A. Échap vide la recherche, puis ferme l'explorateur. Aucune case à cocher.

## 2. Mesuré (Firefox 161 sans écran, vraie souris, le vrai explorateur de la page d'essai, 700 × 400)

- Ctrl+clic et Maj+clic arrivent au `click` avec leur touche tenue ; aucun texte n'est surligné par un Maj+clic (les lignes sont `user-select: none`).
- Tenir une ligne et tirer de 60 px lance le glissement du fichier (`dragstart`) et **coupe les événements de la souris** (2 mouvements vus, ni `mouseup` ni
  `click`) : un rectangle ne peut pas partir d'une ligne telle qu'elle est.
- **Trois façons d'empêcher ce glissement quand on appuie hors du nom** (`preventDefault` sur `mousedown`, sur `dragstart`, ou `draggable = false` posé à
  l'appui) : dans les trois, la souris continue (9 à 10 mouvements, `mouseup`). Un rectangle est donc faisable, sans toucher à ce qui se passe au nom.
- **Aucun vide dans la liste à 700 × 400** : onze lignes de 28 px = 334 px pour 258 px visibles. Un rectangle qui ne partirait que « du vide » ne
  partirait presque jamais. La colonne du nom fait 156 px sur 528 : le reste de la ligne (type, poids, date, par) est libre pour le démarrer.
- Pas mesuré : Chromium, Safari, Mac (**sur Mac, Ctrl+clic ouvre le menu : le geste est ⌘+clic**, que GFS lit déjà comme Ctrl), le toucher, un vrai Grist,
  la liste de plus de 200 lignes (fenêtrée : les lignes hors écran n'existent pas dans la page).

## 3. Proposition (ce que la personne verrait ; maquette : `01-ctrl-clic-*.png`, `02-rectangle-*.png`)

- **Choisir** : Ctrl/⌘+clic ajoute ou retire une ligne ; Maj+clic choisit de la dernière ligne cliquée à celle-ci ; Ctrl+Maj+clic ajoute cette plage ;
  Maj+↑ ↓ l'étend ; Ctrl+A choisit tout ce que la liste montre ; un clic simple revient à une ligne ; Échap vide le choix (la fermeture n'arrive qu'à
  l'Échap suivant). Un fichier masqué par la recherche ou le filtre sort du choix.
- **Rectangle** : on appuie dans le vide, ou sur une ligne hors de son icône et de son nom, et on tire ; les lignes touchées s'éclairent pendant le
  tirage ; Ctrl tenu ajoute au choix ; la liste défile quand on touche son bord. Le nom et l'icône continuent de glisser le fichier. En vignettes, le
  rectangle part de l'espace entre les vignettes.
- **Le pied de fenêtre** dit « 4 éléments choisis · 6,1 Mo » (le poids que GFS sait déjà additionner). « Ouvrir » est grisé, un clic dit « Choisissez un
  seul fichier pour l'ouvrir ».
- **Ce que la sélection sait faire** (si le geste vaut pour toutes les lignes choisies ; sinon grisé, avec la phrase, jamais masqué) :
  mettre à la corbeille (Suppr), couper-coller et glisser-déposer (une pastille « 4 » suit le pointeur), copier-coller et Ctrl+D, épingler en favori,
  restaurer et supprimer pour de bon (la fenêtre d'accord liste ce qui part). Grisés pour plusieurs : Ouvrir, Renommer, Partager, Lier dans un espace,
  Créer un raccourci, Surveiller, « Aller au fichier d'origine ». (« Atelier PDF (n) » est actif depuis le lot 3 : il assemble les PDF du choix.)
- **Un lot ne s'arrête pas au premier refus** : un fichier que seule son app sait fermer (Form+, contrats 2.4 `appel`) reste en place et la phrase de fin le
  dit (« 3 fichiers sont à la corbeille ; 1 attend l'app »).
- **Un seul Ctrl+Z défait tout le geste.** La pile d'annulation (`undo-stack.js`) n'a que des gestes d'un fichier : il faut lui apprendre le geste groupé.
- **Pendant le choix d'un fichier pour une app** : une seule ligne, Ctrl+clic et Maj+clic ne choisissent pas plus (la phrase le dit).

## 4. Ce qui est délicat

- **`explorer.js` est à la limite** (≈ 596 lignes de code pour 600 permises) : rien ne s'y ajoute. Le modèle du choix (ensemble de clés, plage, rectangle
  contre rangées), le rectangle et les gestes en lot vont dans des modules neufs (`explorer-selection.js`, `explorer-lasso.js`, `explorer-batch.js`).
- **`state.sel` a une vingtaine de lecteurs** (menus, clavier, barre, Atelier PDF). On le garde comme « la ligne active » (celle du clavier) et on y
  ajoute l'ensemble des lignes choisies : rien ne casse pour un choix d'une ligne.
- **La corbeille écrit fichier par fichier** (une écriture par app) : 20 fichiers = 20 écritures, même si les lignes quittent la liste tout de suite ;
  le rangement (déplacer, épingler) s'écrit en une seule liste.
- **Le dépôt d'un glissement ne se joue pas dans Firefox sans écran** (ni `drop` ni `dragend`, `test/firefox.mjs`) : le glisser en lot se mesure dans un
  vrai Grist sous Chromium, comme celui d'une ligne.
- La liste fenêtrée (plus de 200 lignes) : plage et rectangle se calculent sur les index et la hauteur fixe des lignes, jamais sur ce que la page a construit.

## 5. Découpage proposé

1. **Choisir et ranger** : Ctrl/⌘+clic, Maj+clic, Maj+flèches, Ctrl+A, Échap, le pied de fenêtre, corbeille, déplacer (couper-coller et glisser), copier,
   dupliquer, épingler, restaurer, supprimer pour de bon, un seul Ctrl+Z.
2. **Le rectangle** à la souris.
3. **Atelier PDF sur plusieurs PDF** (les assembler), si le porteur le veut.

Partager plusieurs fichiers d'un coup reste hors de ce chantier : c'est un sujet de droits (Sync+), pas de sélection.

## 6. Cartes posées au porteur (08/12) : réponses

Réponses du porteur le 08/12 : **« Ctrl+clic choisit »** (l'onglet reste au clic molette, à Ctrl+Entrée et au menu) ; le rectangle **« seulement dans le vide »** (pas l'option
conseillée : à 700 × 400 une liste pleine n'a aucun vide, il faudra donc proposer une bande réservée sur une carte avant le lot 2) ; **« Ranger, plus Atelier PDF »** ; puis
**« Oui, lot 1 maintenant »**. Les trois cartes d'origine :

1. Ctrl+clic : choisir (conseillé : onglet au clic molette, Ctrl+Entrée et au menu) ou rester « onglet ».
2. Le rectangle part-il d'une ligne, hors du nom (conseillé), ou seulement du vide ?
3. Ce que la sélection sait faire d'abord : ranger seulement (conseillé), ou ranger plus l'Atelier PDF sur plusieurs PDF.
