#!/usr/bin/env bash
# Les modèles et les fichiers à plat de formats-reels/, faits par LibreOffice à partir des sources de fabriquer-les-sources.py (modele.docx, classeur.xlsx, presentation.pptx) et de leurs
# versions OpenDocument et anciennes (modele.odt, classeur.ods, presentation.odp, modele.doc, classeur.xls : `soffice --convert-to odt|ods|odp|doc|xls` sur les trois sources).
# Usage : bash fabriquer-les-modeles.sh   (dans ce dossier ; demande LibreOffice, `soffice`). Les fichiers sont commités : on ne le relance que pour les refaire.
set -euo pipefail
cd "$(dirname "$0")"
convert() { soffice -env:UserInstallation=file:///tmp/gfs-lo-profile --headless --convert-to "$1" "$2" --outdir . >/dev/null; }
convert 'dotx:MS Word 2007 XML Template' modele.docx
convert 'xltx:Calc MS Excel 2007 XML Template' classeur.xlsx
convert 'potx:Impress MS PowerPoint 2007 XML Template' presentation.pptx
convert 'ppsx:Impress MS PowerPoint 2007 XML AutoPlay' presentation.pptx
convert 'dot:MS Word 97 Vorlage' modele.doc
convert 'xlt:MS Excel 97 Vorlage/Template' classeur.xls
convert ott modele.odt
convert ots classeur.ods
convert otp presentation.odp
convert fodt modele.odt
convert fods classeur.ods
convert fodp presentation.odp
