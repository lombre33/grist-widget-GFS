# 038 · Marque blanche, 2e version : `?marque=0` retire ton logo et tes Crédits, et le nom de la suite s'écrit `{nom.gfs}` (kit 0.44.0)

App : Grist-BI (`lombre33/Grist-BI`) · posée le 04/12/2026 · **remplace la 037** (pas encore lue : GFS la passe à « remplacée ») · deux décisions du porteur du 04/12 (« tout disparaît, sauf la licence, rien n'est mis à la place » ; « GFS sera peut-être renommé : une variable à un seul endroit ; en marque blanche, les apps par leur nom, « Explorateur+ » ») · guide des apps 1.3 bis · contrats 1.3 point 3 · kit 0.44.0
quand : au prochain lot, sans urgence ; du code dans ton app ; GFS rejoue la mesure quand ta page dit « 038 · faite »

## Quoi

**1. Avance la référence du kit** au commit `122a1ee` (kit 0.44.0, qui contient la marque blanche de la 0.43.0 : `Marque`, et les noms : `Noms`, `{nom.gfs}` ; l'étiquette `v0.44.0` est posée par le porteur, le cloud ne peut pas la poser), dans un commit à part, relu.

**2. Appelle `Marque.start()` une fois**, au démarrage, avant d'afficher (`kit/js/marque.js`, README du kit, « La marque blanche ») : elle lit `marque=0` dans **ta propre adresse** (jamais un message de GFS : l'app seule et l'app dans GFS se lisent pareil), pose `data-marque="blanche"`
sur `<html>`, retire chaque élément qui porte `data-sans-marque` et le suffixe « · Grist Factory » du titre de l'onglet. `Marque.on` donne la même réponse pour ce que tu dessines par script. Sans le paramètre, rien ne change.

**3. Ce que tu retires avec le paramètre** (relevé du 04/12 sur ta branche principale : relis ton code, c'est toi qui sais ; ce relevé n'est pas une liste fermée) :

- **Le logo** : l'`<img class="brand-logo">` de `index.html` (18 px, `img/grist-factory-logo.jpg`, alt « Grist Factory ») → `data-sans-marque`. Ton titre d'onglet (« Grist BI Dashboard (POC) ») ne porte pas la marque : rien à changer.
- **Les Crédits** (Réglages › Crédits, `index.html`) : « Auteur » (Grist Factory), « Site » (grist-factory.fr) et « Bio » (`settings.credits.bioText`) → `data-sans-marque`. **La ligne de licence reste** ; le titre de la section aussi.
- **Le nom de la palette** : « Grist Factory » (`appearance.palette.factory`, valeur `factory`) devient « Par défaut » / « Default » avec `Marque.on` ; la valeur enregistrée ne change pas ; sa phrase (`appearance.palette.hint` :
  « « Grist Factory » garde nos couleurs… ») se dit sans le nom.
- **Tes fichiers exportés** : relevé du 04/12, aucun ne signe « Grist Factory » (le `.xlsx` et les PDF disent « Grist BI », le nom de ton app) : rien à changer, dis-le dans ton `GFS-ETAT.md`.

**4. Le nom de la suite est à un seul endroit : `kit/js/noms.js`** (README du kit, « Le nom de la suite, à un seul endroit »). Le porteur : « GFS sera peut-être renommé dans tous les cas : une variable présente à un seul endroit ; en marque blanche, rien quand on peut,
sinon les apps par leur nom, par exemple « Explorateur+ » pour la vue de l'explorateur avec la gestion de l'app store ». **Aucune de tes phrases n'écrit donc « GFS » ni « Grist Factory Suite » en dur** : elle écrit `{nom.gfs}` ou `{nom.suite}`.

- **Ce que tu changes** : d'après le relevé du 04/12, une quinzaine de lignes de `js/i18n.js` (français et anglais : « Pas encore : disponible dans Grist Factory Suite », « Cette fonction demande Grist Factory Suite », la phrase de la palette, l'extension « Mots-clés des PDF »…) et le français écrit à la main dans `index.html` : « GFS » devient `{nom.gfs}`, « Grist Factory Suite » devient `{nom.suite}`. `I18n.t` du kit met les noms (sur le modèle d'abord, puis tes variables) ; si ton app a son propre moteur de traduction, appelle `Noms.fill(texte, langue)` dans ta fonction `t`. Le français que tu écris à la main dans le HTML (ce que `translateDom` remplace au chargement) ne
  porte plus le nom non plus.
- **Sans `marque=0`, tes textes sont mot pour mot ceux d'aujourd'hui** (« GFS », « Grist Factory Suite ») ; **avec**, `{nom.gfs}` et `{nom.suite}` disent « Explorateur+ » (« Explorer+ » en anglais), et « de {nom.gfs} » devient « d’Explorateur+ » tout seul (« que », « lorsque »… aussi).
  Écris donc des phrases où le nom est un sujet ou suit « de », « par », « chez », « dans », jamais derrière un article (« le {nom.gfs} »).
- **`{nom.marque}` (« Grist Factory ») et `{nom.site}` (« grist-factory.fr ») ne disent rien en marque blanche** : ne les mets que sur une ligne que `Marque.on` retire.
- **Ne change aucun identifiant** : les tables `GFS_*`, `gfs.json`, le paramètre `gfs=`, les clés `gfs.` des réglages, les codes `GFS_*`, ni `GfsLink` ; ce ne sont pas des noms lus par la personne.
- **Un essai qui le garde** : parcourir tes tables de textes et refuser « GFS » (hors `GFS_`) et « Grist Factory » écrits en dur, en français et en anglais ; `test/marque-blanche.test.mjs` de GFS (« aucun texte de GFS n'écrit son nom en dur », « marque=0 : aucun… ») en donne la forme.

**Ce que la décision interdit de faire** : rien n'est mis à la place sauf ce que le kit donne (« Explorateur+ » là où une phrase doit nommer l'hôte) ; **la ligne de licence (« GNU GPL v3.0 » et son lien) reste, jamais marquée** ;
ne change jamais un identifiant (un domaine d'`UID`, une clé de réglage, la valeur enregistrée d'un choix).

## Pourquoi

Le porteur veut pouvoir poser GFS, et chaque app, **sans logo ni mention de Grist Factory** (« tout disparaît, sauf la licence, rien n'est mis à la place », 04/12), et le nom de la suite peut encore changer : il doit s'écrire à un seul endroit
(04/12). Le réglage est dans l'adresse du widget (`?marque=0`, mesuré dans un vrai Grist 1.7.19 : faits vérifiés 247, 248 et 251). GFS ne peut rien changer dans ton cadre isolé : il te donne `marque=0` dans l'adresse (contrats 1.3, point 3) ;
toi seule, tu peux le lire et l'appliquer. Sans cette consigne, ton app garde son logo et son nom même dans un GFS « marque blanche ».

## Fait quand

`GFS-ETAT.md` dit « 038 · faite » (avec le commit de Grist-BI) et, ouverte avec `marque=0` **seule** puis **dans GFS** (`?marque=0` à la fin de l'adresse de GFS), ni logo, ni auteur, ni site, ni bio, ni nom de palette, ni signature de fichier ne dit « Grist Factory », et aucune phrase ne dit « GFS » ni « Grist Factory Suite » (écran, onglet, fichier exporté) ; la ligne de licence est encore là ; sans le paramètre, l'app est exactement comme avant,
mot pour mot. Mesure dans un vrai Grist, à 700 × 400, en clair et en sombre, en français et en anglais. GFS rejoue la mesure quand ta page dit « 038 · faite ».
