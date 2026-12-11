// Le compte rendu de « Ouvrir comme document » (lot 1, décidé le 11/12) : ce que le moteur (atelier/docconv.js) rend de ce qu'il a gardé et perdu, contrôlé ici
// (le cadre n'est jamais cru sur parole), puis dit en phrases pour la fenêtre. Du code sans navigateur (essayé sous Node).

const COUNT_MAX = 1e7;
const FONTS_MAX = 8;
const NAME_MAX = 80;
const LOSSES = ['images', 'tables', 'columns', 'pale', 'rotated', 'mismatch'];

const count = value => (Number.isInteger(value) && value >= 0 && value <= COUNT_MAX ? value : 0);
const word = value => String(typeof value === 'string' ? value : '').replace(/[\u0000-\u001f]/g, ' ').slice(0, NAME_MAX);

// Le compte rendu brut du moteur, contrôlé : { pages, words, headings, lists, links, header, footer, fonts: [{ from, to }], lost: { images, tables, columns,
// pale, rotated, mismatch }, slides }. Un compte rendu qui n'est pas un objet donne un compte rendu vide.
export function cleanReport(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const lost = r.lost && typeof r.lost === 'object' ? r.lost : {};
  const fonts = Array.isArray(r.fonts) ? r.fonts.filter(one => one && typeof one === 'object').slice(0,
    FONTS_MAX).map(one => ({ from: word(one.from), to: word(one.to) })) : [];
  return {
    pages: count(r.pages), words: count(r.words), headings: count(r.headings), lists: count(r.lists), links: count(r.links), header: r.header === true,
      footer: r.footer === true,
    fonts, lost: Object.fromEntries(LOSSES.map(key => [key, count(lost[key])])), slides: r.slides === true,
  };
}

// Y a-t-il quelque chose à dire avant d'ouvrir ? Les polices remplacées ne comptent pas seules : presque tout PDF en a, et la fenêtre les dirait à chaque fois.
export const lossy = report => report.slides || LOSSES.some(key => report.lost[key] > 0);

// Les phrases du compte rendu : une par perte, puis (quand il y en a) les polices remplacées.
export function reportItems(report, t) {
  const items = [];
  if (report.slides) items.push(t('pdoc.lost.slides'));
  for (const key of LOSSES) if (report.lost[key] > 0) items.push(t(`pdoc.lost.${key}`, { n: report.lost[key] }));
  if (items.length && report.fonts.length) items.push(t('pdoc.lost.fonts', { list: report.fonts.map(font => `${font.from} → ${font.to}`).join(', ') }));
  return items;
}
