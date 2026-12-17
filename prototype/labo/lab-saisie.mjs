// Les gestes communs des essais « le texte tapé ne se perd pas à la sortie d'une fenêtre » (audit du 15/12, défaut n° 1) : `run-saisie-echap.mjs` (grist-static) et
// `run-saisie-echap-reel.mjs` (vrai serveur Grist). Ils jouent la garde de `js/ui/leave-guard.js` à la vraie touche : on tape, Échap pose la question, le clavier est sur
// « Continuer la saisie », Entrée garde tout, Échap dans la question ne perd rien, le bouton de sortie pose la même question.
import { check } from './lab-common.mjs';

export function saisieHelpers(page, frame, t) {
  const ask = frame.locator('.mod.ask');
  const focusKey = () => frame.evaluate(() => (document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk || null : null));
  const settle = () => page.waitForTimeout(250);
  const gone = async locator => { await locator.waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); return (await locator.count()) === 0; };
  const asked = async () => { await ask.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {}); };
  const valueOf = field => frame.locator(`[data-fk="${field}"]`).inputValue();

  // Le texte est déjà tapé dans `field` : Échap pose la question (la fenêtre `win` reste), le clavier est sur « Continuer la saisie », Entrée garde la saisie et rend le clavier au champ,
  // Échap dans la question ne perd rien.
  async function keepOnEscape(name, win, field) {
    const typed = await valueOf(field);
    await page.keyboard.press('Escape');
    await asked();
    check(`${name} : Échap sur du texte tapé pose la question, la fenêtre reste`, (await ask.count()) === 1 && (await win.count()) === 1 && (await ask.locator('h2').innerText()) === t('leave.title'));
    check(`${name} : le clavier est sur « ${t('leave.no')} » (un Entrée distrait ne perd rien)`, (await focusKey()) === 'ask-no' && (await frame.evaluate(() => document.activeElement.textContent.trim())) === t('leave.no'));
    await page.keyboard.press('Enter');
    check(`${name} : Entrée garde la saisie : la question part, le texte est là, le clavier est revenu dans le champ`,
      await gone(ask) && (await win.count()) === 1 && (await valueOf(field)) === typed && (await focusKey()) === field, await focusKey());
    await page.keyboard.press('Escape');
    await asked();
    await page.keyboard.press('Escape');
    check(`${name} : Échap dans la question ne perd rien`, await gone(ask) && (await win.count()) === 1 && (await valueOf(field)) === typed);
  }

  // Le parcours entier d'une fenêtre où l'on tape dans `field` (le clavier y est à l'ouverture) et qui se quitte par `exit` : « Abandonner » ferme la fenêtre.
  async function leaveWithText(name, win, field, exit) {
    check(`${name} : le clavier est dans « ${field} » à l'ouverture`, (await focusKey()) === field, await focusKey());
    await page.keyboard.type('Essai');
    await settle();
    check(`${name} : le texte tapé est dans le champ`, (await valueOf(field)).includes('Essai'), await valueOf(field));
    await keepOnEscape(name, win, field);
    await frame.locator(`[data-fk="${exit}"]`).click();
    await asked();
    check(`${name} : le bouton de sortie pose la même question`, (await ask.count()) === 1 && (await win.count()) === 1);
    await frame.locator('[data-fk="ask-yes"]').click();
    check(`${name} : « Abandonner » ferme la fenêtre`, await gone(win));
  }

  return { ask, focusKey, settle, gone, asked, valueOf, keepOnEscape, leaveWithText };
}

// Un essai qui quitte une fenêtre avec un texte écrit ou un choix pas encore enregistré : la question « Abandonner la saisie ? » vient (règle du porteur, 03/12 ; audit du
// 15/12, défaut n° 1), l'essai la vérifie et répond « Abandonner » (le bouton qui perd la saisie ne se prend jamais à Entrée). `name` dit ce qu'on quitte.
export async function abandonLeave(frame, t, name) {
  // La question « Abandonner la saisie ? » est la fenêtre `.mod.ask` qui porte le bouton `ask-yes` : la fenêtre de saisie derrière elle peut avoir la classe `ask` aussi (« Apparence du dossier »).
  const ask = frame.locator('.mod.ask').filter({ has: frame.locator('[data-fk="ask-yes"]') });
  await ask.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  check(`${name} : sortir avec une saisie pas encore enregistrée pose la question « ${t('leave.title')} »`,
    (await ask.count()) === 1 && (await ask.locator('h2').innerText()) === t('leave.title'));
  await frame.locator('[data-fk="ask-yes"]').click();
}
