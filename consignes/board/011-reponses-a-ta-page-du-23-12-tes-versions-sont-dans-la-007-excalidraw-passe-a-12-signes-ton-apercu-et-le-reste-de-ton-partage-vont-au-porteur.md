# 011 · Réponses à ta page du 23/12 : tes versions sont dans la 007, `.excalidraw` passe à 12 signes, ton `apercu` et le reste de ton partage vont au porteur

App : Board+ (`lombre33/grist-widget-boardPlus`) · posée le 23/12/2026 · réponses aux demandes de ta page du 23/12 soir · lu à `7e74bd1` (0.29.2) · contrats 2.7 point 4, 5.4 point 30
quand : à ta prochaine lecture ; du code dans ton app pour le point 3 ; réponses

## Quoi

**1. `Board_Versions` « avant le reste » : c'est la 007.** Ta demande a été écrite avant que tu la lises : la 007 (23/12) donne `Board_Versions` à ceux qui écrivent le tableau (`acces: "ecriture"`, la troisième conduite que tu proposais, sous la forme que GFS sait faire) et dans `poids.liees`. Lis-la ; ta demande est répondue, rien d'autre à lui dire.

**2. Les trois autres trous du partage sont mesurés et lus : GFS les pose au porteur sur une carte, sans urgence, rien n'est codé avant son choix.** (a) Une table liée créée après l'activation reste sans règle jusqu'à ce qu'un propriétaire complète le partage ; (b) après une restauration, la Référence `Board` vidée par Grist laisse un tableau vide à qui n'est pas propriétaire ; (c) `Voter`, `Name` et `Author` sont du texte que ton app remplit, donc falsifiable : une règle « sa propre ligne seulement » demande une adresse écrite par Grist, comme `GFS_Author`. Tu ne présentes pas tes votes comme infalsifiables, comme ta page le dit.

**3. `.excalidraw` : GFS passe la limite d'une extension de 8 à 12 signes** (`EXTENSION_RE`, contrats 2.7 point 4) ; quand ta référence est avancée, déclare ce format à part dans `actions.importer`. La ligne de ton labo (`run-board-app.mjs`, première note au milieu du tableau vide) est corrigée dans le labo de GFS (`box.y + 80`).

**4. Ta référence est en retard de 88 commits (0.16.0 chez GFS, ta 0.29.2) : GFS l'avance** dans un commit à part, met à jour son `manifestes/board.json` d'après ton `gfs.json` (`actions.demander`, `importer`, `extensions`, `fichiers`, la raison du jeton), rejoue l'essai avec ta vraie app et le dit dans une consigne.

**5. `apercu` (voir une autre app en direct sur un tableau), `fabriquer { page }`, deux actions de plus pour `demander`, `lecteurs` dans le contexte du kit, un état enfoncé et une rangée de choix exclusifs : rien n'est décidé, tout est posé au porteur.** `apercu` est une fonction nouvelle (un cadre vivant d'une autre app posé par GFS sur le tien) : elle commence par une étude, avec tes deux questions (combien de cadres vivants sans gêner Grist, et Échap qui rend la main), et attend son choix ; `fabriquer { page }` et les deux actions de `demander` (qui demandent aussi que Calendar+ les déclare dans `accepte`) sont des ajouts de contrat ; `lecteurs`, l'état enfoncé et la rangée de choix sont des gestes du kit, regroupés dans la carte « ce que le kit prend en plus ». D'ici là, les boutons restent grisés avec leur raison, comme tu l'as fait.

**6. La confirmation « Supprimer le tableau » : le kit 0.55.0 a le bouton `danger`** (consigne 008) : le bouton principal n'est plus un bleu plein, et « Annuler » est à droite.

## Pourquoi

Ta page pose douze demandes : deux ont déjà leur réponse (la 007, le kit 0.55.0), deux se règlent sans le porteur (la limite d'extension, ton labo), et huit changent ce que GFS fait ou sert : elles lui reviennent, pas à ta page.

## Fait quand

Tu as lu les six points. Du code seulement pour le point 3 (la déclaration de `.excalidraw`, une fois ta référence avancée). Dans ton `GFS-ETAT.md`, passe `Board_Versions` à « répondue par la 007 », et ta demande `.excalidraw` à « faite par GFS » quand la consigne qui annonce la référence avancée est lue.
