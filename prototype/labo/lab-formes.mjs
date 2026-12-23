// Les formes communes de l'interface, mesurées sur ce qui est peint (contrats 6.4, « Les tailles ») : les boutons (leur hauteur à l'écran, celle du groupe pour un bouton collé à d'autres), les onglets, les
// titres de section, les cibles de moins de 24 px, les rangées de hauteurs inégales, les textes coupés et la largeur des fenêtres. Une seule lecture, la couche du dessus : la dernière fenêtre ouverte, sinon la page.

// Un groupe de boutons collés : c'est lui qui a un bord et une hauteur.
export const GROUPS = '.an-seg, .an-ob-seg, .an-ls-seg, .an-fseg, .gd-seg, .cs-seg, .op-seg, .rp-views, .sc-seg, .fp-segs, .tb-group';
// Ce qui se clique sans être un bouton de la même famille : une ligne d'une liste, une tuile, une carte, une pastille de couleur, un lien dans une phrase. Sa hauteur suit ce qu'il contient.
export const FREE = ['.tr-row', '.wk-item', '.op-row', '.op-nm', '.opt', '.an-person', '.an-pcard', '.an-oc', '.an-tb', '.an-look', '.an-pl-tile', '.an-pk-row', '.an-grp-opt', '.an-chk-k', '.an-fv', '.an-fsec-h',
  '.an-vc-open', '.an-tr-room', '.gd-row', '.gd-tile', '.gd-kid', '.gd-tn-b', '.gd-pn-b', '.gd-cr-b', '.gd-ck-b', '.rp-tile', '.rp-f-head', '.sc-row', '.sc-tile', '.sc-link', '.sc-volet-head', '.sc-acc-head',
  '.sc-aud-app', '.sc-aud-part', '.sc-aud-find', '.dp-more-btn', '.dp-export-btn', '.tp-card', '.ap-shot', '.ap-name', '.cs-tn', '.cs-col', '.lk-sw', '.lk-gl', '.an-ot', '.amb', '.th', '.so-code', '.at-fm-lock',
  '.an-link-b', '.an-disclose-b', '.fp-chip-link', '.sc-undo', '.crumbs button', '.ex-rail .tb', '.fp-nav', '.lvl', '.hd', '.an-ch', '.gp-sort', '.op-all', '.an-tt', '.gd-tn-tg', '.gd-pn-tg', '.an-fold', '.at-page', '.at-opt'].join(', ');

