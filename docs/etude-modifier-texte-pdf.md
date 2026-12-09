# Modifier le texte déjà écrit dans un PDF (Atelier PDF)

**Étude du 08/12/2026. Suite : le lot 4d-1 (réécrire le texte d'une ligne) est livré le 08/12, faits vérifiés 275, contrats 6.4 point 22 ; le lot 4d-2 (le paragraphe qui se réorganise) est livré le 09/12, faits vérifiés 276, contrats 6.4 point 23 ; le lot 4d-3 (on écrit directement dans la page, sans volet : clic, curseur dans le texte) est livré le 09/12, faits vérifiés 277, contrats 6.4 point 24. La sonde (scripts jetables) est dans les fichiers du projet, `gfs/etudes/modifier-texte-pdf-08-12/`.** Demande du porteur
(15:59 et 16:00) : « j'attendais la modification des pdf au sens modifier le texte déjà écrit, pas que en rajouter » ; « la killer feature, ce sera vraiment de pouvoir
modifier un pdf, le contenu déjà présent ». Le lot 4a (ajouter du texte, des formes, un surlignage) est livré (faits vérifiés 270) ; cette étude porte sur le texte qui existe.

## 1. En bref

**C'est faisable, et proprement, sur les PDF qui contiennent du vrai texte** (Word, PowerPoint, LibreOffice, un navigateur, un générateur comme pdfmake) : on **retire** les
lettres de l'ancien mot dans le fichier (il ne reste ni dessous, ni caché, ni cherchable), on écrit le nouveau à la même place, et rien d'autre ne bouge sur la page.
Ça ne marche pas sur un **scan** (une photo de page : il n'y a pas de texte, seulement une image).

## 2. Ce qui a été essayé (08/12, sonde en Node avec le pdf.js et le pdf-lib de GFS)

Six PDF avec du texte : l'organigramme du porteur (PowerPoint, 7 polices dont des sous-ensembles), une convention en version Chrome et en version LibreOffice, une lettre
LibreOffice, un courrier fabriqué avec pdfmake (un générateur de navigateur), une facture (polices standard non intégrées), plus un scan fabriqué. Aucun PDF de Word lui-même
n'était sous la main. Pour chacun : lecture des textes, remplacement d'un mot, contrôle.

- **Lecture** : chaque opération « montrer du texte » du fichier retrouve sa place (position, taille, couleur, police) ; 187 textes de l'organigramme, 6 PDF sur 6.
- **163 remplacements de mots au hasard** (60 dans l'organigramme, 30 Chrome, 22 pdfmake, 30 convention LibreOffice, 7 lettre LibreOffice, 14 facture), par « Test » : **163 sur 163** le mot
  disparaît du texte extrait (`pdftotext`), le nouveau y est, et **aucun pixel ne change en dehors de la ligne modifiée** (rendu poppler avant/après). Une édition prend
  186 ms (organigramme, 122 Ko de flux, dont la lecture par pdf.js).
- **Exemple sur l'organigramme** (`resultats/avant-apres-organigramme.png`, `organigramme-modifie.pdf`) : « Directeur » devient « Directrice », « Chef de service » devient
  « Cheffe de service », « Assistante de direction » devient « Assistante de direction générale », dans la police du document, au même endroit, textes centrés restés centrés.
- **Scan** : pdf.js ne trouve aucun texte ; la page se dit « image » : pas modifiable (il faudrait une reconnaissance de caractères, voir 4).

## 3. Comment ça marche

1. **Lire** : le flux de contenu de la page est découpé en opérations (`cs.mjs`) ; leur état de texte est rejoué (`interp.mjs`) ; l'ordre est celui de pdf.js, qui donne le texte
   de chaque glyphe. Les largeurs viennent du dictionnaire de police du PDF (`widths.mjs`) : **`glyph.width` de pdf.js est faux pour certaines polices** (une Type 1 convertie :
   le double), ce qui avait décalé 2 titres sur 133 à la première passe.
2. **Retirer** : dans l'opération qui montre le mot, les codes des lettres partent ; à leur place un décalage de la largeur du texte neuf, pour que la fin de la ligne suive. Le
   crénage entre deux lettres qui partent disparaît avec elles (sinon le texte neuf chevauche le mot suivant : vu et corrigé).
3. **Écrire** : le texte neuf prend la **police du document** si toutes ses lettres y sont (un sous-ensemble ne contient que les lettres utilisées dans le document : chiffres et
   lettres rares souvent absents), sinon la police standard la plus proche (Helvetica, Times, Courier, gras, italique). Mesuré, sur le mot « Test » : police du document 33 fois sur 60
   (organigramme), 30/30 (Chrome), 28/30 (LibreOffice), 0/22 (pdfmake : Roboto sous-ensemble sans T majuscule) ; Helvetica à la place d'Arial est invisible, à la place de Roboto ou
   Calibri on la voit de près.
4. **Contrôler** (à écrire) : rendre la page avant et après avec pdf.js (déjà dans l'Atelier) et refuser la modification si un pixel a bougé hors de la ligne : c'est le contrôle qui
   aurait attrapé le défaut des largeurs ci-dessus.

## 4. Limites mesurées ou connues

- **Un scan ou un texte transformé en dessin n'est pas modifiable** (grisé, avec la phrase qui le dit, jamais caché). Reconnaître le texte d'un scan (OCR) est un autre chantier :
  module lourd à télécharger, lent, des erreurs de lecture à relire ; non étudié.
- **Un paragraphe ne se réorganise pas** : on modifie un mot ou une ligne. Si le texte s'allonge, le reste de la ligne suit quand la ligne tient dans une seule opération du
  fichier (mesuré : PowerPoint, LibreOffice, pdfmake). **Dans un PDF de Chrome (une ligne en plusieurs morceaux) il ne suit pas** : « 24 mois » devenu « 240 mois » donne
  « 240mois » (mesuré) ; il faut alors prévenir de ce qui chevauche, ou décaler aussi les morceaux suivants (faisable, pas essayé). Recouper les lignes d'un paragraphe comme
  Word est un lot de plus, plus risqué.
- **Une ligne centrée ou alignée à droite** : le début de la ligne doit bouger de la moitié ou de tout l'écart ; la sonde le sait faire quand la ligne tient dans une opération ; c'est
  un réglage de la fenêtre (gauche, centré, droite).
- **Pas mesuré** : PDF chiffré, page tournée, texte vertical ou de droite à gauche, police Type 3, un document de plusieurs pages (les lettres du sous-ensemble se lisent alors sur
  toutes les pages : plus de réutilisation), Firefox. Un PDF fabriqué par pdfmake n'a que les lettres qu'il utilise : le texte neuf passe en Helvetica (les PDF de Publipostage+ n'ont pas été essayés).
- **Rien n'est écrit en dehors de l'Atelier** : comme le lot 4a, le texte tapé est gardé dans le brouillon dès le premier caractère, l'original n'est jamais touché.

## 5. Découpage proposé (si le porteur dit go)

1. **Moteur** (`prototype/atelier/`, classique) : lire les textes de la page, retirer, écrire, contrôler. Modèle `textEdits` (page, ancien, nouveau, alignement), tests.
2. **Fenêtre** (la fenêtre « Modifier la page » du lot 4a) : un outil « Modifier le texte » : un clic sur un mot ou une ligne du PDF le met en saisie, Entrée applique, Échap annule ;
   réglage gauche / centré / droite ; avertissement si le texte déborde ; pages sans texte grisées avec la phrase.
3. Plus tard, séparément : paragraphe qui se réorganise ; scans.

Sources : `gfs/etudes/modifier-texte-pdf-08-12/sonde/` (LISEZ-MOI.md), échantillons et résultats à côté.
