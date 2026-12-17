// Le lanceur du labo : joue les `labo/run-*.mjs` l'un après l'autre et écrit lesquels passent (audit du 15/12, défaut n° 24 : « aujourd'hui rien ne le dit »).
// Un tableau daté et un fichier JSON (`labo/resultats/`), commités, à relire avant de croire qu'un essai « passe » : un essai que personne ne rejoue pourrit en silence.
//
//   cd prototype/labo && npm install
//   REPO_DIR="$(realpath ../..)" node lanceur.mjs                       # tous : grist-static (lancé ici), puis le vrai serveur (s'il répond sur GRIST_URL, 8484)
//   REPO_DIR="$(realpath ../..)" node lanceur.mjs --serveur static      # seulement ceux de grist-static (et ceux qui n'ont besoin d'aucun serveur)
//   REPO_DIR="$(realpath ../..)" node lanceur.mjs --serveur reel        # seulement ceux du vrai serveur Grist (`bash vrai-serveur.sh` d'abord, ou --demarrer-reel)
//   node lanceur.mjs --seulement 'modules|acces' --delai 300            # ceux dont le nom correspond (expression régulière), 300 s au plus chacun
//   node lanceur.mjs --reprendre                                        # reprend un relevé interrompu : ce qui est déjà noté pour ce commit n'est pas rejoué
//   node lanceur.mjs --liste                                            # dit, sans rien jouer, le serveur que chaque essai demande
//   node lanceur.mjs --serveur reel --dossier reel                      # écrit dans resultats/reel/ : deux lancers à la fois (grist-static et vrai serveur : ports différents) n'écrasent pas le même fichier
//   REPO_DIR=<un ancien arbre> node lanceur.mjs --dossier avant --rouges-de resultats/resultats.json    # rejoue sur un autre arbre (git worktree d'un ancien commit) seulement les essais rouges d'un relevé
//   node lanceur.mjs --reprendre --seulement '^$' --avant resultats/avant/resultats.json               # ajoute au relevé la colonne « Rouge depuis » (rien n'est rejoué)
//
// Chaque essai joue sa passe par défaut (`LAB_LANG=fr`, `LAB_SCHEME=light`) : les quatre combinaisons langue × thème ne sont pas jouées ici. Le verdict d'un essai :
//   passe     code de sortie 0, au moins une ligne « OK », aucune ligne « ÉCHEC »
//   échoue    au moins une ligne « ÉCHEC » (les CONSTAT ne font pas échouer : ils disent ce qu'une app fait sans que GFS y puisse rien)
//   plante    code de sortie non nul sans ligne « ÉCHEC » : une exception, un essai qui ne sait pas démarrer
//   délai     l'essai a dépassé `--delai` (900 s par défaut) et a été arrêté avec ses processus
//   saute     le serveur qu'il demande ne répond pas (code 2 : « Le serveur Grist ne répond pas », ou une connexion refusée au port 8484), ou le mode `--serveur` l'écarte, ou le réglage du serveur qu'il demande n'est pas
//             celui du relevé (`webhooks`, `multi` : voir `settingOf`) ; un essai qui en demande un se joue à part : `GRIST_DOCKER_ARGS="-e ALLOWED_WEBHOOK_DOMAINS=*" bash vrai-serveur.sh`, puis
//             `node lanceur.mjs --serveur reel --reglage webhooks --reprendre` ; de même `GRIST_MULTI=1 bash vrai-serveur.sh` et `--reglage multi`
//   muet      code de sortie 0 mais aucune ligne « OK » : l'essai ne dit rien, à lire avant de le croire
// Rien n'est écrit dans Grist ni dans le dépôt, hors `labo/resultats/` ; les journaux de chaque essai sont dans `labo/shots/journaux/` (hors du dépôt).
// Le lanceur n'arrête que ce qu'il a lancé : le serveur de grist-static (`lab-server.mjs`) s'il ne tournait pas, jamais le vrai serveur Grist.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_FILE_LINES, WATCH_LINES, codeSizes, nearCeiling } from '../test/hygiene-mesure.mjs';

