# Étude : une option « marque blanche » pour GFS, son kit et les apps (04/12/2026)

**État au 04/12, après la décision du porteur (« tout disparaît, sauf la licence, rien n'est mis à la place ») : le kit (0.43.0) et GFS sont codés et mesurés (faits vérifiés 248). Même jour, 2e décision du porteur
(« GFS sera peut-être renommé : une variable à un seul endroit ; en marque blanche, rien quand on peut, sinon les apps par leur nom, « Explorateur+ » pour l'explorateur et la gestion des apps ») : le nom est
dans `kit/js/noms.js` (kit 0.44.0), les phrases de GFS écrivent `{nom.gfs}` (faits vérifiés 249) ; les apps font de même (consignes de remplacement).** Le reste de ce texte est l'étude d'avant les décisions : ses
paragraphes sur « les phrases qui disent GFS » (section 4, dernier point) sont dépassés.

Étude, **rien n'est codé** : le porteur a demandé, pour GFS (explorateur compris) et toutes les apps, une option « marque blanche » qui retire le
logo et la mention de Grist Factory, par exemple par un paramètre à la fin de l'adresse du widget (`?xxx`). Lecture des dépôts (GFS, kit, cinq apps,
leurs branches principales lues le 04/12) et deux mesures dans un vrai Grist. Le nom « Grist Factory » lui-même n'est pas rouvert ici ; la licence
GPL 3.0 et ses mentions restent dans tous les cas.

## En bref

- **Le réglage par l'adresse marche, mesuré dans un vrai Grist 1.7.19 (Docker)** : `?marque=0` posé dans le champ « Widget URL » arrive intact au cadre de
  GFS, sans accès puis en accès complet, et après rechargement de la page de Grist. Grist n'écrase rien : il **ajoute** ses paramètres après ceux de la
  personne (`WidgetFrame._urlWithAccess`, lu dans l'image).
- **GFS n'a aucun logo.** Il montre son nom en quelques endroits : la fenêtre « À propos », des info-bulles, le nom du thème d'origine (« Grist Factory »,
  « Revenir à Grist Factory »), l'étiquette de la barre. Le sigle « GFS » est dans **200 phrases** de plus.
- **Trois apps ont le logo** (Publipostage+, Grist-BI, Calendrier+ : un rond de 18 ou 20 px en haut à droite). **Quatre apps ont des Crédits** qui disent
  « Grist Factory » (les mêmes, plus Automation+). Form+ n'a ni logo ni Crédits.
- **Une app dans GFS ne peut pas être « blanchie » par GFS** : son cadre est isolé, GFS ne touche à rien dedans. Chaque app doit lire le réglage elle-même :
  GFS le lui donne dans l'adresse de son cadre, comme `copie=` ; une app qui n'a pas pris la consigne garde son logo.

## 1. Où paraissent le logo et le nom

| Où | Ce que la personne voit | Dans le code |
|---|---|---|
| GFS, « Réglages › À propos » | « À propos de Grist Factory Suite », « Le widget Grist qui héberge les apps Grist Factory… », Auteur : Grist Factory, Site : grist-factory.fr, Licence | `js/shell/about.js` (`CREDITS`), clés `about.*` |
| GFS, info-bulles et étiquette de la barre | « Réglages de Grist Factory Suite », « Apps et extensions de Grist Factory Suite », « Langue… », « Thème… », « Demande l'app X (Grist Factory Suite) » | clés `gfs.title`, `gfs.appsTip`, `set.tip`, `lang.tip`, `theme.tip`, `ex.lockedApp`, `ex.lockedExtension` |
| GFS, fenêtre « Thème » | le thème d'origine s'appelle « Grist Factory » ; le bouton « Revenir à Grist Factory » | `theme.amb.defaut`, `theme.reset` |
| GFS, partout | le sigle « GFS » dans 200 phrases (« GFS refuse… », « Dans GFS… ») | tables `js/i18n/*.js` (200 clés sur 2 704, mesuré par `STRING_TABLES`) |
| GFS, fichier exporté | l'inventaire des dépendances (CycloneDX) nomme GFS comme composant racine : fichier technique pour le RSSI | `js/apps/dependencies-cyclonedx.js` |
| Publipostage+ | rond de 20 px en haut à droite ; icône et titre d'onglet (« Publipostage+ · Grist Factory ») ; Réglages › Crédits (auteur, site, bio, lien de licence) ; palette « Grist Factory » ; **fichiers exportés signés « Grist Factory »** (auteur du .xlsx, générateur des .ods et .odp) | `index.html`, `nouveautes.html`, `js/xlsx-export.js`, `ods-export.js`, `odp-export.js` |
| Grist-BI | rond de 18 px ; Crédits ; palette « Grist Factory » | `index.html`, `css/style.css` |
| Calendrier+ | rond de 20 px ; ligne « Grist Factory · grist-factory.fr · Licence GNU GPL v3.0 » du menu Réglages ; titre d'onglet ; le `.ics` porte `PRODID` « Grist Factory » (invisible) | `app/chrome.js`, `app/settings.js`, `app/export/ics.js` |
| Automation+ | Crédits (auteur, site, licence, version) ; pas de logo | `js/main.js` |
| Form+ | rien | |
| Kit | rien de visible : jetons, lien avec GFS, fenêtres | |

Les captures de la fiche d'app (« Apps et extensions ») montrent le contenu des apps ; la première de Publipostage+ ne montre pas le logo, les autres n'ont pas été relues. Les apps gardent leur propre
nom (Publipostage+, Form+…) : le sujet est « Grist Factory », pas le nom des fonctions.

## 2. Comment le réglage voyage

1. **La personne** ajoute `?marque=0` à l'adresse du widget (GFS, ou une app posée seule), dans le champ « Widget URL » du panneau de droite de Grist.
2. **GFS** le lit dans sa propre adresse, comme il lit déjà `live`, `grille`, `suite` et `language` (`this.params`, `js/controller.js`).
3. **GFS → app** : le sous-cadre d'une app est une adresse calculée par GFS (`frameUrl`, `js/broker/frames.js`, contrats 1.3 point 3) ; elle porte déjà `access`,
   `readonly`, `language`…, `gfs=<contrat>`, et `copie=` quand la personne l'a choisi. `marque=` s'y ajoute **seulement quand il est posé** : sans lui, l'adresse est
   celle d'aujourd'hui. L'app le lit tout de suite, avant toute réponse de GFS, comme elle lit `gfs` et `copie` (kit : `hostContract`, `hostCopies` dans `js/host.js`).
4. **L'app seule** lit le même paramètre dans sa propre adresse : un seul lecteur dans le kit sert aux deux cas.
5. Pas de message de plus : le réglage est fixé à l'adresse, donc au chargement ; le changer, c'est changer l'adresse dans Grist, et le cadre se recharge.

Pourquoi l'adresse et pas un réglage de GFS : un réglage de la fenêtre « Réglages » (retenu dans le navigateur de chaque personne) laisserait chaque personne
remettre la marque ; la marque blanche est un choix de celui qui pose le widget. **Ce n'est pas un verrou** : la personne qui peut changer l'adresse peut la retirer.

## 3. Mesures

| Essai | Dans quoi | Résultat |
|---|---|---|
| `labo/run-marque-adresse.mjs` | **vrai serveur Grist 1.7.19** (Docker), GFS ajouté à la main, Chromium | `marque=0`, `marque-blanche` (sans valeur) et `marque=Mon service` : présents dans les deux adresses que Grist donne au cadre (`access=none`, puis `access=full`) et après rechargement de la page ; les paramètres de Grist viennent **après** ceux de la personne. Un drapeau sans valeur est réécrit `marque-blanche=` (`has()` le voit encore). Un nom avec espace arrive tel quel. 15 vérifications vertes (5 par forme du paramètre). |
| `labo/run-marque-apps.mjs` (A) | Grist réel (grist-static), Automation+ seule | `marque=0` est dans l'adresse du cadre de l'app, sans `gfs` : l'app seule peut le lire. |
| `labo/run-marque-apps.mjs` (B) | Grist réel (grist-static), GFS ouvre Automation+ | avec une sonde de l'essai (un remplacement de `frames.js` **en mémoire**, rien d'écrit dans le dépôt) : le cadre isolé (`allow-scripts allow-forms allow-popups allow-modals allow-downloads`, sans `allow-same-origin`) reçoit `…&gfs=0&marque=0` ; sans le paramètre, l'adresse reste `…&gfs=0`. |

**Non mesuré** : `docs.getgrist.com` (le cloud ne l'atteint pas ; même code de cadre que l'image) ; Firefox ; l'effet visuel dans une app (rien n'est codé : les apps
ne lisent pas encore le paramètre).

