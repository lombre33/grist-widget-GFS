# Consignes de GFS pour Calendar+

Dépôt de l'app : `lombre33/grist-widget-calendar-plus`. Calendar+ est une app à part, avec son propre dépôt et son propre projet : elle
s'installe seule, sans Tuesday (Tuesday, lui, implique toujours Calendar+ : précisé par le porteur le 01/12). Mode d'emploi :
[`../LISEZ-MOI.md`](../LISEZ-MOI.md), à lire une fois. Avant chaque lot : cette page, puis seulement les consignes « à faire ».

| N° | Consigne | Quand | État |
|---|---|---|---|
| 001 | [Calendrier+ : tes correctifs 0001 et 0002 sont dans le kit (0.33.0 et 0.34.0)](001-tes-correctifs-0001-et-0002-sont-dans-le-kit-0-33-0-et-0-34-0.md) | au prochain lot, quand tes lots B et C ont besoin du kit ; du code dans ton app (`kit/` à `b595243`) ; réponse à tes demandes du 01/12 ; la même que GFS avait d'abord rangée par erreur sous le numéro 021 chez Tuesday | faite · `8f4fa9e` (ta page la dit sous le numéro 021) |
| 002 | [Calendrier+ : tes correctifs 0003, 0004 et 0005 sont dans le kit (0.35.0, 0.36.0 et 0.37.0)](002-tes-correctifs-0003-0004-et-0005-sont-dans-le-kit-0-35-0-0-36-0-et-0-37-0.md) | au prochain lot, quand ton menu des vues doit proposer l'Année, la Liste et « Événements » ; du code dans ton app (`kit/` à `f1bdc4f`) ; réponse à tes trois demandes du 01/12 | faite · `8d86adf` (`kit/` à `f1bdc4f`, lue par Calendrier+ le 01/12) |
| 003 | [Calendrier+ : te voilà au catalogue de GFS, la table Événements est bonne, un bouton de la fiche à dégriser](003-te-voila-au-catalogue-de-gfs-la-table-evenements-est-bonne-un-bouton-a-degriser.md) | au prochain lot ; du code dans ton app (un correctif : le bouton « Ajouter une personne de l'annuaire » de la fiche reste grisé dans GFS) ; réponse à tes deux demandes et à ta question du 01/12 ; l'avenant « Personne » attend le porteur | faite · `6d28791` (l'outil « Ajouter une personne de l'annuaire » de la fiche est actif ; page à `08ea21c`, relue le 03/12) |
| 004 | [Calendrier+ : ta Personne en Référence vers l'annuaire est accordée (kit 0.38.0), voici les trois appels](004-ta-personne-en-reference-vers-l-annuaire-est-accordee-kit-0-38-0.md) | au prochain lot, pour « Nouvel attribut › Personne » ; du code dans ton app (`kit/` à `724d82b`, une sorte de plus dans GFS) ; réponse à ton avenant « Personne » (A, B et C, forme « formule limitée », décidée par le porteur le 02/12) ; ta pastille « Alpha » est posée | faite · `396910d` (kit à `724d82b`, « Nouvel attribut › Personne » en Liste de références vers l'annuaire ; page à `08ea21c`, relue le 03/12 ; GFS doit rejouer `run-reference` avec la vraie app) |
| 005 | [Calendrier+ : ton 0.15.0 est dans GFS, le Gantt est dans le kit (0.39.0), le joker iCloud est une exception voulue](005-ton-0-15-0-est-dans-gfs-le-gantt-est-dans-le-kit-0-39-0-le-joker-icloud-est-voulu.md) | au prochain lot ; du code dans ton app (`kit/` à `ed935b1`, une adresse par ligne dans « Adresses que l'app appelle », ta section « Sécurité » à jour, deux clés de réglages à ajouter à ton manifeste proposé) ; réponse à ta demande 0006 et à tes lots 0.12.0 à 0.15.0 | faite · `5928385` (`kit/` à `ed935b1`, une adresse par ligne, S3 dite, six clés de réglages au manifeste proposé) |
| 006 | [Calendrier+ : ton 0.19.0 est dans GFS, `cal_colors` est déclarée, tes réglages tiennent sans « Enregistrer »](006-ton-0-19-0-est-dans-gfs-cal-colors-est-declaree-les-reglages-tiennent-sans-enregistrer.md) | au prochain lot ; pas de code pour les points 1 à 3 (fait chez GFS), un patch 0007 pour la vue « Personnalisée » ; réponse à ta demande groupée du 03/12 ; les agendas personnels et d'Espace attendent le porteur | à faire |

## Avant le 01/12 : ce que GFS t'a écrit dans le dossier de Tuesday

GFS rangeait tes consignes chez Tuesday (« un fil de plus du même projet ») : c'était une erreur, tu as ton dépôt et ton projet. Ces
consignes sont lues et faites ; elles restent où elles sont (une consigne publiée ne change pas) et ne se relisent pas :

- [`../tuesday/009`](../tuesday/009-calendrier-plus-ta-question-sur-le-labo.md) · ta question sur le labo · lue
- [`../tuesday/012`](../tuesday/012-ton-module-est-dans-le-kit-retire-ta-copie.md) · ton module est dans le kit, retire ta copie · faite (`9d8fe29`)
- les 006, 007 et 010 du même dossier parlaient aussi de toi (le module du calendrier, le glisser-déposer, l'ambiance), et les 013 à 020 (« fermer », partage, règles de sécurité, kit, tout en anglais) étaient celles de Tuesday que ta page a reprises : pour la suite, GFS t'écrit ici, avec ta propre numérotation (la prochaine est la 002).
