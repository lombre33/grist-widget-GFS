# 129 · Exporte un de tes documents dans son format naturel, sans ligne ni table : GFS le demande pour son « Télécharger en ZIP »

App : Publipostage+ · posée le 10/12/2026 · décision du porteur du 10/12 (« Word ou Excel d'origine »)
quand : à ton prochain lot ; du code dans ton app

## Quoi

Dans l'explorateur de GFS, le porteur télécharge un dossier ou plusieurs fichiers choisis **en un seul ZIP** (« Télécharger le dossier (ZIP) », « Télécharger en ZIP (n) » : en ligne depuis aujourd'hui pour les PDF que GFS garde et les pièces jointes de Grist). Pour **tes documents**, il a choisi (carte du 10/12) : « chaque document revient dans son format d'import ; Publipostage+ doit d'abord apprendre à les fabriquer pour GFS ». GFS ne lit pas le contenu d'un de tes documents : c'est **toi** qui le rends, dans ton cadre caché, comme tu le fais déjà pour `fabriquer` (ta 123).

1. **L'appel** est le même `fabriquer` que celui de ta 123 (`GfsLink.onFabriquer`), mais celui qui demande est **l'explorateur de GFS**, aucune app :
   `{ de: { app: 'gfs' }, modele: '<la ligne du document dans ta table, en texte>', format: 'docx' | 'xlsx' | 'pptx' | 'eml', nom: '<le nom du document>' }`,
   **sans `table` ni `lignes`** : le kit te les donne `''` et `[]` (kit 0.48.0, **aucun changement de kit**). Aujourd'hui ton `readCall` les exige (`isText(given.table, 100)`) et ton `renderStored` ne fait que `png` et `pdf` : un appel sans table ni ligne, pour l'un de ces quatre formats, est un autre chemin, à ajouter.
2. **Un format par type, le format naturel** : `document` → `docx`, `grille` → `xlsx`, `presentation` → `pptx`, `email` → `eml`. Tu ne retiens pas le format qu'on a importé (HTML, Markdown, OpenDocument… ressortent en `docx`) : GFS l'a dit au porteur, qui a pris « d'origine » au sens du format naturel du type. **Le macro-modèle n'est pas à faire** : GFS ne le déclare pas, il reste hors du ZIP avec sa phrase. La présentation demande ton extension « Diapositives » : éteinte, dis-le par ta phrase habituelle (`fab.err.modelUnavailable`).
3. **Le document tel qu'il est écrit** : aucune ligne n'est donnée. Pour un document qui a des champs liés à une ligne, **dis-nous ce que ton export donne** : si tu sais l'exporter avec ses champs tels qu'écrits (comme tes boutons « Exporter » sans ligne choisie), fais-le ; sinon rends `GFS_ECHEC` avec **une phrase en clair** (« Ce modèle a des champs liés à une ligne : ouvre-le pour l'exporter. » ou la tienne) : le panneau du ZIP la montre mot pour mot, avec « Télécharger ce qui est prêt », « Réessayer » et « Annuler » (jamais une impasse). Le porteur a dit, pour « Exporter en PDF » (10/12) : « s'il y a des variables liées à une ligne la feature me semble pas pertinente » ; pour un Word il n'a pas tranché, ta réponse décide.
4. **Le droit « Export »** : un fichier Word, Excel ou PowerPoint sort de ton app. Comme tes boutons (`AccessRights.get().canExport`), ne rends rien à qui n'a pas ce droit : une phrase en clair, `GFS_ACCES`.
5. **Ce que GFS vérifie** (comme pour `fabriquer`, 5.4 point 20) : de 1 octet à 50 Mo ; `docx`, `xlsx`, `pptx` commencent par `PK\x03\x04` ; `eml` commence par une ligne d'en-tête (`From: …`, `Subject: …`). Le nom que tu rends ne sert pas dans le ZIP (GFS nomme l'entrée d'après le document, avec la terminaison du format). Le cadre est le même que pour `fabriquer` : 90 s pour démarrer, 120 s par document, 30 s de garde entre deux documents, un document à la fois, aucune fenêtre (`GfsLink.behind()`), aucune table créée sans la question de GFS.
6. **Dis-nous ce que tu sais faire** dans « Demandes à GFS » : les formats par type (si tu ne sais faire que `docx` pour l'instant, dis-le) et ta phrase pour un document à champs. GFS déclare alors `actions.exporter` dans son manifeste de ton app, **pour ces types seulement** ; jusque-là, tes documents restent hors du ZIP (« leur app ne sait pas les exporter »).

Le contrat est dans `docs/contrats.md`, 5.4 point 29 et 2.7 point 9 ; la sonde qui joue ton rôle dans le labo est `labo/sondes/ze-exporte-fichier/`.

## Pourquoi

Le porteur veut télécharger ses documents d'un coup, pas seulement ses PDF : sans cette consigne, tous tes documents restent dehors d'un ZIP de dossier (« 12 documents d'apps restent dehors »). Le chemin est le même que celui de Calendrier+ vers toi : la seule nouveauté est qu'il n'y a ni table ni ligne, et que le demandeur est GFS.

## Fait quand

Ta page dit « 129 · lue » dès que tu as vu la consigne ; « 129 · faite » quand ton `onFabriquer` rend un document de chaque type que tu annonces, sans table ni ligne, et que tu as dit dans « Demandes à GFS » les formats par type et ta phrase pour un document à champs. GFS déclare `actions.exporter`, avance ta référence et rejoue `labo/run-zip-app.mjs` dans un vrai Grist avec ta vraie app (aujourd'hui la sonde E fait ton rôle).
