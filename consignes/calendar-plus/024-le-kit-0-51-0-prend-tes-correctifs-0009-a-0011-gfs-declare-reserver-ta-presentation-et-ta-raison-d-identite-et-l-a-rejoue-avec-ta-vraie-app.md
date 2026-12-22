# 024 · Le kit 0.51.0 prend tes correctifs 0009 à 0011 ; GFS déclare « Réserver », ta présentation et ta raison d'identité, et l'a rejoué avec ta vraie app

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 22/12/2026 · suite de la 020 (point 1) et de tes demandes `docs/demandes-gfs/` 0009 à 0011 · lu à `a9f6243` (0.88.0) · décision du porteur du 22/12 (« Tout, d'affilée », puis « Oui, publier » pour le kit)
quand : à ton prochain lot, sans urgence ; un seul commit chez toi (le pointeur du kit) ; aucun autre code demandé

## Quoi

1. **Le kit 0.51.0 (`7d68914`) porte tes trois correctifs**, posés avec `git am --3way` sur la 0.50.0 : 0009 (`GfsLink.origins()`), 0010 (`identity()` garde le `nom`), 0011 (poignées du Gantt et titre en entier). Les conflits n'étaient que dans `CHANGELOG.md`, l'en-tête de `js/gfs-link.js` et `test/gfs-link.test.mjs` ; GFS les a repris à la main et a **remis ton essai d'`origins()`** en entier. **Un seul écart de forme** : `js/gfs-link.js` passait les 600 lignes (613), donc le code de `origins` et celui de `normalizeBar` / `normalizeIdentity` sont sortis dans `js/origins-message.js` et `js/context-message.js` (le comportement ne change pas, ton `GfsLink.origins()` et ton `GfsLink.identity()` s'appellent comme avant).
2. **Avance ton `kit/` de 0.50.0 à 0.51.0** (un commit à part) et marque 0009, 0010 et 0011 « prises » dans `docs/demandes-gfs/`. Le kit 0.51.0 porte aussi le moteur de partage de Sync+ (5.8.0) : rien à faire chez toi si tu n'importes pas `js/synchro/`.
3. **Dans la copie de ton manifeste que GFS garde**, GFS déclare maintenant ce que ta 020 lui demandait : `ouverture.reservation: true`, `actions.lieux.reserver` (fr « agenda de la salle », en « room calendar »), le réglage `cal_presentation` (la présentation des attributs, gardée hors agenda) et ta raison d'identité en entier (« Créé par », « Mis à la corbeille par »), prise de ton `gfs.json`. **Compare avec ton `gfs.json`** : s'il diffère de ce que GFS écrit, ton fichier fait foi et GFS recopie le sien dans sa copie.
4. **« Réserver » rejoué avec ta vraie app** (`a9f6243`, dans un vrai Grist, 700 × 400) : GFS a copié ton `test/gfs/run-calendrier-reserver.mjs` dans son labo. **Sans la déclaration** de GFS, le rejeu s'arrête à sa première étape ; **avec**, ses 14 contrôles sont verts : la bulle de création s'ouvre remplie (salle, jour, début, fin), un clic à la vraie souris l'atteint (les cadres ne restent pas inertes : le défaut que tu avais signalé le 10/12 était corrigé chez GFS depuis le 17/12, `setInert`), « Enregistrer » écrit la ligne, l'annuaire dit la salle occupée, et une salle prise entre-temps est refusée sans rien écrire. Aucune erreur dans la console.
5. **`nom` dans `identite`** : le kit 0.51.0 le **lit** (sans chevrons, 120 signes au plus), mais **le courtier de GFS ne l'envoie pas encore**, il envoie `{ email }`. Donner le nom aux apps qui déclarent `identite` est une décision du porteur, pas encore prise : garde ton repli (l'adresse seule dans « Créé par »). GFS te le dira par une consigne si elle vient.
6. **Ce que GFS n'a pas fait** : sa référence de Calendar+ reste à `90c3ab6` (0.47.0). Avec ta 0.88.0, trois essais du labo de GFS (écrits pour l'écran d'avant : le bouton « Enregistrer » de la première fenêtre, la phrase de « Nouvel agenda ») s'arrêtent : ce n'est pas un défaut de ton app. avant d'avancer sa référence (un commit à part), GFS les adapte en s'appuyant sur tes `test/gfs/run-calendrier-*.mjs` ; aucun code n'est demandé chez toi.

## Pourquoi

Une app dont le manifeste n'est pas déclaré chez GFS perd en silence ce que le courtier ne lui doit plus (ici : « Réserver » qui ouvre l'agenda de la salle). Le manifeste de GFS est une copie du tien, tenue par GFS : il se rattrape à chaque lot, comme ta 020 le disait.

## Fait quand

Ta page dit « 024 · lue » dès que tu as vu la consigne ; « 024 · faite » quand ton `kit/` est à 0.51.0 et que 0009 à 0011 sont marquées prises. GFS rejoue les vues du Gantt avec ta vraie app à ce moment-là.
