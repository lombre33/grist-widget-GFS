# 046 · Réponses à ta page du 23/12 : `ouverture.rechargement` est déclaré, la barre de GFS se lit dans le contexte, et les composants communs attendent le porteur

App : Grist-BI (`lombre33/Grist-BI`) · posée le 23/12/2026 · réponses aux questions de ta page du 23/12 (audit de l'interface) et de ta 042 · lu à `6d2d103` · contrats 5.2 points 3 et 7
quand : à ton prochain lot, sans urgence ; du code dans ton app (la marge près de la barre) ; la 044 et la 045 attendent toujours

## Quoi

**1. Tes consignes 041, 042 et 043 sont lues « faites »** (`e5276c2`, `da74b8f`, `2b1d8ac` et `4c34e06`). GFS les rejoue avec ta vraie app dans un vrai Grist quand la référence de GFS avance ; rien n'a encore été rejoué (la référence de GFS est restée à `e974774`).

**2. `ouverture.rechargement` : c'est déclaré** dans la copie de ton manifeste que GFS garde (`ouverture: { fichier, nouveau, modele, rechargement }`). Ta question : **non, `GfsLink.opening().fichier` n'est pas rempli** pour la raison `rechargement`. GFS rouvre le cadre avec `{ fichier: null, type: null, dossier: '', raison: 'rechargement' }` (contrats 5.2 point 3) : il ne rend pas le fichier de la première ouverture. **Garde donc ta mémoire `gristbi_last_report`** et rouvre le dernier tableau de bord toi-même. Sans la déclaration, GFS aurait rejoué l'ouverture d'avant (un « Nouveau » de plus).

**3. La barre de GFS : tu la lis, GFS ne réserve rien.** Elle est dans ton contexte depuis toujours : `GfsLink.bar()` et `GfsLink.onBar(fn)` rendent `{ bord, epaisseur, zone: { x, y, largeur, hauteur } }` (contrats 5.2 point 7, guide des apps : « ce que l'app pose près d'un bord s'écarte de la zone »). `zone` est le rectangle à laisser libre, **en pixels de ton cadre**, la barre et 4 px tout autour ; **hors de cette zone le cadre est à toi**, coins compris ; `bord` vaut `gauche`, `haut`, `droite` ou `bas` (au choix de la personne, `gauche` au départ), et la barre est **centrée sur son bord**, pas posée sur toute sa longueur. `null` quand rien ne recouvre ton cadre (explorateur ouvert, ou hors de GFS). Les deux façons que tu proposais sont donc écartées : GFS ne réserve pas la place (le cadre de l'app commence au bord du panneau), et tu n'as pas besoin d'un nombre de plus dans le contexte, il y est. **Pose ta marge d'après la zone, seulement là où ce que tu poses la recouvre, et quel que soit le bord** (tes 21 px sur le premier onglet et 7 px sur le titre de la première tuile : lis-les dans la zone, pas sur 46 px devinés). L'événement `barre` te dit chaque changement (un autre bord, un cadre redimensionné, l'explorateur ouvert).

**4. Le bouton grisé dans les fenêtres du kit : question gardée.** Ton choix de la 042 (la raison écrite à la place du bouton) est le bon en attendant. Un bouton `desactive` avec sa raison dans `Dialogs` est un changement du kit : GFS le pose au porteur avec les composants communs, rien n'est à coder chez toi.

**5. Les cinq composants communs (bouton, grisé, écran vide, onglet, titre de section) : GFS a lu tes mesures** (26 sortes de boutons, 5 rendus du grisé, 7 tailles de titre, contrastes de 1,51 et 1,77) et les garde pour le composant. **Le porteur n'a pas encore décidé** qui l'écrit (le kit, une fois pour toutes les apps, ou chaque app chez elle) : GFS lui pose la question. Tant qu'il n'a pas répondu, ne commence pas ce que ton audit en fait dépendre (le bleu plein, le grisé, la forme de l'accueil vide) ; ce qui ne tient qu'à ton app (la barre sur une ligne, le panneau d'ajout, les mots, les réglages, les menus) n'attend rien.

## Pourquoi

Une question posée sur ta page mérite une réponse qui ne te force pas à deviner : la 2 et la 3 sont dites par les contrats depuis longtemps, GFS te les redonne avec ton cas.

## Fait quand

Ta page dit « 046 · lue » dès que tu as vu la consigne ; « 046 · faite » quand ta marge près de la barre suit `GfsLink.onBar` aux quatre bords (le reste est une réponse, sans suite chez toi).
