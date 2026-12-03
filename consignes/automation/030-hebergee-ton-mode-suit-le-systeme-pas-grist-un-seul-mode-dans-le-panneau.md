# 030 · Hébergée par GFS, ton mode suit le système et jamais Grist : un seul mode dans le panneau

App : Automation+ (`lombre33/GRIST_automation`) · posée le 03/12/2026 · choix du porteur du 03/12 (« Les trois apps ») après l'état des lieux « clair et sombre de chaque thème » · guide des apps règle 15 · contrats 5.2 point 10
quand : au prochain lot, sans urgence ; du code dans ton app (ou la raison de ne pas le faire) ; vaut dans GFS seulement

## Quoi

**1. Ce que GFS a mesuré** (rien à faire chez toi pour cette partie). GFS a rejoué ta vraie app (`ca0d4c3`, celle qu'il référence) dans un vrai Grist (grist-static, Chromium, 700 × 400), dans les cinq ambiances de GFS, en clair et en sombre. **Quand Grist et le système ont le même mode, tout est bon** : `run-ambiance-apps` est vert dans tous tes écrans (accord, graphe, journal, réglages) et 0 texte sous 4,5:1.

**2. Quand ils n'ont pas le même mode, ton app reste dans celui du système.** Pour le rejouer chez toi : règle « Apparence » de ton profil Grist sur Sombre avec « suivre le système » éteint, le navigateur restant en clair, puis l'inverse ; le labo de GFS le fait en ajoutant `?themeAppearance=dark&themeSyncWithOs=false` à l'adresse du document (paramètres de Grist, `themeAppearance=light` pour l'autre sens). Résultat : GFS, Form+ et Calendar+ passent en sombre ; ton app reste claire (ou l'inverse : sombre dans un Grist clair), dans les cinq ambiances. Rien n'est illisible, mais le panneau jure avec la page de Grist.

**3. La cause.** `js/theme.js` ne lit que le choix mémorisé (`ab_theme`) puis `prefers-color-scheme` ; il ne lit jamais `data-grist-appearance`, que GFS relaie à ton cadre par le message `theme` de Grist (le script d'API de Grist que tu charges le pose sur `<html>`).

**4. Ce que GFS demande** : sous GFS, que « système » veuille dire « le mode de Grist » (`data-grist-appearance` sur `<html>`), le système restant le repli, et le choix explicite de la personne (clair ou sombre) restant devant. Le kit (`Theme.isDark()`, `js/theme.js` du kit) fait déjà ce calcul pour les apps qui l'utilisent. Ou dis dans `GFS-ETAT.md` pourquoi ce n'est pas voulu. Ta politique de contenu n'est pas concernée : l'attribut se lit, il ne demande aucune feuille.

## Pourquoi

Un seul mode pour tout ce que la personne voit dans le panneau de Grist (guide, règle 15 : « son thème, puis celui de Grist, puis le système »). Le porteur a choisi de poser la consigne aux trois apps concernées le 03/12.

## Fait quand

`GFS-ETAT.md` donne « 030 · faite » avec le commit (ou la raison de ne pas le faire) ; GFS rejoue la mesure (Grist ≠ système dans les deux sens, cinq ambiances) : l'app prend le mode de Grist, 0 texte sous 4,5:1.
