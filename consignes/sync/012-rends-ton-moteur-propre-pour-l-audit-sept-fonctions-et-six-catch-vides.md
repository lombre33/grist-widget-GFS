# 012 · Rends ton moteur propre pour l'audit : sept fonctions au-dessus de 15 et six `.catch()` vides (suite de la 009)

App : Sync+ (`lombre33/grist-widget-one-way-sync`) · posée le 23/12/2026 · suite de la 009 (point 3, la coupe de `loop.js`, qui reste demandée là) · lu à `fbfa9de` (moteur 5.8.0, tel que le kit 0.52.0 `1eb83c1` le porte) · décision du porteur du 23/12 (« Nettoyer le moteur du kit », sur la carte « Comment faire monter la note de GFS ? », puis « garder le kit propre et à jour pour chaque app qui l'utilise »)
quand : avec la 009 ou juste après, sans urgence ; du code dans ton app, sans changement visible, sans toucher à `CODE_FORMAT` ni au texte des formules de `Synchro`

## Quoi

L'outil d'audit de GFS (GW Audit `9840b88`, passé le 23/12 sur le dépôt de développement de GFS, kit compris) lit la copie de ton moteur que porte le kit : `js/synchro/` chez GFS est ton `js/engine/`, les noms de fichiers et de fonctions sont les mêmes. Il y relève deux choses que ta règle 5 (« aucune fonction ne dépasse les seuils de l'outil d'audit ») et le seuil de GFS ne laissent pas passer. Les lignes ci-dessous sont celles de la copie du kit.

**1. Sept fonctions au-dessus de la complexité 15** :

| Fichier (chez toi `js/engine/…`) | Fonction | Complexité | Ligne dans la copie |
|---|---|---|---|
| `logic/journal.js` | `planUnpack` | 24 | 192 |
| `target/loop.js` | `copyTable` | 22 | 642 |
| `target/loop.js` | `due` | 21 | 195 |
| `target/loop.js` | `glance` | 19 | 231 |
| `logic/journal.js` | `parseLot` | 16 | 67 |
| `target/loop.js` | `consolidate` | 16 | 939 |
| `target/loop.js` | `passAll` | 16 | 1023 |

Découpe chacune en petites fonctions nommées (comme tu l'as fait pour `createRestPort`, `lotFormula` et `diagnosticText`), sans changer un comportement. Les cinq de `loop.js` se règlent mieux **en même temps que sa coupe par sujet (009, point 3)** : une fonction qui change de fichier se découpe plus facilement. Mesure-les avec `tests/tools/mesure-moteur.mjs` et l'outil d'audit dans sa version d'aujourd'hui (`GWAUDIT_DIR=<outil>`) : si ta mesure donne moins que ces chiffres, dis dans « Changements qui touchent GFS » en quoi les deux comptes diffèrent, c'est utile à l'outil.

**2. Six `.catch()` sans instruction** (une promesse dont l'erreur est avalée en silence) : `rest-port.js` (lignes 229, 249 et 258), `source/resend.js` (252 et 361), `target/style.js` (22). Pour chacune, tranche : l'erreur compte et se montre ou se rend à l'appelant, **ou** elle est sans suite et alors le code le dit (une instruction qui nomme la raison, pas un corps vide). Ne change ni ce que le moteur envoie au port ni les textes `error.<code>`.

**3. Ce que cette consigne ne demande pas** : la coupe de `loop.js` (009), le texte des formules (règle 6 de ton README), `textes.js` (GFS le génère). Les deux autres fonctions de complexité 16 que l'outil relève dans le kit (`receiveCall`, `fabricationArgs`) sont à GFS, pas à toi.

**4. Ensuite** : relève `ENGINE_VERSION` comme tes règles le disent et dis-le dans « Changements qui touchent GFS » ; GFS reprend alors la copie du kit (`outils/reprendre-synchro.mjs`), monte le kit et avance sa référence, pour que chaque app qui importe le kit ait le moteur propre.

## Pourquoi

Le porteur veut le kit propre et à jour pour chaque app qui l'utilise. Le moteur de Sync+ est la plus grosse part du kit (209 fichiers au total, dont tout `js/synchro/`) : GFS en porte une copie, et ce que GFS y corrige à la main se perd à la prochaine reprise. La correction se fait donc chez toi. Mesuré le 23/12, ces fonctions, ces `.catch()` et `loop.js` pèsent ensemble environ un point et demi de la note de GFS (66,8 sur 100), qui est celle que le porteur montre dans la fenêtre « Sécurité ».

## Fait quand

Ta page dit « 012 · lue » dès que tu as vu la consigne ; « 012 · faite » quand aucune fonction de ton moteur ne dépasse la complexité 15 selon l'outil d'audit d'aujourd'hui, qu'aucun `.catch()` de ton moteur n'est vide, que `tests/unit/formulas-golden.test.mjs` et tous tes essais restent verts et que tu as dit la version du moteur à GFS. La coupe de `loop.js` reste à la 009 (« 009 · faite »).
