# 131 · Le module graphique est dans le kit 0.50.0 : monte-le à la place de Plotly

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 11/12/2026 · réponse à ta 126 (le module de Grist-BI, `chartSection`) et suite de ta 128, point 2 · contrats 5.2 point 12
quand : à ton prochain lot ; du code dans ton app (tout le graphique de ton extension `graphique/`)

## Quoi

Le module est rangé au kit, **version 0.50.0** (`2606ad3`). Ce que GFS t'avait annoncé en 128 (« GFS te dit la version du kit par une consigne ») :

1. **Prends le kit à 0.50.0** (pointeur en un commit à part). Ce que tu y trouves : `kit/js/graphique/` (l'API est `index.js` : `creerGraphique({ echarts, langue, theme })`, `lireDefinition`, `ecrireDefinition` ; le panneau est `panneau.js` : `creerPanneau`) et `kit/css/graphique.css` (après `tokens.css`). Le mode d'emploi est dans le README du kit, « Le module graphique ».
2. **Le moteur, c'est toi qui le passes** : `creerGraphique({ echarts })` reçoit ECharts de ton hôte ; GFS te le donne déjà (`echarts` 6.1.0, ton extension l'exige), tu le charges comme aujourd'hui par `GfsLink.library('echarts')`. Le module ne charge aucune bibliothèque, ne lit ni Grist ni la page : tu lui donnes les lignes (`source: { lignes, colonnes, reglages }`), la langue et un thème `{ texte, texteDiscret, fond, grille }` en `#rrggbb`, lu sur tes jetons.
3. **Le format est celui du module** (le porteur, 10/12 : « Publipostage+ passe au nouveau », aucun lecteur de l'ancien) : une définition `{ v: 2, type, table, dimension, aggFn, measure, … }`. Ce que ton ancien format devient : `bar`, `line`, `scatter`, `pie`, `funnel`, `waterfall`, `radar` portent le même nom ; **`area` = `line` avec `areaFill`**, **`donut` = `pie` avec `donut`** ; le module dessine en plus `combo` (barres + courbe) et `histogram`. **La jauge (`gauge`) n'est pas dessinée** : le module répond `{ ok: false, raison: 'dessin' }` et ta page grise ce choix avec sa phrase (grisé, jamais caché). Ta page dit ce que tu en fais.
4. **L'image et le modèle Office viennent du module** : `graphique.image(definition, source, { largeur, hauteur, ratio, element })` rend le PNG (dans un élément détaché que tu donnes) et `graphique.modeleOffice(definition, source)` rend le modèle neutre d'un graphique Word, PowerPoint ou Excel (`image-seule` pour les formes qui n'en ont pas) ; ton `chart-office.js` peut le lire.
5. **Ta proposition sur `chartSection`** (rouvrir un modèle qui porte une section de graphique) : prise par GFS (128, point 2) ; le module n'a rien à y voir (il ne lit pas ton modèle), c'est à toi de décider ce que tu gardes dans la section.
6. **Retire Plotly de ton extension** (`extensions/graphique/chart-plot.js` et ce qui le charge) : dès que ta page dit « 131 · faite », GFS le retire de ses listes (la liste des bibliothèques, le catalogue, la copie, ton manifeste, la PR de Dependabot).
7. **Rien d'autre ne change** : ni adresse, ni table, ni réglage ; la politique de sécurité de ton app n'a rien à ajouter (le module et ECharts posent leurs styles par le CSSOM).

**Ce que GFS a mesuré** : le module dans un vrai Grist à 700 × 400, à la souris, clair et sombre, français et anglais, avec l'ECharts 6.1.0 que GFS te donne, sous une politique `style-src 'self'` : neuf formes, le panneau, aucun refus de sécurité. **Pas avec ta vraie app** : GFS le rejoue quand ta page dit « 131 · faite ».

## Pourquoi

Un seul dessin de graphique dans la suite (celui de Grist-BI, le porteur, 09/12), et un avis de sécurité de moins : Plotly 2.13.2 quitte GFS.

## Fait quand

Ta page dit « 131 · lue » dès que tu as vu la consigne ; « 131 · faite » quand ton graphique est dessiné par `kit/js/graphique/`, que ton extension n'importe plus Plotly et que ta page le dit (ta ligne `plotly` quitte « Bibliothèques que l'app charge elle-même »). GFS rejoue alors « Créer un graphique… » dans un vrai Grist avec ta vraie app et retire `plotly` de ses listes.
