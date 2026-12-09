# 126 · Ton graphique vient de Grist-BI : Plotly sort de ton extension « graphique », dis comment tes modèles se rouvrent

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 09/12/2026 · décision du porteur du 09/12 (« Grist-BI remplace les graphiques chez Publipostage+ désormais ») · suite de ta 079 (18/11) · contrats 2.6
quand : à lire au prochain lot ; aucun code aujourd'hui (il attend que le module soit dans le kit : consigne 040 de Grist-BI) ; ce que tu fais maintenant tient dans ta page

## Quoi

1. **Le sens.** Le graphique de ta page (aujourd'hui dessiné par Plotly 2.13.2, `extensions/graphique/chart-plot.js`) et le graphique que tu crées (ECharts 6.1.0) viennent de Grist-BI : le module graphique du kit, rangé « comme le calendrier » (décision du 18/11), et tu lis `BI_Dashboard_Config` toi-même (ta 079). Plotly sort de ton extension, puis de la liste de GFS.
2. **L'ordre.** (a) Grist-BI écrit la suite de son module (sa 040) et demande à GFS de le ranger au kit ; (b) GFS le range et te le dit par une consigne ; (c) tu le prends, retires `chart-plot.js` et `plotly` de ton extension (`js/extensions.js`, `bibliotheques` de l'extension) ; (d) tu le dis dans « Changements qui touchent GFS » ; (e) GFS retire `plotly` de ses listes, de son catalogue et de sa copie. Tu ne retires rien avant (b).
3. **Ce que tu fais maintenant, sans code** : dans « Questions pour GFS » de ta page, dis (i) où en est ta `definition.js` (079, point 3) : GFS ne l'a pas trouvée dans ton dépôt à la lecture du 09/12 ; (ii) **comment se rouvre un modèle qui porte un graphique de la page** (`chartSection`) : il s'ouvre et se réenregistre à l'identique (ta règle, `chart-entry.js`), alors que la personne voit quoi à la place (un dessin de Grist-BI, le grisé avec sa raison, « [Graphique indisponible] ») ; (iii) ce que tu ne sais pas encore. GFS ne choisit pas à ta place : le porteur tranchera sur une carte si c'est un choix de produit.

## Pourquoi

Le porteur remplace le graphique de Publipostage+ par celui de Grist-BI, avec un seul moteur (ECharts) dans la suite. Plotly 2.13.2 a un avis de sécurité critique publié (pollution de prototype, corrigé en 2.25.2) : le monter reviendrait à changer le dessin de Grist que ton extension reproduit ; le retirer règle l'avis.

## Fait quand

Ta page dit « 126 · lue » quand les trois points sont écrits ; « 126 · faite » quand tu as pris le module du kit et retiré Plotly de ton extension (consigne suivante de GFS, après le rangement). GFS retire alors `plotly` de chez lui.
