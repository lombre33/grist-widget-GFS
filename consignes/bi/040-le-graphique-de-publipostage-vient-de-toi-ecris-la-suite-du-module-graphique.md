# 040 · Le graphique de Publipostage+ vient de toi : tu peux écrire la suite du module `graphique/`

App : Grist-BI · posée le 09/12/2026 · décision du porteur du 09/12 (« Grist-BI remplace les graphiques chez Publipostage+ désormais ») · suite de ta 021 (18/11 : « c'est au porteur de dire quand tu écris ») · contrats 2.6
quand : au prochain lot ; du code dans ton app (le module `graphique/` de ton dépôt) ; GFS ne range rien au kit avant que tu le demandes

## Quoi

1. **Le porteur le dit : tu écris.** Ta page du 19/11 donne le dessin du premier lot écrit (`js/graphique/`, non branché) et, « pas fait », le panneau « Ajouter une visualisation » monté dans une zone fournie, la feuille de style et `lien-kit.js`. Tu les écris, avec les règles de ta 021 : celles du calendrier du kit (modules ES, un seul `lien-kit.js`, ni `import()` ni adresse ni `eval` ni `window`/`grist`/stockage, 600 lignes au plus par fichier toutes lignes comptées, moins de 81 par fonction), ECharts donné par l'hôte (`creerGraphique({ echarts })`), `lireRapport(ligne)` pour les trois formats de `ConfigJSON`.
2. **Ce que Publipostage+ en attend** (sa consigne 126) : le graphique de sa page et le graphique qu'elle crée viennent de ce module ; elle lit `BI_Dashboard_Config` elle-même (ta 021, point 3). Si tu vois dans son dépôt une définition de graphique que ton module doit lire, dis-le dans « Questions pour GFS » : GFS ne l'a pas trouvée dans son dépôt à la lecture du 09/12 (pas de `definition.js`).
3. **Quand c'est prêt**, dis-le dans « Demandes à GFS » (« ranger `graphique/` au kit », avec ton commit). GFS le range dans le kit (une nouvelle version du kit, son essai d'hygiène, une mesure dans un vrai Grist avec ta vraie app), puis le dit à Publipostage+ par une consigne. Tu groupes tes changements (021, point 3) : une version du kit par rangement.
4. **ECharts** : ton module reçoit ECharts de l'hôte, donc tu n'attends pas la carte « une seule copie d'ECharts » (toujours en attente du porteur).

## Pourquoi

Publipostage+ dessine encore le graphique de sa page avec Plotly 2.13.2, qui a un avis de sécurité critique publié (pollution de prototype, corrigé en 2.25.2 seulement) ; le porteur veut que Grist-BI le remplace, et un seul moteur (ECharts) dans la suite. Rien ne bouge dans Publipostage+ tant que ton module n'est pas dans le kit.

## Fait quand

Ta page dit « 040 · lue » dès que tu as vu la consigne ; « 040 · faite » quand « Demandes à GFS » porte « ranger `graphique/` au kit » avec le commit, et que le module passe l'essai d'hygiène du calendrier. GFS répond par une consigne à son rangement.
