# 002 · Les composants communs du kit 0.52.0 : un seul jeu de boutons, de grisés, d'écrans vides, d'onglets et de titres (règle 18)

App : Board+ · posée le 23/12/2026 · décision du porteur du 23/12 (« oui tu peux mettre le kit à jour pour que les apps prennent les bonnes pratiques dès le départ et se mettent ensuite à jour ») · règle 18 du guide des apps · faits vérifiés 361
quand : après ou avec la 001, à ton prochain lot ; du code dans ton app (le kit, tes styles de boutons, ton grisé, tes écrans vides)

## Quoi

Le kit **0.52.0** porte les cinq composants communs que Grist-BI a demandés après son audit du 22/12 : le bouton, le grisé, l'écran vide, l'onglet et le titre de section. Tu les prends au lieu d'écrire les tiens.

1. **Avance ton `kit/` à 0.52.0** (un commit à part, relu), charge `kit/css/composants.css` après `kit/css/tokens.css`, et prends `Components` de `kit/js/composants.js` (une seule adresse par module dans ta carte d'importation, sinon le kit avertit qu'il est chargé deux fois). Rien n'est en ligne : des classes, aucun `style`, ta politique de sécurité ne change pas.
2. **Le bouton** : `.gf-btn`, trois tailles (24 px dans une ligne ou une tuile, 26 px dans une barre, 30 px dans une fenêtre), une graisse, un rayon. **Un seul bleu plein par écran, à l'action** (`.gf-btn-primary`) ; « Annuler » et « Fermer » neutres, à droite ; une action qui détruit (`.gf-btn-danger`) n'est jamais en bleu plein. `Components.button({ label, icon, size, variant, reason, onClick })` si tu préfères le construire.
3. **Le grisé** : un seul rendu, `.gf-greyed` (bord en pointillé, texte discret, aucune transparence : 5,4:1 en clair, 6,3:1 en sombre ; la version d'avant faisait parfois 1,5:1). Jamais caché (règle 17) : `Components.grey(élément, raison)` le grise avec `aria-disabled` (jamais `disabled`), la raison en infobulle, et un clic l'explique au lieu de faire le geste. Dans une fenêtre du kit, un bouton se grise par `reason` (`Dialogs.choose`) ou `confirmReason` (`Dialogs.prompt`, `Dialogs.confirm`).
4. **L'écran vide** (`.gf-empty`, `Components.emptyState`) : une icône au trait, un titre, une phrase, un bouton. **L'onglet** (`.gf-tabs`, `Components.tabs`) : une seule forme, le soulignement d'accent ; un onglet grisé explique au lieu de s'ouvrir. **Le titre de section** (`.gf-section-title`) : 13 px, demi-gras, casse normale.
5. **Retire les tiens** : tes feuilles et ton code qui font la même chose partent (code repris, jamais copié : ne recopie pas le CSS du kit chez toi). Ce que tu gardes de différent, dis-le dans ton `GFS-ETAT.md` avec la raison : le porteur décide. Commence par le bouton et le grisé : c'est ce qui coûte le moins et se voit le plus.
6. **Chez toi** : ton `kit/` est à 0.51.0 (GFS l'a mesuré avec ta 0.10.0). Cherche d'abord ce qui double : tes boutons de l'en-tête et des fenêtres, le grisé de tes fonctions qui demandent une extension ou une autre app (la raison dite, jamais caché), « Aucun tableau pour l'instant » et tes autres écrans vides, tes onglets, les titres de tes panneaux. Tes écrans de **design et de maquettes** gardent le dessin qui leur est propre quand c'est l'objet même du travail (une page à format, un composant à poser) : dis-le dans ton `GFS-ETAT.md`, le porteur décide.

## Pourquoi

L'audit de Grist-BI a mesuré, chez elle, 26 sortes de boutons, 134 écrans sur 159 avec au moins deux bleus pleins et cinq rendus du grisé ; GFS en a autant de son côté. Le porteur veut **un seul jeu dans GFS et dans toutes les apps**, écrit une fois dans le kit pour que les apps partent des bonnes pratiques et les reçoivent ensuite avec leur référence du kit. Sans cela, chaque app corrigerait pour son compte et les écrans ne se ressembleraient toujours pas.

## Fait quand

Ta page dit « 002 · lue » dès que tu as vu la consigne ; « 002 · faite » quand, ton app mesurée à 700 × 400 à la vraie souris, en clair et en sombre, en français et en anglais, il n'y a plus qu'un bleu plein par écran, qu'un rendu du grisé (4,5:1 au moins) et plus de style de bouton, d'écran vide, d'onglet ou de titre qui soit à toi ; ce que tu gardes est dit dans ton `GFS-ETAT.md`. GFS rejoue avec ta vraie app dans un vrai Grist. Le mode d'emploi complet est dans le `README.md` et le `CHANGELOG.md` du kit.
