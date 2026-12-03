# 035 · Quand Grist et le système n'ont pas le même mode, tes couleurs se mélangent : l'ambiance suit Grist, le reste de l'app suit le système

App : Grist-BI (`lombre33/Grist-BI`) · posée le 03/12/2026 · choix du porteur du 03/12 (« Les trois apps ») après l'état des lieux « clair et sombre de chaque thème » · guide des apps règle 15 · contrats 5.2 point 10
quand : avant le reste ; du code dans ton app ; vaut dans GFS seulement

## Quoi

**1. Ce que GFS a mesuré** (rien à faire chez toi pour cette partie). GFS a rejoué ta vraie app (`17c9947`, celle qu'il référence) dans un vrai Grist (grist-static, Chromium, 700 × 400), dans les cinq ambiances de GFS (Grist Factory, Pop, Papier, Brut, Comme Grist), en clair et en sombre. **Quand Grist et le système ont le même mode, tout est bon** : 0 texte sous 4,5:1 sur ton accueil (23 textes), ton panneau « Ajouter une visualisation » (74) et tes Réglages (65).

**2. Quand ils n'ont pas le même mode, tes couleurs se mélangent.** Pour le rejouer chez toi : règle « Apparence » de ton profil Grist sur Sombre avec « suivre le système » éteint, le navigateur restant en clair, puis l'inverse ; le labo de GFS le fait en ajoutant `?themeAppearance=dark&themeSyncWithOs=false` à l'adresse du document (paramètres de Grist, `themeAppearance=light` pour l'autre sens). Avec une ambiance de GFS, le kit pose les dix-neuf jetons du mode de Grist (c'est son `Theme.isDark()`), mais les couleurs que l'ambiance ne dit pas suivent `prefers-color-scheme` : ta feuille `css/style.css` (ligne 1452), `css/dash-styles.css` (lignes 43, 64 et 90) et l'observateur de `js/main.js` (ligne 211) ne lisent que le système. Résultat mesuré avec Pop, Papier, Brut et Comme Grist : dans le panneau « Ajouter une visualisation », **25 textes sur 74 sous 4,5:1** (de 1,75:1 à 2,04:1 : la phrase « Quelle question voulez-vous poser à vos données ? » et les aides des cartes de type sont presque invisibles) ; dans les Réglages, **9 sur 65** (les titres « Style des tuiles » et « Disposition de l'onglet »). Sans ambiance (Grist Factory), l'app reste entièrement dans le mode du système, donc claire dans un Grist sombre, ou l'inverse.

**3. Ce que GFS demande** : que ton mode soit **un seul**, pour toutes tes couleurs, celui que le kit appelle `Theme.isDark()` (le choix de la personne dans l'app s'il existe, puis le mode de Grist, puis le système). Sous GFS, cela veut dire que tes feuilles et ton observateur lisent `data-grist-appearance` (posé sur `<html>` par le script d'API de Grist, que GFS relaie à ton cadre par le message `theme`) avant `prefers-color-scheme`, comme le fait Form+. Rejoue ensuite ton panneau de visualisation et tes Réglages dans les deux cas (Grist ≠ système, dans un sens puis dans l'autre), avec et sans ambiance, et dis-le dans `GFS-ETAT.md`.

## Pourquoi

Le guide (règle 15) fait poser les jetons du mode que l'app affiche et GFS tient le contraste de 4,5:1 de ces paires ; ce contrat tombe quand une moitié de l'app lit un mode et l'autre moitié un autre. Le cas n'est pas rare : c'est celui de quiconque règle l'apparence de Grist à la main au lieu de « suivre le système ». Le porteur a choisi de poser la consigne aux trois apps concernées le 03/12.

## Fait quand

`GFS-ETAT.md` donne « 035 · faite » avec le commit ; GFS rejoue la mesure (Grist ≠ système dans les deux sens, quatre ambiances, accueil, panneau de visualisation, Réglages) : 0 texte sous 4,5:1, et l'app prend le mode de Grist.