const LAB = dirname(fileURLToPath(import.meta.url));
const OUT = join(LAB, 'resultats');
const LOGS = join(LAB, 'shots', 'journaux');
const GRIST = process.env.GRIST_URL || 'http://127.0.0.1:8484';
const STATIC_PORT = 8911;

// Le serveur qu'un essai demande, lu dans ses imports : `reel` (le vrai serveur Grist, `lab-serveur.mjs`), `static` (grist-static, `lab-setup.mjs`), `autre` (il lance
// lui-même ce qu'il lui faut, ou n'a besoin de rien).
export function serverOf(source) {
  if (/lab-serveur\.mjs|requireServer|lab-multi\.mjs/.test(source)) return 'reel';
  if (/lab-setup\.mjs/.test(source)) return 'static';
  return 'autre';
}

// Le réglage du serveur qu'un essai du vrai serveur demande en plus (écrit dans son en-tête, avec la commande qui le donne) : `webhooks` (`GRIST_DOCKER_ARGS="-e
// ALLOWED_WEBHOOK_DOMAINS=*" bash vrai-serveur.sh` : sans lui Grist refuse les webhooks vers 127.0.0.1 et les essais de partage entre documents échouent pour une
// raison qui n'est pas le code), `multi` (`GRIST_MULTI=1 bash vrai-serveur.sh` : une session par personne). Rien d'autre : un essai qui n'en demande pas se joue sur le serveur ordinaire.
export function settingOf(source) {
  return [/GRIST_MULTI=1/.test(source) ? 'multi' : '', /ALLOWED_WEBHOOK_DOMAINS/.test(source) ? 'webhooks' : ''].filter(Boolean).join('+');
}

// Ce que dit la sortie d'un essai : combien de lignes OK, ÉCHEC et CONSTAT, et la première ligne d'échec (de quoi savoir de quoi il s'agit sans ouvrir le journal).
export function tally(output) {
  const lines = output.split('\n');
  const count = word => lines.filter(line => line.startsWith(word)).length;
  const failed = lines.find(line => line.startsWith('ÉCHEC'));
  return { ok: count('OK'), failed: count('ÉCHEC'), constats: count('CONSTAT'), first: failed ? failed.replace(/^ÉCHEC\s+/, '').replace(/\s+/g, ' ').slice(0, 110) : '',
    noServer: /ECONNREFUSED[^\n]*:8484|Le serveur Grist ne répond pas/.test(output) };
}

