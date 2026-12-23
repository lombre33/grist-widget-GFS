# 050 · Les fenêtres et les liens : dis ce que ton app ouvre, GFS les ouvrira pour elle (audit de sécurité du 23/12)

App : Form+ · posée le 23/12/2026 · décision du porteur du 23/12 sur l'audit de sécurité de GFS : « Retirer aux apps le droit d'ouvrir des fenêtres ? Oui, GFS ouvre les liens pour elles »
quand : à ta prochaine lecture ; aucun code : une section dans ton `GFS-ETAT.md` ; décision du porteur du 23/12

## Quoi

Ton cadre a aujourd'hui le droit d'ouvrir des fenêtres (`allow-popups`). L'audit du 23/12 a mesuré, dans Chromium et Firefox, que c'est **par là qu'une app piratée peut sortir des données**, même avec une politique de page fermée : `window.open` ou un lien `target="_blank"` emportent ce qu'on veut dans l'adresse. GFS va retirer ce droit et **ouvrir les adresses à ta place, après les avoir montrées à la personne** (« Ouvrir » ou « Annuler »).

1. Écris dans ton `GFS-ETAT.md`, section « Fenêtres et liens », **chaque endroit** où ton app ouvre une fenêtre ou un onglet : `window.open`, `target="_blank"`, liens `mailto:` et `tel:`. Pour chacun : ce que la personne voit, l'adresse (écrite par toi, ou venue des données du document), et surtout **si la fenêtre ouverte doit parler avec l'app** (`postMessage`, `window.opener`) : si oui, ouvrir à ta place ne suffira pas, dis-le.
2. **Ne change rien dans ton code** : la porte n'existe pas encore. Elle viendra avec une version du kit et une consigne à part.

Vu en lisant ton code le 23/12, à confirmer et compléter : « ouvrir » l'adresse publique du formulaire et celle du préremplissage (`window.open`), le bouton « Ouvrir » du guide de publication et le lien vers la carte des réponses.

## Pourquoi

Retirer le droit sans savoir ce qui l'utilise casserait des liens ; ta liste dit à GFS ce que la porte doit savoir faire.

## Fait quand

Ta section « Fenêtres et liens » est écrite (« aucune » est une réponse) et ta page dit « 050 · faite ».
