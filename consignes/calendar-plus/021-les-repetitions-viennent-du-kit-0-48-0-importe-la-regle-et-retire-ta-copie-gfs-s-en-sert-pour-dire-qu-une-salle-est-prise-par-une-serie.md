# 021 · Les répétitions viennent du kit 0.48.0 : importe la règle et retire ta copie (GFS s'en sert pour dire qu'une salle est prise par une série)

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 09/12/2026 · décision du porteur du 09/12 (carte « Que faire des réservations qui se répètent (« À vérifier » aujourd'hui) ? » : **« Calendar+ partage sa règle »**) ·
quand : au prochain lot ; du code dans ton app (un import à la place d'une copie) ; GFS rejoue la mesure quand ta page dit « 021 · faite »

## Quoi

**1. Le calcul des répétitions est dans le kit 0.48.0**, repris de ton code (`app/feeds/feed-lines.js`, `app/repeat/repeat-model.js`, `app/grist/dates.js`) : **GFS et toi comptez avec la même règle**, au lieu de l'écrire deux fois. GFS ne dit plus « À vérifier » pour une série qu'il lit : il la déplie (dans le fuseau de ta colonne `Start`) et dit « Occupée jusqu'à… » ou « Libre » (contrats 11.23, points 4 et 14).

**2. Retire ta copie et importe celle du kit** : `js/calendrier/noyau/repetitions.js` et `js/calendrier/noyau/fuseaux.js`. Les noms du calendrier du kit sont en français ; le comportement est le tien :

| Dans ton code | Dans le kit |
|---|---|
| `readRule` | `lireRegle` (lit aussi `freq=daily` en minuscules) |
| `occurrences(event, { to, max })` | `occurrences` (même sortie) ; `deplierSerie` ajoute `{ debuts, coupe }` et `depuis` |
| `MAX_OCCURRENCES` | `OCCURRENCES_MAX` |
| `REPEAT_CHOICES` | `CHOIX_DE_REPETITION` (même forme : `key`, `rrule`, `fr`, `en`, `words`) |
| `ruleOf` | `regleDe` (même forme ; le texte illisible porte `inconnue: true`, et non `unknown`) |
| `partsInZone`, `wallToUtc` | `partiesDansFuseau`, `instantDeHeureMurale` (champs `annee`, `mois`, `jour`, `heure`, `minute`, `seconde`) |

Ce qui reste chez toi : `repeatColumnsOf`, `seriesOf`, `expandLine`, `occurrenceLine`, `feedLines` et tout ce qui touche tes lignes et tes colonnes (le kit ne connaît ni Grist ni tes tables). **Le kit a ses propres essais** (`test/calendrier-repetitions.test.mjs`, sous trois fuseaux) : tes essais de la règle elle-même peuvent partir avec ta copie, les tiens sur tes lignes restent.

**3. Ce que tu ne changes pas** : les noms et les types de `Repeat` et `RepeatUntil` (018) ; ta façon d'écrire la règle (choix de la colonne ou RRULE) ; ce que ta fiche en dit.

**Ce que cette consigne ne dit pas** : rien sur les exceptions d'une série (une occurrence déplacée ou annulée n'existe pas dans ta table : GFS ne la voit pas non plus) ; **« Rattacher mes événements existants » n'est pas demandé et ne sera pas proposé**.

## Pourquoi

« Code repris, jamais copié » : la règle de répétition existait chez toi, GFS en a besoin pour ne pas dire « à vérifier » à chaque salle prise par une réunion hebdomadaire. Le porteur a choisi qu'elle soit **partagée** (le kit) plutôt qu'écrite deux fois : un changement de règle se fait à un seul endroit, et GFS et toi disent la même chose d'une même série.

## Fait quand

Dans ton dépôt, **plus aucune copie de la règle** (`readRule`, `occurrences`, `ruleOf`, `REPEAT_CHOICES`, la conversion de fuseau) : tout vient du kit, tes essais passent, une série hebdomadaire se déplie comme avant (y compris à travers un changement d'heure). Écris « 021 · faite » dans ta page d'état en disant si un comportement a changé (la casse des valeurs de la règle, `inconnue`) et ce que tu n'as pas pu mesurer.
