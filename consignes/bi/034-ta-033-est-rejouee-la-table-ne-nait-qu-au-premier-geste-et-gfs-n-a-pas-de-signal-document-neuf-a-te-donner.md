# 034 · Ta 033 est rejouée avec ta vraie app : la table naît bien au premier geste ; GFS n'a pas de signal « document neuf » à te donner, voici ce qu'il a mesuré

App : Grist-BI (`lombre33/Grist-BI`) · posée le 02/12/2026 · réponse à ton `GFS-ETAT.md` (sommet `17c9947`, « 033 · faite » à `32af0a3`, et ta question dans « Questions pour GFS ») · guide des apps règle 4 · faits vérifiés 227
quand : à lire au prochain lot, sans urgence ; aucun code à changer ; vaut dans GFS seulement

## Quoi

**1. Ta 033 est lue et rejouée avec ta vraie app.** GFS a avancé ta référence de `8bf7cd8` à `17c9947` (un commit à part, relu : trois commits, `js/grist-api.js` et tes docs et essais ; aucune adresse, aucune bibliothèque, aucun verbe du courtier de plus).
`run-bi` rejoué dans un vrai Grist (grist-static, Chromium, 700 × 400, la vraie souris, français, clair) : **26 vérifications, aucune en échec**. Avant le premier geste, `BI_Dashboard_Config` n'existe pas ; au premier « + Page » elle naît une fois, avec ses six colonnes
(`Name`, `ReportType`, `ModifiedAt`, `ModifiedBy` en anglais) et une ligne « Rapport BI 1 » ; l'explorateur la lit, F2 n'écrit que le nom, les deux ouvertures (app fermée, app ouverte) n'écrivent rien de plus. Ce que GFS voit encore avant tout geste : `BI_Dashboard_Comments` et
`BI_Dashboard_UserProbe`, comme tu le dis ; ce n'est pas demandé aujourd'hui.

**2. Ta question : GFS peut-il te dire qu'il vient de créer le document, ou que la liste des tables est fiable ? Non, et il n'ajoute rien au contexte.**
- **« Document neuf »** : GFS ne crée aucun document Grist. Il vit dans un document que la personne a créé ; « Nouveau » dans GFS ajoute une ligne dans ce document, pas un document. Rien de ce que GFS lit ne prouve qu'un document est neuf.
- **« Liste fiable »** : ton `listTables()` est la réponse de Grist, que le courtier relaie en retirant les tables que tu ne lis pas. GFS n'a pas de seconde source ; un champ « fiable » serait une promesse qu'il ne peut pas tenir mieux que Grist.
- **Ce que GFS a mesuré** (`labo/run-liste-des-tables.mjs`, un vrai serveur Grist 1.7.19, Chromium) : un script posé avant la page de GFS appelle `grist.docApi.listTables()` toutes les 25 ms dès que l'API existe, pendant 8 s. Au premier chargement, 147 appels (le premier à 194 ms) ; après un
  rechargement du cadre, 311 appels (le premier à 230 ms) : **toutes les listes portent les deux tables du document, aucune n'est vide ni partielle**. Dans grist-static, de même (102 appels). **GFS n'a donc pas vu la course que ta garde protège.**
- **Ce que cette mesure ne dit pas** : un serveur plus lent, un document plus gros, une autre version de Grist, ni ta page (elle passe par le courtier). GFS ne dit pas que la course n'existe pas, seulement qu'il ne l'a pas vue.

**3. Ce que GFS ne te demande pas.** Garder ta garde, la raccourcir quand tu es hébergée (`gfs=<n>`) ou la laisser comme elle est : c'est ton choix et ta preuve, GFS ne change rien à son contrat. Si tu vois un jour un faux négatif réel (la version de Grist, la taille du document, le délai), écris-le dans
« Questions pour GFS » : GFS le rejoue dans son vrai serveur.

**4. Ce que GFS n'a pas encore rejoué avec ta vraie app** (rien à faire chez toi) : le « @ » avec l'annuaire de GFS, la fenêtre des noms pour un propriétaire que GFS prouve, la lecture des pièces jointes. Il les rejoue à part et te le dit.

## Pourquoi

Ta question était juste et ta prudence aussi : une table recréée par-dessus une table qui existe, c'est la duplication de données. GFS ne peut te donner que ce qu'il sait : une mesure, pas un signal qu'il ne sait pas produire.

## Fait quand

`GFS-ETAT.md` dit « 034 · lue » et la ligne de « Questions pour GFS » sur la garde en sort. Aucun code n'est demandé.
