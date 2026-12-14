// Des images pour les essais de l'annuaire dans un vrai Grist : une image dessinée dans la page de Grist puis envoyée par l'API REST (une pièce jointe d'avant
// GFS). Rend le numéro de la pièce jointe.

export const seedImage = (run, name, hue) => run.page.evaluate(async ([docId, fileName, tint]) => {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 120;
  const context = canvas.getContext('2d');
  context.fillStyle = `hsl(${tint} 60% 45%)`;
  context.fillRect(0, 0, 240, 120);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(120, 60, 34, 0, 7);
  context.fill();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const form = new FormData();
  form.append('upload', blob, fileName);
  const response = await fetch(`/api/docs/${docId}/attachments`, { method: 'POST', body: form, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  return (await response.json())[0];
}, [run.docId, name, hue]);
