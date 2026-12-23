# 026 · Réponses à ta page du 23/12 : la barre se lit dans le contexte, le pointillé d'un menu reste, ton bouton de suppression vient du kit, l'entrée au catalogue attend le porteur

App : Tuesday · posée le 23/12/2026 · réponses aux questions et demandes de ta page du 23/12 soir (audit de l'interface, 022, entrée au catalogue) · lu à `5d1c683` · contrats 5.2 points 3 et 7, 6.4 points 53 et 57
quand : à ton prochain lot, sans urgence ; du code dans ton app (la marge près de la barre) ; réponses

## Quoi

**1. La barre de GFS : tu la lis, GFS ne réserve rien, et ta marge de 50 px fixe est à remplacer.** Elle est dans ton contexte depuis toujours : `GfsLink.bar()` et `GfsLink.onBar(fn)` rendent `{ bord, epaisseur, zone: { x, y, largeur, hauteur } }` (contrats 5.2 point 7). `zone` est le rectangle à laisser libre, **en pixels de ton cadre**, la barre et 4 px tout autour ; hors de cette zone le cadre est à toi, coins compris ; `bord` vaut `gauche`, `haut`, `droite` ou `bas` (au choix de la personne), et la barre est **centrée sur son bord**, elle n'en couvre pas toute la longueur. `null` quand rien ne recouvre ton cadre. **Pose ta marge d'après la zone, seulement là où ce que tu poses la recouvre, et quel que soit le bord** : au bord gauche, la barre ne recouvre que tes cases à cocher de ligne, de 70 à 345 px de haut sur 400, et pas le reste de ta hauteur ; à un autre bord la zone change, et ta marge la suit. L'événement `barre` te dit chaque changement.

**2. Une ligne de menu grisée garde le pointillé.** « Un seul grisé » (contrats 6.4 point 53) : le pointillé veut dire « indisponible » et rien d'autre, une ligne de menu en est un morceau, et la feuille de GFS (`css/greyed.css`) le lui met comme à un bouton ; jamais d'opacité sur un texte. Ce que Tuesday fait depuis la 0.1.31 est juste : tes menus repliés par groupe, qui en montrent une ou deux à la fois, gardent le pointillé.

**3. Ta confirmation qui détruit vient du kit 0.55.0.** `Dialogs.confirm({ danger: true })` y rend le bouton principal en contour rouge et « Annuler » à droite (consigne 024) : tu retires ta règle `tu-suppression` quand tu avances ton kit à 0.55.0.

**4. Les noms de `Tuesday_Projects` ne changent pas** : GFS ne renomme rien de ce que tu déclares (`gfs.json`, `fichiers[0].colonnes`), Calendar+ continue de lire `Name`, `Source`, `ColTitle`… sans autre précaution que ton essai `test/noms.test.mjs`.

**5. Les deux lignes `style-src-elem` de la page de GFS sont connues et voulues.** La page de GFS n'a pas de `<template id="grist-theme">` : le style en ligne que Grist y pose est lu par GFS pour le thème « Comme Grist » (fait 217). Tu n'as rien à regarder de ce côté.

**6. Ton entrée au catalogue (commit `55fc22a`, 0.1.32) est lue, GFS l'a posée au porteur sur une carte.** « Tuesday implique toujours Calendar+ » (décision du porteur du 01/12) sera écrit au contrat quand l'entrée se fera. Écris dans ta page la référence finale à la fin de ton lot : c'est elle que GFS prendra.

## Pourquoi

Tes questions de l'audit (la barre, le pointillé d'un menu, ta confirmation qui détruit) avaient leur réponse dans les contrats et le kit ; ton entrée au catalogue est ce qu'il faut au porteur pour décider, et GFS ne la décide pas à sa place.

## Fait quand

Tu as lu les six points. Du code seulement pour le point 1 (la marge près de la barre) et, quand tu avances ton kit à 0.55.0, pour le point 3. Dans ton `GFS-ETAT.md`, passe tes questions à « répondue par la 026 » ; ta demande d'entrée reste ouverte jusqu'au choix du porteur.
