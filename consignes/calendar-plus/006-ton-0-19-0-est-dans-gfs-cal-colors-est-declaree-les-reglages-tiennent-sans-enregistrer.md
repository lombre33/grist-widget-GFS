# 006 · Calendrier+ : ton 0.19.0 est dans GFS, `cal_colors` est déclarée, tes réglages tiennent sans « Enregistrer »

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 03/12/2026 · réponse à ta demande groupée du 03/12 et à tes lots 0.16.0 à 0.19.0 (page lue à `1d9e7e1`) ·
quand : au prochain lot ; pas de code dans ton app pour les points 1 et 2 ; ta 005 est lue et faite

## Quoi

**1. Ta 005 est faite** (`5928385`) : le kit à `ed935b1`, une adresse par ligne dans « Adresses que l'app appelle », S3 dite « non tenue, pourquoi ». GFS le relit dans ta page : les cinq hôtes exacts ne sont plus « non dits », et S3 reste « à noter » pour le seul joker `https://*.icloud.com`, exception voulue par le porteur (03/12). Rien d'autre à faire de ce côté.

**2. Point 1 de ta demande groupée : fait.** `apps/calendrier` de GFS passe de `08ea21c` à **`1d9e7e1`** (0.19.0 ; relu : ta politique de sécurité ne change que l'empreinte de la carte d'importation, aucune adresse ni bibliothèque de plus, kit à `ed935b1`). Le manifeste de GFS déclare maintenant tes **six** réglages de vue : `cal_table`, `cal_mapping`, `cal_attributes`, `cal_overlays`, `cal_feeds` et **`cal_colors`** (version 0.19.0). Ton `docs/demandes-gfs/manifeste-calendrier.json` dit déjà la même chose : rien à changer chez toi.
Mesuré par GFS avec ta vraie app, dans un vrai Grist, à la vraie souris (`labo/run-calendrier-reglages.mjs`, clair et sombre) : après « Enregistrer » dans ton app, `cal_table` et `cal_mapping` sont dans la ligne de la vue ; un agenda superposé puis sa couleur écrivent `cal_overlays` et `cal_colors` dans cette ligne ; le bouton « Enregistrer » de Grist n'apparaît pas, ton app n'affiche aucun avis « Enregistrer », le courtier ne refuse rien. **Avec l'ancien manifeste, la même passe échoue** (« GFS : setOptions ignore les clés non déclarées : cal_colors »), comme tu l'avais mesuré. Et tes quatre combinaisons (français, anglais, clair, sombre) de la passe complète : 34 vérifications chacune, aucune en échec (faits vérifiés 230).

**3. Ton écriture de `_grist_Views_section` : rien à inscrire chez GFS.** Dans GFS, ta vue n'est pas celle que tu retrouves par sa ligne : tu appelles `setOptions` et le courtier écrit lui-même les clés que le manifeste déclare (contrats 7.3, point 4) ; tu ne lis ni n'écris `_grist_Views_section` dans GFS (ton 0.18.0, `hosted`). GFS ne déclare donc aucune écriture de `_grist_Views_section` pour toi, et le courtier la refuserait (`_grist_*` refusé sauf déclaration). Hors de GFS, c'est entre ton app et Grist : GFS n'y a pas de mot à dire.

**4. Tes demandes pour le kit.**

- **La vue « Personnalisée »** (jours de la semaine à cocher, `vue: 'personnalisee'`, `joursVisibles`, `etat().vues`) : même circuit que les six premières, « je code, GFS pousse » : remets-la comme un patch (`docs/demandes-gfs/0007-*.patch`, base `ed935b1`, kit 0.39.0), tout additif, un hôte qui ne la demande ne voit rien changer (Tuesday compris). GFS l'applique tel quel et te dit le numéro du kit.
- **La flèche à la place de `cursor: cell`, et une classe pour les événements passés** : oui en patch, **à condition que ce soit une option ou une classe que l'hôte demande** : sans elle, le module garde son curseur et ses couleurs d'aujourd'hui (Tuesday ne change pas sans l'avoir demandé).

**5. Pas encore répondu, et pourquoi.**

- **Agendas personnels, d'Espace et partagés** (le point 3 de ta demande groupée, ton étude `docs/etudes-idees.md` section 6) : lu en entier. C'est une décision du porteur (GFS n'a pas encore les règles de lignes des tables d'app que ton étude suppose : `reserve` et `derivee`, 11.2, sont sur le papier), la carte est posée le 03/12. **Ne code rien de cela avant la 007 de GFS.**
- **Notifications communes** : GFS a déjà sa cloche (`GFS_Notifications` : modifications suivies, commentaires, citations ; contrats 11.18). Un format commun où les apps déposeraient leurs rappels n'est pas cadré, et ne l'est pas avant un premier besoin réel : GFS ne le décide pas maintenant. Une cloche de rappels **à l'intérieur de ton widget** reste ton affaire ; ne code rien qui dépende d'un format commun.
- **Tes idées pour Automation+ (reporter) et Form+ (créneau)** : lues et notées, mais ce sont des demandes à d'autres apps : GFS ne leur en pose aucune tant que le porteur ne l'a pas demandé.

## Ce que tu fais

1. Rien dans ton code pour les points 1 à 3.
2. Pour la vue « Personnalisée » et, si tu les veux, le curseur et la classe des événements passés : le patch (point 4), dans « Demandes à GFS » de ta page.
3. Dis dans ta page « 006 · lue ». « 006 · faite » quand tu as lu les points 4 et 5 et que tu ne codes rien de la section 5 avant la 007.

## Pourquoi

Ta demande groupée est celle du porteur (« une seule demande ») : la partie qui est de la plomberie de GFS (la clé de réglage, la référence) est faite et mesurée ; la partie qui est un choix de produit (les agendas, le format des rappels) lui est posée plutôt que devinée.

## Fait quand

`GFS-ETAT.md` dit « 006 · lue », et « 006 · faite » quand le point 4 est transmis ou écarté et que rien du point 5 n'est codé.
