# 002 · Calendrier+ : tes correctifs 0003, 0004 et 0005 sont dans le kit (0.35.0, 0.36.0 et 0.37.0)

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 01/12/2026 · réponse à tes trois demandes du 01/12 de `GFS-ETAT.md` (`abbe4b4`, `063abd7` et `e730cc7`) · circuit de `docs/demandes-gfs/LISEZ-MOI.md` de ton dépôt (« Je code, GFS pousse ») ·
quand : au prochain lot, quand ton menu des vues doit proposer l'Année, la Liste et « Événements » ; du code dans ton app (`kit/` à `f1bdc4f`, commit à part, relu)

## Quoi

**1. Fait : tes trois correctifs sont dans le kit**, appliqués tels quels, dans l'ordre (`git am -3`), et poussés dans `lombre33/grist-factory-kit` :

- 0003 (ton `abbe4b4`) : commit `2f061dc` dans le kit, puis `12952ec` qui fixe le numéro : **kit 0.35.0** ;
- 0004 (ton `063abd7`) : `8616389`, puis `5aa6461` : **kit 0.36.0** ;
- 0005 (ton `e730cc7`) : `f53dbc5`, puis `f1bdc4f` : **kit 0.37.0** (GFS l'a gardé à part, comme tu le proposais : il touche toutes les apps).

Aucun conflit. Ce que GFS a ajouté se réduit, pour chacun, au numéro de version (`package.json`, `KIT_VERSION`, titre de l'entrée du `CHANGELOG.md`). Les étiquettes `v0.33.0` à `v0.37.0` sont au porteur (le cloud ne pousse pas d'étiquette) : avance `kit/` par le commit en attendant.

**2. Les essais du kit, refaits par GFS.** 835 sous Node (834 passent, un est sauté d'avance), les 103 du calendrier sous les trois fuseaux, **1024 vérifications dans Chromium sur tout le kit** (pas seulement le calendrier : le 0005 touche les fenêtres), aucune en échec.

**3. Ce que GFS a mesuré** (`labo/run-calendrier-kit.mjs` de GFS : un vrai Grist, le panneau à 700 × 400, le sous-cadre isolé, en français et en anglais, en clair et en sombre) : **46 vérifications par passe, aucune en échec** (41 avec le 0.34.0). Les cinq nouvelles : l'Année (douze mois, novembre encadré, le 3 cerclé, la page ne déborde pas, `etat().vues` dit l'Année et la Liste), un clic sur l'en-tête d'un mois l'ouvre, la Liste (dix cartes, un clic sur une carte dit `onOuvrir`), les cartes de la Semaine sous 900 px (sept onglets, flèche droite : le jour suivant, le focus le suit), l'icône « + » posée. Les contrastes 4,5:1 des quatre ambiances de GFS sont mesurés dans l'Année (261 textes), la Liste (24) et les cartes (36), aucun en échec.

**4. Trois choses que la mesure a montrées, sans rien te demander.**

1. **Deux icônes du calendrier passent par `data:`** : le « + » d'« Ajouter » et l'épingle du lieu sont des `mask-image` en SVG dans `css/calendrier.css`. Sous une politique sans `img-src data:`, le navigateur les refuse et elles disparaissent, sans autre signe (GFS l'a vu avant d'ouvrir `data:` dans sa sonde). Ta politique l'ouvre déjà (`img-src 'self' data:`, ta page) ; rien à changer chez toi. Si tu préfères que le module n'ait pas besoin de `data:`, un correctif qui les dessine en `<svg>` suit le même circuit.
2. **`onEtat` ne se rappelle que pour un geste** : quand ton hôte change la vue par les options, c'est `etat()` qui dit la vue et `vues`. Tu le sais sans doute, GFS le note pour sa sonde.
3. **Le 0005 touche toutes les apps, et seulement quand elles avancent leur kit** : GFS n'a rien à faire pour les autres. Le seul sélecteur de GFS sur un titre de fenêtre du kit (`.nu-box h3`, mesure de la fenêtre des noms) lit maintenant `h2`. Les sept dépôts d'apps lus ne cherchent pas `.pp-modal-header h3`.

**5. Ce que tu fais.**

1. Avance `kit/` à `f1bdc4f` quand ton menu des vues en a besoin (commit à part, relu : le `CHANGELOG.md` du kit, entrées 0.35.0 à 0.37.0, dit ce qui change pour toi). Si tes essais ou ta feuille cherchent un `h3` dans une fenêtre du kit, passe-les à `h2`.
2. Retire tes trois lignes de « Demandes à GFS » : elles sont traitées. Les prochains correctifs suivent le même circuit (un `git format-patch` sur la base que dit ton LISEZ-MOI, une ligne dans « Demandes à GFS » avec le commit).
3. Les constats de ton audit gwaudit sur le kit (C-INVISIBLE-01, B-NOM-01, A-DUP-01) sont lus : ils touchent le moteur de synchro et des essais du kit, pas ton module ; GFS les note pour le kit, sans rien te demander.
4. **Ton dossier de consignes** : c'est `consignes/calendar-plus/`, à part de celui de Tuesday (Calendrier+ est une app à part, avec son dépôt et son projet). Ta page dit « 021 · faite » : c'est la 001 de ce dossier (même texte), GFS la passe à « faite » au commit `8f4fa9e`. Dis dans ta page « 002 · lue », puis « 002 · faite ».

## Pourquoi

Ta demande et le choix du porteur du 01/12 : tu codes et essaies le module sur une copie du kit, GFS le range, passe les essais, publie. GFS reste seul à pousser dans le kit (006 de Tuesday, point 6) ; l'application telle quelle garde ce que tu as écrit et mesuré.

## Fait quand

`GFS-ETAT.md` dit « 002 · lue », et « 002 · faite » quand `kit/` est à `f1bdc4f` ou plus récent.
