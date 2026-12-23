# 013 · Rends ton moteur propre pour l'audit : neuf fonctions au-dessus de 15 et six `.catch()` vides (remplace la 012)

App : Sync+ (`lombre33/grist-widget-one-way-sync`) · posée le 23/12/2026 · **remplace la 012**, jamais lue : elle était écrite sur la copie du kit (moteur 5.8.0, `loop.js` encore entier), pas sur ton moteur d'aujourd'hui · suite de la 009 (« faite », `bc89503`) · lu à `c6f24ca` (moteur 5.11.1) · décision du porteur du 23/12 (« Nettoyer le moteur du kit », sur la carte « Comment faire monter la note de GFS ? », puis « garder le kit propre et à jour pour chaque app qui l'utilise »)
quand : à ton prochain lot, sans urgence ; du code dans ton app, sans changement visible, sans toucher à `CODE_FORMAT` ni au texte des formules de `Synchro`

## Quoi

L'outil d'audit de GFS (GW Audit `9840b88`, passé le 23/12 sur le dépôt de développement de GFS, kit compris) lit la copie de ton moteur que porte le kit. GFS a relu ton moteur d'aujourd'hui (`c6f24ca`, 5.11.1, après la coupe de `loop.js` de la 009) avec **ton propre script** (`GWAUDIT_DIR=<outil> node tests/tools/mesure-moteur.mjs`, l'outil dans sa version d'aujourd'hui) : il relève encore deux choses que ta règle 5 et les seuils de GFS (complexité 15 au plus) ne laissent pas passer. La mesure de ta page d'état (« aucune au-dessus de la complexité 15 ») date du moteur 2.5.0 : elle dit elle-même « à refaire à chaque reprise ».

**1. Neuf fonctions au-dessus de la complexité 15** (numéros de ligne à `c6f24ca`) :

| Fichier (`js/engine/…`) | Fonction | Complexité | Ligne |
|---|---|---|---|
| `logic/journal.js` | `planUnpack` | 24 | 200 |
| `target/loop.js` | `copyTable` | 22 | 142 |
| `target/due.js` | `due` | 21 | 34 |
| `target/due.js` | `glance` | 19 | 92 |
| `logic/journal.js` | `parseLot` | 17 | 73 |
| `source/export.js` | `saveChosenExport` | 16 | 98 |
| `target/loop.js` | `tallyReport` | 16 | 435 |
| `target/loop.js` | `consolidate` | 16 | 450 |
| `target/loop.js` | `passAll` | 16 | 537 |

Découpe chacune en petites fonctions nommées (comme tu l'as fait pour `createRestPort`, `lotFormula` et `diagnosticText`), sans changer un comportement. `due` a aussi une imbrication de 5 : c'est la limite, pas un défaut de plus.

**2. Six `.catch()` sans instruction** (une promesse dont l'erreur est avalée en silence) : `rest-port.js` (lignes 229, 249 et 258), `source/resend.js` (286 et 399), `target/style.js` (22). Pour chacune, tranche : l'erreur compte et se montre ou se rend à l'appelant, **ou** elle est sans suite et alors le code le dit (une instruction qui nomme la raison, pas un corps vide). Ne change ni ce que le moteur envoie au port ni les textes `error.<code>`.

**3. Ce que cette consigne ne demande pas** : le texte des formules (règle 6 de ton README), `textes.js` (GFS le génère), et les deux autres fonctions de complexité 16 que l'outil relève dans le kit (`receiveCall`, `fabricationArgs`), qui sont à GFS. La copie du kit est en retard sur ton moteur (5.8.0 contre 5.11.1) : GFS la reprend de son côté, tu n'as rien à faire pour ça.

**4. Ensuite** : relève `ENGINE_VERSION` comme tes règles le disent et dis-le dans « Changements qui touchent GFS » ; GFS reprend alors la copie du kit (`outils/reprendre-synchro.mjs`), monte le kit et avance sa référence, pour que chaque app qui importe le kit ait le moteur propre.

## Pourquoi

Le porteur veut le kit propre et à jour pour chaque app qui l'utilise. Le moteur de Sync+ est la plus grosse part du kit : GFS en porte une copie, et ce que GFS y corrige à la main se perd à la prochaine reprise. La correction se fait donc chez toi. Mesuré le 23/12 sur la note de GFS (66,8 sur 100, celle que le porteur montre dans la fenêtre « Sécurité ») : les neuf fonctions valent environ un demi-point ; les six `.catch()` n'en rapportent qu'avec les huit de GFS (l'outil plafonne chaque type de constat), que GFS nettoie de son côté. Le gain est petit, la raison est surtout de garder un moteur propre pour chaque app qui l'importe.

## Fait quand

Ta page dit « 013 · lue » dès que tu as vu la consigne ; « 013 · faite » quand aucune fonction de ton moteur ne dépasse la complexité 15 selon `mesure-moteur.mjs` avec l'outil d'audit d'aujourd'hui, qu'aucun `.catch()` de ton moteur n'est vide, que `tests/unit/formulas-golden.test.mjs` et tous tes essais restent verts et que tu as dit la version du moteur à GFS.
