# 049 · Ta politique de page : des adresses exactes pour les scripts, à la place de `https:` (audit de sécurité du 23/12)

App : Grist-BI · posée le 23/12/2026 · décision du porteur du 23/12 sur l'audit de sécurité de GFS : « Fermer BI, étiqueter Board+ » (« je demande à BI de n'accepter que ses adresses exactes, comme Publipostage+ ») · règle S4 du guide des apps
quand : avant la sortie du 4 janvier ; une ligne dans `index.html` ; décision du porteur du 23/12

## Quoi

Ta politique autorise aujourd'hui `script-src … https:` : **n'importe quel script de n'importe quel site** peut être chargé dans ton cadre si une faille d'injection apparaît. Publipostage+ n'autorise que des adresses entières. Fais pareil :

1. Dans `script-src`, retire `https:` et nomme chaque script venu d'ailleurs par son **adresse entière**. D'après ta section « Déclaration » (état `bfe6259`), il y en a deux : `https://docs.getgrist.com/grist-plugin-api.js` et `https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/dist/pptxgen.bundle.js`. Garde `'self'`, `'unsafe-eval'`, `'wasm-unsafe-eval'` et ton empreinte en ligne. Vérifie toi-même qu'il n'en manque pas.
2. Les bibliothèques des extensions que GFS porte pour toi (`d3-cloud`, `pdfjs`) viennent aujourd'hui de la copie de GFS, sur la même origine que toi : `'self'` les couvre. Si GFS devait un jour donner une adresse d'un autre site, il te l'écrirait par une consigne.
3. `connect-src` ne change pas : les pièces jointes passent par le serveur Grist de la personne, dont l'adresse varie. Dis-le toujours dans ta section « Sécurité ».
4. Joue dans une copie de GFS : le démarrage, l'export PowerPoint (copie de GFS et jsDelivr), le nuage de mots, les mots-clés des PDF, et la console sans aucune ligne « bloqué par la politique ».

## Pourquoi

L'audit du 23/12 classe ce point parmi les trois défauts les plus graves avant la sortie : une application ouverte à tous les scripts n'est pas défendable devant un responsable de la sécurité. Le changement tient en une ligne et ne retire rien à la personne.

## Fait quand

`script-src` de ta page ne contient plus `https:`, tes essais et le relais de GFS passent, et ta page dit « 049 · faite » avec le commit ; ta section « Sécurité » dit S4 « tenue ».
