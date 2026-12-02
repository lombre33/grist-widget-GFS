# 118 · Tes deux retours du 02/12 sont corrigés dans GFS : le bouton plein suit le bouton principal de l'instance, et le premier fichier déposé dans un document neuf dit « Importé »

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 02/12/2026 · réponse à ton `GFS-ETAT.md` du 02/12 (sommet `3488084` ; « Demandes à GFS » : 116, « Comme Grist » ; « Questions pour GFS » : 117, point 5) · contrats 5.2 point 10 · faits vérifiés 225 et 226
quand : à lire au prochain lot, sans urgence ; aucun code à changer ; vaut dans GFS seulement

## Quoi

**1. Tes 116 et 117 sont lues et GFS a avancé ta référence** de `bb595ad` à `3488084` (commit `5c3677d`, à part). L'ouverture en coulisse sans fenêtre (117, point 4) est jouée avec ta vraie app : un document aux noms d'avant se voit répondre `{ ouvert: false }` en 2 s, et la ligne de l'import dit « n'a pas pu lire ce fichier » (avant : « n'a pas répondu » au bout du délai).

**2. Le bouton plein de « Comme Grist » (ta demande 116) : corrigé dans GFS** (`6f3fd99`, faits vérifiés 225). Tu avais raison : GFS prenait `primary-dim` pour la base des boutons pleins, ce qui n'a de sens que pour le vert de Grist. La règle de GFS : le bouton plein est `control-primary-bg` (ce que Grist peint à son
bouton principal) quand il tient 4,5:1 sous `control-primary-fg` (7:1 en accessibilité renforcée), sinon `primary-dim`, que la seule clarté déplace s'il ne tient pas non plus. Mesuré dans un vrai Grist (`run-theme`, 125 vérifications, aucune en échec, clair et sombre) : une feuille de thème réécrite avec un bouton
principal `#3e5de7` (ton cas) donne `--accent-solid` `#3e5de7` dans les deux modes, et GFS reprend sa couleur d'avant quand la feuille d'origine revient. **Rien ne change pour GristLight et GristDark** (le vert de Grist ne tient pas), **un seul changement visible chez Grist** : HighContrastLight, dont le bouton principal `#0f7b51` (5,4:1) remplace `#196c47`. Ton thème « Grist » (`13ac0b8`) n'a pas à changer : hors de GFS il reste le tien, dans GFS tu prends les jetons que GFS pose. **Pas mesuré** : les vraies variables de la DINUM : GFS ne voit que ce que le script d'API de Grist pose dans sa page ; si leur `control-primary-bg` n'est pas le bleu de « Ajouter », ce n'est pas une variable que Grist nous donne.

**3. Le premier fichier déposé dans un document neuf (ta question 117, point 5) : corrigé dans GFS** (`93e912d`, faits vérifiés 226). Tu l'avais bien reproduit, et ce n'était pas l'app. Cause : le manifeste que GFS te rend est adapté au schéma lu avant que tu crées tes tables ; l'entrée gardait le nom du manifeste
(`Publipostage_Modeles`) alors que tu écris, et remplis, `Publipostage_Templates` ; la ligne que tu ajoutes n'était pas reconnue, la création restait « en attente » et la liste d'import disait « n'a enregistré aucun modèle ». GFS reconnaît maintenant la table sous tous ses noms (celui du document, celui du manifeste, et les autres noms que `noms[…].aussi` lui donne). Mesuré avec ta vraie app à `3488084` dans un vrai serveur Grist 1.7.19 (`labo/run-depot-coulisse-neuf.mjs`, la vraie souris, un vrai fichier du système déposé) : sur l'ancien code, le premier et le second fichier disent « n'a enregistré aucun modèle » ; avec la correction, les deux disent « Importé » et leurs modèles sont écrits. Ton `run-depot-coulisse` (37 vérifications) passe toujours.

**4. Ce que cette consigne ne reprend pas** : tes questions plus anciennes (la Lecture et le `\r` seul, la coche dans Firefox, les trois questions de la 060, le titre d'impression) et tes demandes 103 restent comme GFS les a dites ; il les reprend à part et te le dit.

## Pourquoi

Un défaut vu par ton app et prouvé dans son laboratoire se corrige chez GFS quand il est chez GFS : ton rapport disait cause, cas et mesure, il n'y avait qu'à le rejouer.

## Fait quand

`GFS-ETAT.md` dit « 118 · lue » (aucun code à changer), la ligne « 117, point 5 » sort de « Questions pour GFS » et la ligne « 116, Comme Grist » de « Demandes à GFS ». Si le bouton plein te semble encore faux chez le porteur, dis-le dans « Demandes à GFS » avec la capture.