// Ce que dit un essai qui plante : l'erreur, ce que Playwright attendait et la ligne de l'essai où cela s'est passé (« locator.click: Timeout 30000ms exceeded. · attend locator('#floater-lt') · run-x.mjs:40 »).
export function crashOf(output) {
  const lines = output.replace(/\x1b\[[0-9;]*m/g, '').split('\n').map(line => line.trim());
  const error = lines.find(line => /^(\w*Error\b|\w+\.\w+: |le kit)/.test(line)) || lines.find(line => /Error|erreur/i.test(line)) || '';
  const waiting = (lines.find(line => /^- waiting for /.test(line)) || '').replace(/^- waiting for /, 'attend ');
  const where = (output.match(/(run-[\w-]+\.mjs):(\d+)/) || []).slice(1).join(':');
  return [error, waiting, where].filter(Boolean).join(' · ').replace(/\s+/g, ' ').slice(0, 150);
}

// Le verdict : voir l'en-tête du fichier.
export function verdictOf({ code, timedOut, tallied, skipped }) {
  if (skipped) return 'saute';
  if (timedOut) return 'délai';
  if (code === 2 || (tallied.noServer && tallied.failed === 0)) return 'saute';
  if (tallied.failed > 0) return 'échoue';
  if (code !== 0) return 'plante';
  return tallied.ok > 0 ? 'passe' : 'muet';
}

const RED = new Set(['échoue', 'plante', 'délai']);

// « Rouge depuis » : un essai rouge qui l'était déjà sur l'ancien arbre (`before` : { commit, essais: Map(essai → entrée) }) ne date pas des derniers lots ; un essai qui y passait date d'après.
export function sinceOf(entry, before) {
  if (!before || !RED.has(entry.verdict)) return '';
  const old = before.essais.get(entry.essai);
  if (!old || old.verdict === 'saute' || old.verdict === 'muet') return '?';
  return RED.has(old.verdict) ? `déjà sur ${before.commit}` : `après ${before.commit}`;
}

function parse(argv) {
  const options = { serveur: 'tous', seulement: null, delai: 900, reprendre: false, liste: false, demarrerReel: false, dossier: '', rougesDe: '', avant: '', reglage: '' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--serveur') options.serveur = argv[++i];
    else if (arg === '--seulement') options.seulement = new RegExp(argv[++i]);
    else if (arg === '--delai') options.delai = Number(argv[++i]);
    else if (arg === '--reprendre') options.reprendre = true;
    else if (arg === '--liste') options.liste = true;
    else if (arg === '--demarrer-reel') options.demarrerReel = true;
    else if (arg === '--dossier') options.dossier = argv[++i];
    else if (arg === '--rouges-de') options.rougesDe = argv[++i];
    else if (arg === '--avant') options.avant = argv[++i];
    else if (arg === '--reglage') options.reglage = argv[++i];
    else throw new Error(`Option inconnue : ${arg}`);
  }
  if (!['tous', 'static', 'reel'].includes(options.serveur)) throw new Error('--serveur : tous, static ou reel');
  if (options.reglage && !/^(multi|webhooks|multi\+webhooks)$/.test(options.reglage)) throw new Error('--reglage : webhooks, multi ou multi+webhooks');
  if (options.dossier && !/^[\w-]+$/.test(options.dossier)) throw new Error('--dossier : un nom simple (lettres, chiffres, tiret)');
  return options;
}

const up = async url => { try { return (await fetch(url, { signal: AbortSignal.timeout(3000) })).ok; } catch { return false; } };

function git(...args) {
  const run = spawnSync('git', args, { cwd: LAB, encoding: 'utf8' });
  return run.status === 0 ? run.stdout.trim() : '';
}

function play(file, { delai, env }) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn('node', [file], { cwd: LAB, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    let timedOut = false;
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    // Un essai qui dépasse son délai est arrêté avec tout son groupe (le navigateur qu'il a lancé aussi).
    const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGKILL'); } catch { /* déjà fini */ } }, delai * 1000);
    child.on('close', code => { clearTimeout(timer); resolve({ code, timedOut, output, seconds: Math.round((Date.now() - started) / 1000) }); });
  });
}

// Les fichiers qui approchent du plafond de taille (alerte, jamais un échec) : la sortie d'un essai vert, personne ne la lit ; le relevé, on le relit.
function sizeWatch() {
  const near = nearCeiling(codeSizes(['js', 'transfer', 'atelier']));
  if (!near.length) return [`Aucun fichier à ${WATCH_LINES} lignes de code ou plus (plafond : ${MAX_FILE_LINES}).`, ''];
  return [`## Fichiers à ${WATCH_LINES} lignes de code ou plus (alerte à 90 % du plafond de ${MAX_FILE_LINES} ; on coupe avant, \`test/hygiene.test.mjs\` échoue au-delà)`, '',
    '| Fichier | Lignes de code |', '| --- | ---: |', ...near.map(entry => `| \`${entry.name}\` | ${entry.lines} |`), ''];
}

