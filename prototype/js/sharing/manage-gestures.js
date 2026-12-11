// Les gestes de l'onglet Options de « Gérer les partages » (js/sharing/manage-window.js) : la structure, le renforcement, les fichiers sans auteur et les
// anciens propriétaires. Chacun rend la main à la fenêtre (`reload`) quand il a écrit, et dit dans le pied (`say`) ce qui s'est passé. `opts` : les `on…` de la
// fenêtre.

export function optionGestures(ctx, opts, { reload, report }) {
  const { t } = ctx;
  ctx.structure = async () => { if (!(await opts.onStructure())) await reload(); };
  ctx.harden = async () => { if (!(await opts.onHarden())) await reload(); };
  // Les fichiers sans auteur : la question, l'écriture, puis la phrase du pied (le nombre attribué, ou « rien à attribuer »).
  ctx.authorless = async () => {
    const answer = opts.onAuthorless ? await opts.onAuthorless() : null;
    if (!answer) return;
    ctx.say(answer.ok ? answer.note || t('share.foot') : t('share.failed', { message: answer.message || '' }));
    if (answer.ok) await reload();
  };
  ctx.former = async () => { const answer = await opts.onFormerOwner(ctx.state); if (answer && report(answer)) await reload(); };
}
