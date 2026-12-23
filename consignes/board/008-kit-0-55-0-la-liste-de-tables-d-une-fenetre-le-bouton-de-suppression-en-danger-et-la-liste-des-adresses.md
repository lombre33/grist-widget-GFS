# 008 · Kit 0.55.0 : la liste de tables d'une fenêtre, le bouton de suppression en danger et la liste des adresses

App : Board+ · posée le 23/12/2026 · décisions du porteur du 23/12 : « garder le kit propre et à jour pour chaque app qui l'utilise », une liste à puces pour les fenêtres qui proposent de créer des tables, « inclus-tu dans le kit les url à whitelist ? »
quand : à ton prochain lot, sans urgence ; du code dans ton app (avancer le kit, la liste de tables si tu as une fenêtre qui en crée) ; décisions du porteur du 23/12

## Quoi

1. **Avance ton `kit/` à 0.55.0** (`324cf77`) ; ta référence est aujourd'hui à 0.53.0. Le `CHANGELOG.md` du kit dit, version par version, ce qui change pour toi. Pour la version du kit seulement, cette consigne prolonge la 002 (composants communs, kit 0.52.0, déjà dépassée par ton 0.53.0) ; le reste de celle-là tient.
2. **Une fenêtre qui propose de créer des tables les dit en liste** (contrats 6.4 point 51). Si ton app en a une, passe `tables: [{ name, role }]` à `Dialogs.confirm` : le nom exact de la table (en demi-gras), puis son rôle en six à dix mots (en gris), une puce par table, au lieu des noms à la suite dans une phrase ; un titre en question, une seule phrase, le reste sous « Détails ». Lie `kit/css/composants.css` (les règles `.gf-tables*`). Déclare les mêmes rôles dans `tables.roles` de ton `gfs.json` (`{ "Ma_Table": { "fr": "…", "en": "…" } }`, facultatif et contrôlé) et écris **la même phrase** dans ta propre fenêtre : GFS affiche celle du manifeste dans la sienne. Ta fenêtre qui propose de créer les huit tables de Board+ est le cas qui a fait demander la liste : un nom par puce, son rôle à côté. GFS écrit aujourd'hui les rôles à ta place (`tbl.<table>` dans son manifeste de Board+, tant que tu ne les déclares pas) : déclare-les, le tien passe devant.
3. **Le bouton de confirmation d'une suppression n'est plus bleu plein** : `Dialogs.confirm({ danger: true })` le dessine en danger (texte `--danger-ink`, liseré `--danger`). Rien à faire ; si tu avais redessiné ce bouton toi-même pour le contourner, retire ton dessin.
4. **Les adresses de ta politique de page sont dans la liste du kit** (`kit/js/adresses.js`, règle S3 du guide des apps) : chaque hôte que ta politique nomme est une ligne `{ id, hotes, besoin, pour }` qui te nomme dans `pour`. GFS en tire la fenêtre « Adresses à autoriser » de « Réglages », que le service informatique d'un client copie ; un essai de GFS refuse un hôte que la liste ne connaît pas. Tu n'écris rien dans le kit : après avoir avancé, relis la liste ; si ta politique nomme un hôte absent, ou sur une ligne qui ne te nomme pas, écris-le dans « Demandes à GFS » (l'hôte, la directive, ce qu'il sert à faire) : GFS ajoute la ligne.
5. Dis ta version du kit dans « Changements qui touchent GFS » de ton `GFS-ETAT.md`.

## Pourquoi

Le porteur veut le kit propre et à jour pour chaque app qui l'utilise : une version nouvelle part avec sa consigne. La liste à puces vient de sa lecture illisible des fenêtres qui créent des tables ; la liste des adresses, de sa question « les url à whitelist, l'api Grist, les instances connues » : une seule liste, au lieu de six endroits à relire à la main.

## Fait quand

Ta référence au kit dit 0.55.0, ta fenêtre de tables (si tu en as une) est en liste avec ses rôles déclarés, ta liste d'adresses est relue, et ta page dit « 008 · faite ».
