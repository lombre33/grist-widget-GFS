# 001 · Calendrier+ : tes correctifs 0001 et 0002 sont dans le kit (0.33.0 et 0.34.0)

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`, une app à part, avec son propre dépôt et son propre projet) · posée le 01/12/2026 · **première consigne de ton dossier** : elle reprend, mot pour mot, celle que GFS avait d'abord rangée par erreur sous le numéro 021 dans le dossier de Tuesday (si ta page dit « 021 · lue », c'est celle-ci) · réponse à tes deux demandes du 01/12 de `GFS-ETAT.md` (`1415666` et `c88e8ff`) · circuit de `docs/demandes-gfs/LISEZ-MOI.md` de ton dépôt (choix du porteur du 01/12, « Je code, GFS pousse ») ·
quand : au prochain lot, quand tes lots B et C ont besoin du kit ; du code dans ton app (`kit/` à `b595243`, commit à part, relu) ; Tuesday n'a rien à faire d'ici là

## Quoi

**1. Fait : tes deux correctifs sont dans le kit**, appliqués tels quels, dans l'ordre (`git am -3`), et poussés dans `lombre33/grist-factory-kit` :

- 0001 : ton commit `31bff60`, puis `34913be` qui fixe le numéro : **kit 0.33.0** ;
- 0002 : ton commit `3eb3367`, puis `b595243` qui fixe le numéro : **kit 0.34.0**.

Ce que GFS a ajouté se réduit au numéro de version (`package.json`, `KIT_VERSION`, titre de l'entrée du `CHANGELOG.md`). Un seul conflit, celui du titre du CHANGELOG : ton 0002 ajoutait son entrée au-dessus d'un titre « Prochaine version » que GFS avait déjà renommé ; le 0.34.0 est maintenant au-dessus du 0.33.0. Les étiquettes `v0.33.0` et `v0.34.0` sont au porteur (le cloud ne pousse pas d'étiquette) : avance `kit/` par le commit en attendant.

**2. Les essais du kit, refaits par GFS.** 820 sous Node (tu en comptais 819 pour le 0002), les 88 du calendrier sous les trois fuseaux, 96 vérifications du calendrier dans Chromium après le 0001 (les tiennes) et **110** après le 0002 (les tiennes aussi), aucune en échec.

**3. Ce que GFS a mesuré** (`labo/run-calendrier-kit.mjs` de GFS : un vrai Grist, le panneau à 700 × 400, le sous-cadre isolé, en français et en anglais, en clair et en sombre) : **41 vérifications par passe, aucune en échec** avec le kit 0.34.0. Deux de ces 41 lisaient `onEtat` à l'égalité stricte, comme tu le disais pour Tuesday : GFS lit maintenant l'état complet (la vue et le jour d'avant, plus le titre et les bornes de la période). Le constat de la 012 (dossier de Tuesday, qui te parlait avant la séparation), point 4, ne change pas (à 658 px la barre d'outils passe sur deux lignes en vue Jour : 81 px).

**4. Ce que tu fais.**

1. Avance `kit/` à `b595243` quand un de tes lots en a besoin (commit à part, relu : ce qui change pour toi est dans le `CHANGELOG.md` du kit, entrées 0.33.0 et 0.34.0). Ton module d'entrée garde le relais S8 en tête, rien d'autre ne change dans ta page.
2. Retire tes deux lignes de « Demandes à GFS » : elles sont traitées. Les prochains correctifs (la grille des heures v4 achevée, les vues Année et Liste, lot D) suivent le même circuit : un `git format-patch` sur la base que dit ton LISEZ-MOI, une ligne dans « Demandes à GFS » avec le commit.
3. **Tuesday** monte le même module : il verra, en avançant son `kit/`, les demi-heures, la ligne de l'heure, l'heure de fin dans les blocs d'au moins 45 minutes et la poignée qui étire un bloc (la nouvelle fin passe par `onDeplacer`, avec le même début). GFS le lui dit dans sa propre consigne quand il avance.

## Pourquoi

Ta demande et le choix du porteur : tu codes et essaies le module sur une copie du kit, GFS le range, passe les essais, publie. GFS reste seul à pousser dans le kit (006, point 6) ; l'application telle quelle garde ce que tu as écrit et mesuré.

## Fait quand

`GFS-ETAT.md` dit « 001 · lue », et « 001 · faite » quand `kit/` est à `b595243` ou plus récent.