function table(results, meta) {
  const verdicts = ['passe', 'échoue', 'plante', 'délai', 'saute', 'muet'];
  const total = Object.fromEntries(verdicts.map(verdict => [verdict, results.filter(entry => entry.verdict === verdict).length]));
  const before = meta.avant ? { commit: meta.avant.commit, essais: new Map(meta.avant.resultats.map(entry => [entry.essai, entry])) } : null;
  const since = entry => (before ? ` ${sinceOf(entry, before)} |` : '');
  const rows = results.map(entry => `| \`${entry.essai}\` | ${entry.serveur} | ${entry.verdict}${entry.commit && entry.commit !== meta.commit ? ` (à \`${entry.commit}\`)` : ''} | ${entry.ok} | ${entry.failed} | ${entry.constats} | ${entry.seconds} | ${entry.first.replace(/\|/g, '/')} |${since(entry)}`);
  return [
    `# Relevé du labo « vrai Grist » : ${meta.date}`, '',
    `Écrit par \`labo/lanceur.mjs\` (ne pas modifier à la main). Dernier commit du code mesuré : \`${meta.commit}\`. Chromium, passe par défaut de chaque essai (français, clair, 700 × 400 quand il s'agit d'une interface).`,
    `Joués : ${results.length} essais sur ${meta.available} (${meta.mode}). ${verdicts.map(verdict => `${verdict} : ${total[verdict]}`).join(' ; ')}.`, '',
    'Un essai « saute » quand le serveur qu\'il demande ne répond pas ; « muet » : sortie 0 sans aucune ligne OK. Les verdicts sont ceux d\'UNE passe : un échec isolé se rejoue (`node run-….mjs`) avant de conclure.', '',
    `| Essai | Serveur | Verdict | OK | Échecs | Constats | Secondes | Premier échec |${before ? ' Rouge depuis |' : ''}`, `| --- | --- | --- | ---: | ---: | ---: | ---: | --- |${before ? ' --- |' : ''}`, ...rows, '',
    ...(before ? [`« Rouge depuis » : l'essai rouge est rejoué sur un ancien arbre (\`${before.commit}\`) : « déjà sur … » = il l'était avant les derniers lots, « après … » = il passait, « ? » = non joué là-bas.`, ''] : []),
    ...sizeWatch(),
  ].join('\n');
}

