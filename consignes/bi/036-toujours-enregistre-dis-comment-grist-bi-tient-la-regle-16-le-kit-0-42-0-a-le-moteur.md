# 036 · Toujours enregistré : dis comment Grist-BI tient la règle 16 (le kit 0.42.0 a le moteur)

App : Grist-BI · posée le 03/12/2026 · décision du porteur du 03/12 (« on est cloud : dès que la personne fait une action, on enregistre, toujours, quitte à avoir des fichiers temporaires ; ça doit être dans le kit pour toutes les apps ») · guide des apps règle 16 · kit 0.42.0
quand : à ton prochain lot, sans urgence ; une vérification et une ligne dans ton `GFS-ETAT.md` ; du code seulement s'il manque quelque chose

## Quoi

**1. Ce qui s'est passé** (rien à faire chez toi pour cette partie). Le porteur a perdu un texte tapé dans un « Nouveau » document de Publipostage+ : l'app ne créait son fichier qu'au premier « Enregistrer » nommé, et la page a été reconstruite par Grist (on quitte la page de Grist et on y revient, ou on la recharge : le cadre de l'app est détruit avec ce qu'il contenait). GFS a posé la règle 16 du guide des apps pour **toutes** les apps : **dès que la personne fait quelque chose, c'est enregistré dans le document, sans geste de sa part, quitte à avoir un fichier provisoire** ; rien de ce qu'elle fait ne reste dans la seule mémoire de la page.

**2. Ce que GFS demande à Grist-BI** : relire la règle 16 (`docs/guide-des-apps.md`), vérifier ton app sur ses gestes, et dire dans `GFS-ETAT.md`, en une ligne par cas, comment elle est tenue ou ce qui manque. D'après ton `GFS-ETAT.md` (consigne 033), ta configuration naît au premier geste et ton enregistrement automatique est toujours allumé (`scheduleSave`) : dis si un rapport **neuf** et chaque réglage de visualisation sont écrits au geste, avec quel délai, et si un commentaire en cours de frappe l'est. Le kit 0.42.0 apporte le moteur de la règle (`js/autosave.js` : `Autosave` avec `touch()` à chaque geste, `flush()` pour l'appel `fermer`, `guardPage`, `provisionalName`) : à prendre si ton app n'a pas déjà son propre moteur ; sinon garde le tien, la règle porte sur ce qu'il fait.

**3. Ce que GFS fait de son côté** (déjà fait) : dès qu'un fichier neuf est écrit après un « Nouveau », « Depuis un modèle » ou « Importer », GFS le retient comme le fichier ouvert : la page reconstruite rouvre ce même fichier dans ton app.

## Pourquoi

Une page peut être reconstruite par Grist à tout moment, sans prévenir ; ce que la personne a fait depuis son dernier enregistrement serait perdu. Le porteur : « ça ne doit plus jamais arriver ».

## Fait quand

`GFS-ETAT.md` dit « 036 · faite » (ou la raison de ne rien changer) avec, pour chaque geste qui change ce que la personne édite, **quand il est écrit** (au geste, au bout de combien de temps, ou à quel bouton). S'il reste un geste qui n'est écrit qu'à un bouton, il est dit, et GFS pose une consigne pour le régler.
