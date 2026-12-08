import sys
from docx import Document
from openpyxl import Workbook
from pptx import Presentation
out = sys.argv[1]
d = Document(); d.add_heading('Avenant au contrat', 1); d.add_paragraph('Texte de l’avenant, avec accents : éàç.')
t = d.add_table(rows=2, cols=2); t.cell(0,0).text='A'; t.cell(0,1).text='B'; t.cell(1,0).text='1'; t.cell(1,1).text='2'
d.core_properties.author = 'essai'; d.core_properties.last_modified_by = 'essai'
d.save(out + '/modele.docx')
w = Workbook(); s = w.active; s.title = 'Feuille1'; s.append(['Nom','Montant']); s.append(['Client A', 12.5]); s.append(['Client B', 7]); w.save(out + '/classeur.xlsx')
p = Presentation(); sl = p.slides.add_slide(p.slide_layouts[1]); sl.shapes.title.text = 'Titre'; sl.placeholders[1].text = 'Contenu'; p.core_properties.author = 'essai'; p.core_properties.last_modified_by = 'essai'
p.save(out + '/presentation.pptx')
open(out + '/notes.md', 'w', encoding='utf-8').write('# Titre\n\nUn paragraphe.\n')
open(out + '/page.html', 'w', encoding='utf-8').write('<!doctype html><meta charset=utf-8><h1>Titre</h1><p>Texte</p>')