async function main() {
  const options = parse(process.argv.slice(2));
  const files = readdirSync(LAB).filter(name => /^run-.*\.mjs$/.test(name)).sort();
  // Seulement les essais rouges d'un relevé (`--rouges-de`), pour les rejouer sur un ancien arbre.
  const reds = options.rougesDe ? new Set(JSON.parse(readFileSync(options.rougesDe, 'utf8')).resultats.filter(entry => RED.has(entry.verdict)).map(entry => entry.essai)) : null;
  const planned = files.map(file => { const source = readFileSync(join(LAB, file), 'utf8'); return { file, essai: file.replace(/\.mjs$/, ''), serveur: serverOf(source), reglage: serverOf(source) === 'reel' ? settingOf(source) : '' }; })
    .filter(entry => !options.seulement || options.seulement.test(entry.essai))
    .filter(entry => !options.reglage || entry.reglage === options.reglage)
    .filter(entry => options.serveur === 'tous' || (options.serveur === 'reel' ? entry.serveur === 'reel' : entry.serveur !== 'reel'))
    .filter(entry => !reds || reds.has(entry.essai));
  if (options.liste) { for (const entry of planned) process.stdout.write(`${entry.serveur.padEnd(7)} ${(entry.reglage || '-').padEnd(15)} ${entry.essai}\n`); return; }

  // Le commit du code MESURÉ : le dernier qui a touché ce que le labo sert (pas un commit d'essais ou de notes), pour qu'un relevé interrompu se reprenne.
  const commit = git('log', '-1', '--format=%h', '--', '../js', '../css', '../atelier', '../transfer', '../manifestes', '../index.html', '../vendor', '../bibliotheques', '../kit', '../apps');
  const date = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const out = options.dossier ? join(OUT, options.dossier) : OUT;
  const jsonPath = join(out, 'resultats.json');
  mkdirSync(out, { recursive: true });
  mkdirSync(LOGS, { recursive: true });
  let results = [];
  if (options.reprendre && existsSync(jsonPath)) {
    const before = JSON.parse(readFileSync(jsonPath, 'utf8'));
    if (before.commit === commit) results = before.resultats;
  }

  const repo = process.env.REPO_DIR || join(LAB, '..', '..');
  // Les essais du kit et de Publipostage+ cherchent leur dépôt par `KIT_DIR` et `PP_DIR` (sinon un chemin de la machine du porteur) : ce sont les sous-modules de l'arbre joué.
  const env = { ...process.env, REPO_DIR: repo, KIT_DIR: process.env.KIT_DIR || join(repo, 'prototype', 'kit'), PP_DIR: process.env.PP_DIR || join(repo, 'prototype', 'apps', 'publipostage') };
  const started = [];
  const needsStatic = planned.some(entry => entry.serveur !== 'reel');
  if (needsStatic && !(await up(`http://127.0.0.1:${STATIC_PORT}/`))) {
    const server = spawn('node', ['lab-server.mjs'], { cwd: LAB, env, detached: true, stdio: 'ignore' });
    started.push(server);
    for (let i = 0; i < 30 && !(await up(`http://127.0.0.1:${STATIC_PORT}/`)); i++) await new Promise(resolve => setTimeout(resolve, 500));
  }
  let reelUp = await up(`${GRIST}/status`);
  if (!reelUp && options.demarrerReel && planned.some(entry => entry.serveur === 'reel')) {
    spawnSync('bash', ['vrai-serveur.sh'], { cwd: LAB, env, stdio: 'inherit' });
    reelUp = await up(`${GRIST}/status`);
  }

  const avant = options.avant ? JSON.parse(readFileSync(options.avant, 'utf8')) : null;
  const write = () => {
    const meta = { date, commit, available: files.length, mode: options.serveur, ...(avant ? { avant: { commit: avant.commit, resultats: avant.resultats } } : {}) };
    const sorted = [...results].sort((a, b) => a.essai.localeCompare(b.essai));
    writeFileSync(jsonPath, `${JSON.stringify({ ...meta, resultats: sorted }, null, 1)}\n`);
    writeFileSync(join(out, 'RESULTATS.md'), table(sorted, meta));
  };

  for (const entry of planned) {
    if (results.some(done => done.essai === entry.essai && done.verdict !== 'délai' && !(done.verdict === 'saute' && options.reglage && reelUp))) continue;
    // Un essai qui demande un réglage du serveur que celui du relevé n'a pas n'est pas joué : il « saute » en le disant (`--reglage` le joue, serveur relancé avec ce réglage).
    const wrongSetting = entry.serveur === 'reel' && entry.reglage !== options.reglage;
    const skipped = entry.serveur === 'reel' && (!reelUp || wrongSetting);
    const played = skipped ? { code: 2, timedOut: false, output: '', seconds: 0 } : await play(entry.file, { delai: options.delai, env });
    const tallied = tally(played.output);
    const verdict = verdictOf({ code: played.code, timedOut: played.timedOut, tallied, skipped });
    const first = wrongSetting ? `demande le serveur « ${entry.reglage} » : --reglage ${entry.reglage}` : verdict === 'plante' ? crashOf(played.output) : tallied.first;
    writeFileSync(join(LOGS, `${entry.essai}.log`), played.output);
    results = results.filter(done => done.essai !== entry.essai);
    results.push({ essai: entry.essai, serveur: entry.serveur, ...(entry.reglage ? { reglage: entry.reglage } : {}), verdict, ok: tallied.ok, failed: tallied.failed, constats: tallied.constats, seconds: played.seconds, first });
    process.stdout.write(`${verdict.padEnd(7)} ${entry.essai} (${tallied.ok} OK, ${tallied.failed} ÉCHEC, ${played.seconds} s)\n`);
    write();
  }
  write();
  for (const server of started) { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* déjà arrêté */ } }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
