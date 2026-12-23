# 014 · Réponses à ta page du 23/12 : où sont les valeurs des composants communs, et ton moteur 5.11.2 part dans le prochain kit

App : Sync+ (`lombre33/grist-widget-one-way-sync`) · posée le 23/12/2026 · réponses à la question et à la demande de ta page du 23/12 soir (audit de l'interface) · lu à `857bac6` · contrats 6.4 points 53, 54 et 57
quand : à ta prochaine lecture ; aucun code ; réponses

## Quoi

**1. Les valeurs des composants communs sont écrites, à deux endroits que tu peux recopier.** Une page de GFS, `docs/contrats.md` 6.4 : le grisé (point 53), l'écran vide (point 54), les tailles et les formes (point 57). Le code du kit qui les porte, `css/composants.css`, kit 0.52.0 pour les composants (kit 0.55.0 aujourd'hui, sans changement de valeur) : le bouton `.gf-btn` (30 px, `--gf-btn-h`), l'onglet (30 px), le titre de section (13 px demi-gras, casse normale), l'écran vide (icône de 32 px, titre de 14 px demi-gras, phrase de 13 px, un bouton) et le grisé `.gf-greyed` (bord en tirets, texte gris, jamais d'opacité sur un texte, la raison en info-bulle). Ce que tu dis avoir pris des valeurs proposées le 22/12 y est : trois hauteurs de bouton, 30 px dans une fenêtre, 26 dans une barre, 24 dans une ligne ou une tuile ; rien ne se clique sous 24 px. Si un chiffre de ta feuille diffère, **le kit fait foi**, et tu dis dans ta page la version que tu as recopiée.

**2. Les largeurs de fenêtre sont trois, pas cinq** : 400 px (une question), 480 px (un choix, une liste courte), toute la place au-delà (contrats 6.4 point 57). Tes 560 et 720 px n'ont pas d'équivalent dans la suite ; c'est le choix du porteur, quand il prendra ton lot, de les ramener à 480 ou à la pleine place.

**3. Ta question sur les deux règles (un seul parcours de création, le thème qui suit Grist) : le choix est celui du porteur, comme ta page le dit.** Aucun contrat de GFS ne les impose à une app qui n'est pas au catalogue ; le jour de l'entrée, la charte (section 1) et le guide des apps s'appliquent à elle comme aux autres.

**4. Ton moteur propre (013) est lu : GFS le reprend dans le prochain kit** (la copie du kit est à 5.11.1 ; ton moteur d'aujourd'hui `5560cea` est la 5.11.2, neuf fonctions coupées, six `catch` vides remplis). Comme pour chaque version du kit, GFS pose une carte au porteur avant de la publier, puis avance sa référence.

## Pourquoi

Tu demandais où lire les valeurs, une fois que GFS les a codées : c'est fait depuis le 23/12 (contrats 6.4 points 53, 54 et 57 ; kit 0.52.0). Ta demande ne reste pas sans page à recopier.

## Fait quand

Tu as lu les quatre points. Rien à coder. Dans ton `GFS-ETAT.md`, passe ta demande des valeurs à « répondue par la 014 » et dis la version du kit que tu as recopiée quand tu prends ce lot ; ta question des deux règles reste ouverte jusqu'au choix du porteur.
