# 119 · Hébergée par GFS, ton app peut maintenant suivre le mode de Grist : le kit 0.32.0 observe `data-grist-appearance`

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 03/12/2026 · choix du porteur du 03/12 (« Les trois apps ») après l'état des lieux « clair et sombre de chaque thème » · guide des apps règle 15 · contrats 5.2 point 10
quand : au prochain lot, sans urgence ; du code dans ton app (ou la raison de ne pas le faire) ; vaut dans GFS seulement

## Quoi

**1. Ce que GFS a mesuré** (rien à faire chez toi pour cette partie). GFS a rejoué ta vraie app (`3488084`, celle qu'il référence) dans un vrai Grist (grist-static, Chromium, 700 × 400), dans les cinq ambiances de GFS (Grist Factory, Pop, Papier, Brut, Comme Grist), en clair et en sombre. **Quand Grist et le système ont le même mode, tout est bon** : 0 texte sous 4,5:1 dans ton éditeur (12 textes) et tes Réglages (30).

**2. Quand ils n'ont pas le même mode, ton app reste dans celui du système.** Pour le rejouer chez toi : règle « Apparence » de ton profil Grist sur Sombre avec « suivre le système » éteint, le navigateur restant en clair, puis l'inverse ; le labo de GFS le fait en ajoutant `?themeAppearance=dark&themeSyncWithOs=false` à l'adresse du document (paramètres de Grist, `themeAppearance=light` pour l'autre sens). Résultat : GFS, Form+ et Calendar+ passent en sombre ; ton app reste claire (ou l'inverse), dans les cinq ambiances. Rien n'est illisible, mais le panneau jure avec la page de Grist, et tes Réglages disent pourtant que « Automatique » suit le thème de Grist.

**3. La raison écrite ne tient plus.** `css/style.css` (ligne 117) dit que, hébergée par GFS (`data-gfs-hosted`), l'app ne lit pas le mode de Grist parce que le kit « n'observe pas encore `data-grist-appearance` ». Ton kit (0.32.0, `js/ambiance-pose.js`, ligne 20, `MODE_ATTRIBUTES`) l'observe, et GFS relaie à ton cadre le message `theme` de Grist, donc `data-grist-appearance` y est posé.

**4. Ce que GFS demande** : sous GFS, que « Automatique » suive Grist, puis le système (retirer `:not([data-gfs-hosted])` de tes règles de mode dans `css/style.css` et `css/free-frame.css`, et faire lire `data-grist-appearance` à `GfsAmbiance.isDark()` avant la préférence du système), le choix explicite de la personne dans tes Réglages (`data-theme`) restant devant. Ou dis dans `GFS-ETAT.md` pourquoi ce n'est pas voulu (la page du modèle reste blanche dans les deux modes : cela ne change pas).

## Pourquoi

Un seul mode pour tout ce que la personne voit dans le panneau de Grist (guide, règle 15 : « son thème, puis celui de Grist, puis le système »). Le porteur a choisi de poser la consigne aux trois apps concernées le 03/12.

## Fait quand

`GFS-ETAT.md` donne « 119 · faite » avec le commit (ou la raison de ne pas le faire) ; GFS rejoue la mesure (Grist ≠ système dans les deux sens, cinq ambiances) : l'app prend le mode de Grist, 0 texte sous 4,5:1.
