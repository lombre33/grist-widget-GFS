// Les gestes de l'onglet « Personnes » de « Gérer les partages » (js/sharing/manage-window.js) : choisir la personne, lire ses accès, déplier ce qu'elle a
// donné.
// `opts` : les `on…` de la fenêtre ; `draw` redessine. Une lecture qui arrive après un autre choix est jetée.

export function peopleGestures(ctx, opts, { draw }) {
  ctx.readPerson = async () => {
    const person = ctx.person;
    if (!person) return;
    ctx.view = null;
    ctx.unreadable = false;
    draw();
    try {
      const view = await opts.onReadPerson(ctx.state, person);
      if (ctx.person === person) ctx.view = view;
    } catch (error) {
      if (ctx.person === person) ctx.unreadable = true;
    }
    draw();
  };
  ctx.choosePerson = async () => {
    const address = await opts.onChoosePerson(ctx.state);
    if (!address) return;
    ctx.person = address;
    ctx.givenOpen = false;
    await ctx.readPerson();
  };
  ctx.toggleGiven = () => { ctx.givenOpen = !ctx.givenOpen; draw(); };
}