export const shapesOf = (frame, { groups = GROUPS, free = FREE } = {}) => frame.evaluate(([groups, free]) => {
  const shown = node => { const box = node.getBoundingClientRect(); return box.width > 2 && box.height > 2 && getComputedStyle(node).visibility !== 'hidden' && node.getClientRects().length > 0; };
  const wins = [...document.querySelectorAll('.mod')].filter(shown);
  const top = wins.length ? wins[wins.length - 1] : document.body;
  const mine = node => (node.closest('.mod') || document.body) === top || !wins.length;
  const all = selector => [...top.querySelectorAll(selector)].filter(shown).filter(mine).filter(node => !node.closest('[inert]')); // un aperçu réduit (le répertoire) n'est pas une commande
  const round = value => Math.round(value * 10) / 10;
  const name = node => (node.textContent.trim() || node.getAttribute('aria-label') || node.title || '').replace(/\s+/g, ' ').slice(0, 28);
  const type = node => { const style = getComputedStyle(node); return `${parseFloat(style.fontSize)}/${style.fontWeight}`; };
  const buttons = all('button, a.btn, .fp-segs label').filter(node => !node.closest('.menu, [role="menu"], [role="listbox"]') && !/^(menuitem|option|tab|treeitem|switch)/.test(node.getAttribute('role') || ''))
    .map(node => {
      const group = node.closest(groups);
      const box = node.getBoundingClientRect(), outer = (group || node).getBoundingClientRect();
      return { name: name(node), class: String(node.className).slice(0, 40), h: round(outer.height), own: round(box.height), w: round(box.width), type: type(node), grouped: Boolean(group), free: node.matches(free),
        icon: !node.textContent.trim(), cut: node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).textOverflow !== 'ellipsis' && getComputedStyle(node, '::before').content === 'none' && !node.querySelector('.an-chk-n') };
    });
  // Une cible : ce qui répond à la souris autour du centre, dessin compris ou non (une petite forme peut gagner sa cible par `::before`).
  const reach = node => { const box = node.getBoundingClientRect(); const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
    const hit = (x, y) => { const seen = document.elementFromPoint(x, y); return Boolean(seen) && (node.contains(seen) || (node.closest('label') || node).contains(seen)); };
    // un point caché par le bord d'une zone qui défile ne compte pas contre la forme
    const hidden = (x, y) => { for (let up = node.parentElement; up; up = up.parentElement) { if (getComputedStyle(up).overflow === 'visible') continue; const port = up.getBoundingClientRect();
      if (x < port.left || x > port.right || y < port.top || y > port.bottom) return true; } return false; };
    return [[-11.5, 0], [11.5, 0], [0, -11.5], [0, 11.5]].every(([x, y]) => hidden(cx + x, cy + y) || hit(cx + x, cy + y)); };
  const inside = node => { const box = node.getBoundingClientRect(); const at = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2); return Boolean(at) && (node.contains(at) || at.contains(node)); };
  const small = all('button, a.btn, [role="switch"], [role="tab"], input[type="checkbox"], summary, .fp-segs label').map(node => { const label = node.closest('label') || node; const box = label.getBoundingClientRect();
    return { node: label, name: name(node), class: String(node.className).slice(0, 30), w: round(box.width), h: round(box.height) }; }).filter(one => (one.w < 24 || one.h < 24) && inside(one.node) && !reach(one.node))
    .map(({ name, class: kind, w, h }) => ({ name, class: kind, w, h }));
  // Une rangée, une hauteur : les boutons, les groupes et les champs d'une ligne posés côte à côte dans le même bloc.
  const rows = new Map();
  for (const node of new Set(all('button, a.btn, .fp-segs label, input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="color"])').map(one => one.closest(groups) || one.closest('.field, .inp-search') || one))) {
    if (node.matches(free) || node.closest('.menu, table')) continue;
    const box = node.getBoundingClientRect(); const key = [...rows.keys()].find(one => one.parent === node.parentElement && Math.abs(one.y - (box.top + box.height / 2)) < 6) || { parent: node.parentElement, y: box.top + box.height / 2 };
    rows.set(key, [...(rows.get(key) || []), { name: name(node), class: String(node.className).slice(0, 40), h: round(box.height) }]);
  }
  const uneven = [...rows].filter(([, list]) => new Set(list.map(one => Math.round(one.h))).size > 1).map(([key, list]) => ({ in: String(key.parent.className).slice(0, 30), list }));
  const box = top.getBoundingClientRect();
  return { window: wins.length ? { class: top.className, title: name(top.querySelector('h2, h1') || top), w: Math.round(box.width), h: Math.round(box.height), of: innerWidth, over: top.scrollWidth - top.clientWidth } : null,
    buttons, small, uneven, tabs: all('[role="tab"]').map(node => ({ name: name(node), h: round(node.getBoundingClientRect().height), type: type(node), line: getComputedStyle(node).borderBottomWidth, on: node.getAttribute('aria-selected') === 'true',
      ink: getComputedStyle(node).color })),
    titles: all('h3, h4, legend:not(.at-dc-label), .gf-section-title').map(node => { const style = getComputedStyle(node); return { name: name(node), class: String(node.className || node.parentElement.className).slice(0, 26), type: type(node), caps: style.textTransform, ink: style.color }; }) };
}, [groups, free]);
