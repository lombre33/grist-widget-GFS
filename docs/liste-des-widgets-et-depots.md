# Les widgets du porteur et leurs dépôts

Liste de tous les widgets Grist du compte `lombre33` (dépôts publics), avec le lien de leur dépôt, leur site en ligne quand un document
l'écrit, et ce qu'ils font en une phrase. Établie le 01/12/2026 à partir de la liste des dépôts du compte, des sous-modules de GFS,
de `docs/apps.md` et du README de chaque dépôt.

- Les dépôts privés ne sont pas dans cette liste, exprès : le dépôt de GFS est public.
- « Dernier envoi » est la date du dernier push connu du dépôt, pas un numéro de version.
- Le site en ligne est l'adresse GitHub Pages que le dépôt ou un document de GFS écrit ; elle n'a pas été rouverte depuis ce fichier.
  Les quatre apps du catalogue de GFS (Publipostage+, Form+, Automation+, Grist-BI) sont servies à `lombre33.github.io/<nom du dépôt>/`
  (champ `site` de `prototype/js/apps/catalogue.js`).
- Les dépôts de l'organisation `grist-factory` sont des dépôts publics préparés par un outil, poussés depuis la machine du porteur
  seulement (jamais depuis le cloud).

## 1. Grist Factory Suite et ses apps

