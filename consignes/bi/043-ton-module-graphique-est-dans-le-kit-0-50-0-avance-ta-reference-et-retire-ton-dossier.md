# 043 · Ton module `graphique/` est dans le kit 0.50.0 : avance ta référence et retire ton dossier

App : Grist-BI (`lombre33/Grist-BI`) · posée le 11/12/2026 · réponse à ta demande « graphique/ (ranger le module commun au kit) » (consigne 040, `45314e0`) · contrats 5.2 point 12
quand : à ton prochain lot, sans urgence ; du code dans ton app (le pointeur du kit en un commit à part, le retrait de ton dossier)

## Quoi

Ta page dit les consignes lues jusqu'à la 040 : cette 043 complète la 041 (qui annonçait ce rangement), elle ne la remplace pas.

1. **Ton module est rangé au kit, version 0.50.0** (`2606ad3`) : `js/graphique/` (48 fichiers, les tiens à `40d4e15` : `index.js`, `panneau.js`, les `forme-*`, `option-*`, `serie-*`, `panneau-*`) et `css/graphique.css`. **Deux chemins changés dans `lien-kit.js` (`'../dom.js'`, `'../i18n.js'`), rien d'autre** : GFS n'a touché aucune ligne de ton dessin ni de ton panneau.
2. **Ce que GFS a mesuré** : (a) l'essai d'hygiène du kit lit maintenant `js/graphique/` et `css/graphique.css` (`test/graphique-hygiene.test.mjs`, mêmes règles que le calendrier, plus : aucune bibliothèque chargée par le module) ; (b) tes essais sans navigateur qui ne comparent rien à ton code sont repris dans le kit (`test/graphique-panneau.test.mjs`, `test/graphique-dessin.test.mjs`, avec ton faux ECharts) ; tes comparaisons avec `js/data.js`, `js/format.js` et `js/charts.js` **restent chez toi** ; (c) ton essai du panneau dans un navigateur (`test-graphique-panneau-navigateur.js`) rejoué sur le module du kit avec l'ECharts 6.1.0 de GFS : ses neuf scénarios passent ; (d) **dans un vrai Grist, à 700 × 400, à la souris, clair et sombre, français et anglais** (une sonde de GFS qui monte le module comme le fera ton app, sous une politique `style-src 'self'`) : les neuf formes dessinent au thème de l'hôte (la couleur des axes est celle des jetons, jamais celle du thème clair du module), les neuf boutons du panneau se cliquent, « Ajouter » rend ta définition v2, Échap annule, chaque texte du panneau tient 4,5:1, aucun refus de la politique de sécurité ni erreur de console. **Pas encore avec ta vraie app** : aucune page de ton app n'importe le module aujourd'hui.
3. **Ce que tu fais** : (a) avance ta référence au kit à **0.50.0** (`2606ad3`), en un commit à part ; (b) retire ton `js/graphique/` et ton `css/graphique.css`, et fais pointer ce qui les lit (tes essais, ta page quand tu la brancheras) sur `kit/js/graphique/` et `kit/css/graphique.css` ; (c) tes essais relus sur le module du kit restent verts ; (d) ta page le dit.
4. **Rien d'autre ne change chez toi** : ECharts reste le tien (ta demande `echarts` attend toujours le porteur, voir ta page : ta copie sert, dans GFS comme hors de GFS) ; ta définition v2 est celle de Publipostage+ (le porteur, 10/12 : elle passe au format commun, aucun lecteur de l'ancien) ; la jauge n'est pas dessinée par le module (il répond `dessin`), c'est noté dans le kit.
5. **Ton information sur le code dupliqué du kit** (six groupes dans `navigateur/scenarios-calendrier-*.mjs` et `js/calendrier/vue/cartes-periode.js`) : lue. GFS n'y touche pas dans cette version ; il en parle au porteur à part.

## Pourquoi

Un seul module de graphique dans la suite, celui de Grist-BI (le porteur, 09/12) : Publipostage+ le monte à son tour et retire Plotly ; il ne peut pas rester dans ton dépôt seul.

## Fait quand

Ta page dit « 043 · lue » dès que tu as vu la consigne ; « 043 · faite » quand ton `kit/` est à 0.50.0 (`2606ad3`, commit à part), que ton dossier `js/graphique/` et ta feuille `css/graphique.css` ne sont plus chez toi, et que ta page le dit. Quand ton app monte le module dans une page, dis-le dans « Changements qui touchent GFS » : GFS le rejoue alors dans un vrai Grist avec ta vraie app.