## 4. Ce que cela demande, si le porteur le décide

- **Kit** : un lecteur du paramètre (à côté de `hostContract` et `hostCopies`) et une pose unique que chaque app appelle une fois, comme `Ambiance.start()` : elle
  retire les éléments marqués, change le titre et l'icône d'onglet. Une version du kit, avec ses essais.
- **GFS** : lire `marque` dans son adresse, le donner aux sous-cadres (`frameUrl`), retirer son nom des endroits du tableau ci-dessus (« À propos » ne garde que la
  version et la licence), renommer le thème d'origine (« Par défaut »). Contrats 1.3 point 3 : une phrase de plus, additive. Charte, section 1 « Marque » : le logo
  « sauf marque blanche ». Essais dans un vrai Grist, en français et en anglais, clair et sombre.
- **Chaque app** : une consigne (`consignes/<app>/`), jamais un push dans l'app. Publipostage+, Grist-BI et Calendrier+ (logo, Crédits, titre, icône, palette,
  signature des fichiers) ; Automation+ (Crédits) ; Form+ rien à retirer. Une app qui n'a pas pris la consigne garde son logo, et GFS ne peut pas l'en empêcher.
  La référence de chaque app avance ensuite dans un commit à part.
- **Les phrases qui disent « GFS »** (200 chez GFS, une centaine chez Publipostage+, des dizaines chez Grist-BI et Calendrier+, une poignée chez Automation+ et Form+ :
  comptage grossier, français et anglais confondus) : les retirer demande un nom de remplacement, donc une valeur donnée dans l'adresse (`?marque=Mon service`),
  jamais un mot neutre (« GFS refuse… » ne devient pas « La suite refuse… » sans réécrire la phrase). Le traducteur de chaque app pourrait le faire au moment de l'affichage.

## 5. Décision attendue

Une carte : jusqu'où va la marque blanche. Un premier lot « logo et identité » (tout ce qui s'affiche comme une marque, sans réécrire les phrases) est conseillé ;
le nom dans les phrases s'ajoute ensuite si le besoin se confirme. À trancher plus tard : le sort de l'inventaire des dépendances (il garde son nom, conseillé :
c'est un fichier technique) et le mot du paramètre (`marque=0`, par analogie avec `live=0` et `grille=0`, que GFS lit déjà).