| Widget | Dépôt | Ce qu'il fait | Dans GFS | Dernier envoi |
|---|---|---|---|---|
| **GFS** (Grist Factory Suite) | [lombre33/grist-widget-GFS](https://github.com/lombre33/grist-widget-GFS) | le widget qui héberge les apps : courtier vers Grist, explorateur de fichiers, installation des apps, annuaire, partage | c'est lui | 01/12/2026 |
| **Publipostage+** | [lombre33/publipostageGrist](https://github.com/lombre33/publipostageGrist) | éditeur de texte et publipostage (PDF, Word, Excel, e-mail) ; ses extensions portent les diapositives | sous-module | 01/12/2026 |
| Publipostage+ (copie publique) | [grist-factory/Publipostage-Plus](https://github.com/grist-factory/Publipostage-Plus) | le dépôt public de l'organisation, préparé pour la diffusion | non | — |
| **Form+** | [lombre33/FormPlus](https://github.com/lombre33/FormPlus) | créer des formulaires complets sur des tables Grist | sous-module | 30/11/2026 |
| **Automation+** | [lombre33/GRIST_automation](https://github.com/lombre33/GRIST_automation) | créer des automatisations (déclencheurs, actions, modèles) | sous-module | 25/11/2026 |
| **Grist-BI** | [lombre33/Grist-BI](https://github.com/lombre33/Grist-BI) | tableaux de bord de business intelligence et analyse de données | sous-module | 01/12/2026 |
| **Kit Grist Factory** | [lombre33/grist-factory-kit](https://github.com/lombre33/grist-factory-kit) | le kit commun (jetons, thème, fenêtres, calendrier, moteur de partage), sans bibliothèque | sous-module | 01/12/2026 |
| **Tuesday** (nom de travail) | [lombre33/grist-wisget-tuesday](https://github.com/lombre33/grist-wisget-tuesday) | gestion de projets : Kanban, Gantt (écrit « Thusday » dans les anciens documents) | pas encore au catalogue | 25/11/2026 |
| **Calendar+** | [lombre33/grist-widget-calendar-plus](https://github.com/lombre33/grist-widget-calendar-plus) | un calendrier complet ; son module passe dans le kit (id GFS `calendrier`) | pas encore au catalogue | 25/11/2026 |
| **Board+** | [lombre33/grist-widget-boardPlus](https://github.com/lombre33/grist-widget-boardPlus) | tableau blanc collaboratif : notes, cartes mentales, maquettes (id GFS `board`) | sous-module | 23/12/2026 |
| **Sync+** (« Synchro Grist ») | [lombre33/grist-widget-one-way-sync](https://github.com/lombre33/grist-widget-one-way-sync) | synchronise des documents Grist entre eux ; son moteur va dans le kit | non (le moteur seulement) | 26/11/2026 |
| Sync+ (copie publique) | [grist-factory/grist-widget-syncPlus](https://github.com/grist-factory/grist-widget-syncPlus) | le dépôt public de l'organisation | non | — |
| **Slides+** | [lombre33/SlidesPlus](https://github.com/lombre33/SlidesPlus) | éditeur de diapositives ; référence des diapositives de Publipostage+ | non (référence) | 19/09/2026 |
| **Planning+** | [lombre33/planningPlus](https://github.com/lombre33/planningPlus) | planning d'affectation de personnes sur des missions et des créneaux (bénévoles, permanences) | non | 19/10/2026 |

## 2. Autres widgets Grist

| Widget | Dépôt | Ce qu'il fait | Site en ligne |
|---|---|---|---|
| **Suivi du temps** | [lombre33/grist-widget-time-tracker](https://github.com/lombre33/grist-widget-time-tracker) | chronomètre le temps passé par prestation et le compare aux jours vendus (phases, saisie à la main) ; dernier envoi 20/11/2026 | `lombre33.github.io/grist-widget-time-tracker/` |
| **Suivi de projets d'innovation** (+ outil de signature) | [lombre33/suiviProjetInnovationS](https://github.com/lombre33/suiviProjetInnovationS) | Kanban de projets, fonds, conventions, fiches personne et poste ; son dossier `signature/` pose une signature dans le PDF d'une notification en un clic ; dernier envoi 01/12/2026 | `lombre33.github.io/suiviProjetInnovationS/` |
| **Permissions+** | [lombre33/grist-widget-PermissionsPlus](https://github.com/lombre33/grist-widget-PermissionsPlus) | concevoir les règles d'accès avancées sans formule et voir ce que chaque personne voit ; dernier envoi 01/12/2026 | `lombre33.github.io/grist-widget-PermissionsPlus/` |
| **Ground Control et Major Tom** (GCTMT) | [lombre33/grist-widget-GCTMT](https://github.com/lombre33/grist-widget-GCTMT) | inventaire des documents Grist d'une instance pour une DSI (accès, widgets, règles, partage) ; dernier envoi 29/11/2026 | `lombre33.github.io/grist-widget-GCTMT/` |
| **Annuaire PUI Bordeaux** | [lombre33/Annuaire_PUI_Bordeaux](https://github.com/lombre33/Annuaire_PUI_Bordeaux) | retrouver le bon interlocuteur du pôle universitaire d'innovation ; dernier envoi 19/11/2026 | `lombre33.github.io/Annuaire_PUI_Bordeaux/` |
| **Structure de table, import et export** | [lombre33/Grist_Table_structure_import](https://github.com/lombre33/Grist_Table_structure_import) | copie la structure d'une table (colonnes, types, références) d'un document à l'autre ; bêta ; dernier envoi 01/12/2026 | — |
| **Agenda Semaine de l'innovation** | [lombre33/grist-widget_AgendaPartage](https://github.com/lombre33/grist-widget_AgendaPartage) | planning de la 3e Semaine de l'innovation (23 au 27 novembre 2026) ; dernier envoi 12/11/2026 | — |
| **Connecteur de synchronisation** | [lombre33/grist-sync-connector](https://github.com/lombre33/grist-sync-connector) | cahier des charges d'un connecteur de synchronisation entre documents (avant Sync+) ; dernier envoi 04/09/2026 | — |

## 3. Outils et petits dépôts

| Dépôt | Ce que c'est |
|---|---|
| [lombre33/Grist-widget-audit](https://github.com/lombre33/Grist-widget-audit) | l'outil d'audit des widgets (seuils de code, sécurité, licences), GPL 3.0 ; dernier envoi 30/11/2026 |
| [lombre33/crm](https://github.com/lombre33/crm) | petit CRM en pages HTML (entreprises, interactions) ; dernier envoi 24/08/2026 |
| [lombre33/export_annuaire_resana](https://github.com/lombre33/export_annuaire_resana) | script d'export d'un annuaire ; dernier envoi 24/08/2026 |
| [lombre33/grist-widget-boardPlus](https://github.com/lombre33/grist-widget-boardPlus) | dépôt créé, encore vide ; dernier envoi 25/11/2026 |
| [lombre33/grist-widget-Redo](https://github.com/lombre33/grist-widget-Redo) | dépôt créé, encore vide ; dernier envoi 01/12/2026 |

## 4. À retrouver ailleurs

- `grist-factory/gfs-bibliotheques` (le petit dépôt public des bibliothèques servies par un CDN, `docs/contrats.md`) : introuvable
  en public le 01/12/2026, il n'est donc pas poussé, ou pas encore public.
- Des dépôts plus anciens du compte (`projet_tech`, `projet_tech_2020_rendu`, `java_*`, `DukesOfTheReal`, `lombre33.github.io`) ne sont pas
  des widgets Grist : ils ne sont pas détaillés ici.
- Quatre dépôts privés du compte (dont le kit de communication) ne sont pas listés : cette liste est publique.

## Mise à jour

Un dépôt de widget nouveau s'ajoute dans la section 1 s'il entre dans la suite, sinon dans la section 2. Les dates de la dernière colonne
se relisent avec `gh api repos/lombre33/<dépôt> --jq .pushed_at`. La liste des apps de la suite avec leur dernier commit lu reste
`docs/apps.md`.
