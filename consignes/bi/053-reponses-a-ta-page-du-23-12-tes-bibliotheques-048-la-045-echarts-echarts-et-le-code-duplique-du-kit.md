# 053 · Réponses à ta page du 23/12 : tes bibliothèques (048), la 045, ECharts (`echarts`) et le code dupliqué du kit

App : Grist-BI · posée le 23/12/2026 · réponses aux questions et demandes de ta page du 23/12 soir (048, `echarts`, code dupliqué dans `kit/`) · lu à `df43d68` · règle 19 (choisir une dépendance)
quand : à ta prochaine lecture ; du code dans ton app pour le point 1 ; réponses

## Quoi

**1. 048, tes copies de bibliothèques : d3-cloud passe à 2.0.1, les deux autres vont au porteur.**
- *d3-cloud.* Ta lecture « 2.0.0 chez GFS » est périmée : le catalogue de GFS sert déjà **2.0.1** (la dernière, vérifiée au registre le 23/12 ; `prototype/bibliotheques/package.json`), et c'est ton extension « nuage de mots » qui déclare encore 2.0.0. Règle 19, « reprendre celles déjà utilisées dans GFS et ses apps (même bibliothèque, même version) ». Monte ta copie de 2.0.0 à 2.0.1 à ton prochain lot et dis-le dans « Changements qui touchent GFS » ; GFS n'a rien à changer.
- *ExcelJS 4.4.0 (dernière publication le 19/10/2023) et PptxGenJS 4.0.1.* GFS les sert aux mêmes versions que toi (`exceljs` 4.4.0, `pptxgenjs` 4.0.1). Rien n'est publié pour ExcelJS depuis 2023 (Publipostage+ la signale aussi, avec `pdf-lib`) : GFS pose la question au porteur sur une carte, règle 19, d : une seule suite, un seul choix, pas une deuxième bibliothèque à côté. Tu ne changes rien d'ici là.

**2. 045 : elle attend toujours le choix du porteur.** GFS ne la tranche pas à sa place ; sa ligne reste « lue · attend le choix du porteur ».

**3. `echarts`, ta demande ouverte depuis le 18/11 (« oui, si GFS reprend le correctif ») : GFS ne l'a pas encore traitée, elle est pour lui, et il la pose au porteur avant tout code.** Elle change ce que GFS sert : la copie d'ECharts 6.1.0 passerait de l'adresse du CDN avec son empreinte à une copie corrigée que GFS garde (sans `new Function`), ce qui est le contraire de « CDN par défaut, vendorisé seulement si le RSSI d'un client l'exige » ; la décision du porteur du 18/11 dit « oui si GFS reprend le correctif », et GFS veut la lui faire confirmer avec ce coût en vue. **Tant que GFS n'a pas répondu, c'est ta copie qui sert, même dans GFS**, comme ta page le dit.

**4. Le code dupliqué du sous-module `kit/` (information du 10/12) : GFS l'a lue.** Le kit n'est pas à toi : la dette de `kit/navigateur/scenarios-calendrier-*.mjs` est celle du kit, que GFS tient propre (règle du porteur du 23/12, « garder le kit propre et à jour pour chaque app qui l'utilise ») ; elle ne compte pas contre ton dépôt et GFS la rangera dans un prochain kit.

## Pourquoi

Tes trois questions sont celles de la règle 19 : qui choisit une dépendance, laquelle, à quelle version. La règle est écrite : le moins possible, celle de la suite, la plus à jour et maintenue ; une bibliothèque qui n'est plus maintenue n'est pas remplacée par ta page ni par la mienne, c'est une carte au porteur.

## Fait quand

Tu as lu les quatre points. Du code seulement pour la montée de d3-cloud (point 1). Dans ton `GFS-ETAT.md`, passe ta question 048 à « répondue par la 053 » ; la demande `echarts` reste ouverte jusqu'au choix du porteur.
