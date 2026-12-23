import { assertDataScope } from './data-scope.mjs';
import { readdir, readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, pbkdf2Sync, createCipheriv, createHash } from 'node:crypto';

const password = process.env.TREAGEWEB_PASSWORD;
const username = process.env.TREAGEWEB_USER;
if (!password) throw new Error('TREAGEWEB_PASSWORD måste vara satt.');
if (!username) throw new Error('TREAGEWEB_USER måste vara satt.');
const input = path.resolve(process.argv[2] || 'dist');
const output = path.resolve(process.argv[3] || 'public');
if (output === input || input.startsWith(output + path.sep) || output.startsWith(input + path.sep)) {
  throw new Error('Indata och utdata måste vara separata kataloger.');
}
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.csv': 'text/csv; charset=utf-8', '.pdf': 'application/pdf' };
const files = Object.create(null);
async function collect(dir, prefix = '') {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isSymbolicLink()) throw new Error('Symboliska länkar tillåts inte i dist.');
    if (entry.isDirectory()) await collect(path.join(dir, entry.name), relative + '/');
    else if (entry.isFile()) {
      const body=await readFile(path.join(dir, entry.name));
      if (entry.name.endsWith('.json')) assertDataScope(JSON.parse(body.toString('utf8')),relative);
      files[relative] = { type: types[path.extname(entry.name).toLowerCase()] || 'application/octet-stream', body };
    }
  }
}
await collect(input);
files['treageweb-style.css'] = {
  type: types['.css'],
  body: await readFile(new URL('../web/style.css', import.meta.url)),
};
files['treage-logo-transparent.png'] = {
  type: types['.png'],
  body: await readFile(new URL('../web/treage-logo-transparent.png', import.meta.url)),
};
files['treage-brand.css'] = {
  type: types['.css'],
  body: await readFile(new URL('../web/branding.css', import.meta.url)),
};
const projects = ['treage', 'blankdiss', 'reports', 'insider', 'capitalactions'].filter(name => files[name + '/index.html']);
if (!projects.length) throw new Error('dist saknar webbplatser med index.html; ingen tom webb publiceras.');
for (const name of ['index.html', '404.html', 'sw.js', 'gate.html', 'gate.js', 'session.js', 'treageweb-menu.js']) {
  if (files[name]) throw new Error('Reserverat filnamn i dist: ' + name);
}
const labels = { treage: 'Treage', blankdiss: 'Blankdiss', reports: 'Reports', insider: 'Insider', capitalactions: 'Kapitalallokering' };
const childProjects = ['blankdiss', 'reports', 'insider', 'capitalactions'];
const descriptions = {
  treage: 'Sammanvägning och tvärkällsanalys av Blankdiss, Reports, Insider och Kapitalallokering.',
  blankdiss: 'Blankningsdata, händelser och blankningsbaserade analyser.',
  reports: 'Rapporter, konsensus och kursreaktioner.',
  insider: 'Insynstransaktioner och insiderbaserade analyser.',
  capitalactions: 'Kapitalhändelser och deras instrumentvisa källresultat i Treage.',
};
const projectCard = (name, featured = false) => {
  const available = projects.includes(name);
  const href = name === 'treage' ? './treage/index.html' : `./${name}/`;
  const content = `<span class="eyebrow">${featured ? 'HUVUDSIDA' : 'UNDERLAG'}</span><h2>${labels[name]}</h2><p>${descriptions[name]}</p><strong class="project-open">${available ? `Öppna ${labels[name]} →` : 'Webb inväntar leverans'}</strong>`;
  return available
    ? `<a class="card project-card${featured ? ' featured' : ''}" href="${href}">${content}</a>`
    : `<div class="card project-card unavailable${featured ? ' featured' : ''}" aria-disabled="true">${content}</div>`;
};
const projectMenu = projectCard('treage', true) + childProjects.map(name => projectCard(name)).join('');
let treageStatus = {};
if (files['treage/signal_status.json']) treageStatus = JSON.parse(files['treage/signal_status.json'].body.toString('utf8'));
const signalCount = treageStatus.active_signals === 0 ? '0' : '—';
let treageProspectiveStatus = {};
if (files['treage/prospective_status.json']) {
  treageProspectiveStatus = JSON.parse(files['treage/prospective_status.json'].body.toString('utf8'));
}
// Candidate inventory is owned by the frozen prospective family. The signal
// gate intentionally reports only active signals and does not duplicate it.
const candidateCount = Number.isInteger(treageStatus.candidate_count)
  ? treageStatus.candidate_count
  : Number.isInteger(treageProspectiveStatus.candidate_count)
    ? treageProspectiveStatus.candidate_count
    : '—';
const overview = `<section class="cards signal-overview" aria-label="Signalöversikt"><article class="card"><div class="eyebrow">Köpsignaler</div><div class="stat-value"><a class="signal-count buy" href="./treage/koplage.html">${signalCount}</a></div><p>Aktuella och validerade</p></article><article class="card"><div class="eyebrow">Säljsignaler</div><div class="stat-value"><a class="signal-count sell" href="./treage/saljlage.html">${signalCount}</a></div><p>Aktuella och validerade</p></article><article class="card"><div class="eyebrow">Frysta forskningskandidater</div><div class="stat-value"><a href="./treage/bedomning.html">${candidateCount}</a></div><p>Upp- och nedgångsspår under uppföljning</p></article><article class="card"><div class="eyebrow">Informationskällor</div><div class="stat-value">4</div><p>Blankdiss, Reports, Insider och Kapitalallokering</p></article></section>`;
const coveragePanel = files['coverage-headlines.html']
  ? `<section class="panel"><div class="section-header"><span class="eyebrow">DATAKVALITET</span><h2>Täckning per modul</h2><p>Varje modul använder sitt eget täckningsmått och sin egen nämnare.</p></div>${files['coverage-headlines.html'].body.toString('utf8')}<p><a class="detail-link" href="./tackningsgrad.html">Se täckningsförändringar och åtgärdsorsaker →</a></p></section>`
  : '<section class="panel"><h2>Täckning per modul</h2><p>Ingen verifierad täckningsrapport finns i denna byggning.</p></section>';
const mainMenu = projects.includes('treage') ? '<nav class="tabs" aria-label="Huvudmeny"><a class="tab active" aria-current="page" href="./">Hem</a><a class="tab" href="./treage/koplage.html">Köpläge</a><a class="tab" href="./treage/saljlage.html">Säljläge</a><a class="tab" href="./treage/events.html">Händelser</a><a class="tab" href="./treage/bedomning.html">Bedömning</a><a class="tab" href="./treage/sparbarhet.html">Bevakning</a></nav>' : '';
const homeProjectMenu = projects.map(name => `<a href="${name === 'treage' ? './treage/' : `./${name}/`}">${labels[name]}</a>`).join('') + '<hr><a href="./tackningsgrad.html">Täckningsgrad</a><a href="./dataanalys.html">Dataanalys</a><a href="./granskningsko.html">Granskningskö</a>';
const home = `<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="Treage sammanväger analyser från Blankdiss, Reports, Insider och Kapitalallokering."><title>Treage – samlad analys</title><link rel="stylesheet" href="./treageweb-style.css"></head><body><a class="skip-link" href="#main">Till innehållet</a><header class="hero"><div class="container"><details class="project-switcher"><summary>Meny</summary><nav aria-label="Projektmeny">${homeProjectMenu}</nav></details><div class="brand"><img class="brand-logo" src="./treage-logo-transparent.png" alt="Treage" width="1241" height="355"></div><h1>Samlad analys av marknadens informationskällor</h1><p class="lead">Treage väger samman tidsstämplade resultat från Blankdiss, Reports, Insider och Kapitalallokering och undersöker möjliga köp- och säljsignaler.</p>${mainMenu}</div></header><main id="main" class="container main-content">${overview}${coveragePanel}<section class="panel"><div class="section-header"><span class="eyebrow">SIGNALSTATUS</span><h2>Signalläget</h2><p>Historiska samband och experiment är undersökningsunderlag. En signal kräver en tydlig regel, tillräcklig datatäckning och prospektiv validering.</p></div></section><nav class="project-menu" aria-label="Öppna Treage och dess källprojekt">${projectMenu}</nav></main><footer class="container footer"><span>Treage · Tvärkällsanalys</span><button id="logout" type="button">Lås webben</button></footer></body></html>`;
files['index.html'] = { type: types['.html'], body: Buffer.from(home) };
// Every encrypted HTML page gets the same session controls, including child sites.
for (const [relative, file] of Object.entries(files)) {
  if (!relative.endsWith('.html')) continue;
  const root = '../'.repeat(relative.split('/').length - 1) || './';
  const script = `<script src="${root}session.js" defer></script>`;
  let html = file.body.toString('utf8').replace(/<span\b[^>]*class=["'][^"']*\bbrand-note\b[^"']*["'][^>]*>[\s\S]*?<\/span>/gi, '');
  if (/<div\b[^>]*class=["']brand["'][^>]*>/.test(html)) {
    html = html.replace(/(<div\b[^>]*class=["']brand["'][^>]*>)[\s\S]*?<\/div>/g,
      (_, opening) => `${opening}<img class="brand-logo" src="${root}treage-logo-transparent.png" alt="Treage" width="1241" height="355"></div>`);
    html = html.replace(/<link\b[^>]*href=["'][^"']*treage-brand\.css(?:\?[^"']*)?["'][^>]*>/g, '');
    html = html.replace(/<\/head>/i, `<link rel="stylesheet" href="${root}treage-brand.css"></head>`);
  }
  file.body = Buffer.from(/<\/body>/i.test(html) ? html.replace(/<\/body>/i, script + '</body>') : html + script);
}
const salt = randomBytes(16), iterations = 600000;
const key = pbkdf2Sync(`${username}\0${password}`, salt, iterations, 32, 'sha256');
function encrypt(body) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(body), cipher.final(), cipher.getAuthTag()]);
  return { iv: iv.toString('base64'), body: encrypted };
}
const verifier = encrypt(Buffer.from('Treageweb encrypted website v1'));
const manifestFiles = Object.create(null);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
for (const [relative, file] of Object.entries(files)) {
  const encrypted = encrypt(file.body);
  const encryptedPath = 'encrypted/' + relative + '.bin';
  const destination = path.join(output, encryptedPath);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, encrypted.body);
  manifestFiles[relative] = { type: file.type, path: encryptedPath, iv: encrypted.iv };
}
key.fill(0);
const manifest = JSON.stringify({
  version: 1,
  salt: salt.toString('base64'),
  iterations,
  verifier: { iv: verifier.iv, ciphertext: verifier.body.toString('base64') },
  files: manifestFiles,
});
const buildVersion = createHash('sha256').update(manifest).digest('hex').slice(0, 16);
const manifestName = 'manifest-' + createHash('sha256').update(manifest).digest('hex') + '.json';
const gate = await readFile(new URL('../web/gate.html', import.meta.url), 'utf8');
const shell = gate.replace('__ROOT__', './').replace('__BUILD_VERSION__', buildVersion);
await writeFile(path.join(output, 'gate.html'), shell);
const basePath = '/' + (process.env.SITE_BASE_PATH || '').replace(/^\/+|\/+$/g, '');
await writeFile(path.join(output, '404.html'), gate.replace('__ROOT__', basePath.replace(/\/$/, '') + '/').replace('__BUILD_VERSION__', buildVersion));
for (const file of Object.keys(files).filter(name => name.endsWith('.html'))) {
  await mkdir(path.dirname(path.join(output, file)), { recursive: true });
  const root = '../'.repeat(file.split('/').length - 1) || './';
  await writeFile(path.join(output, file), gate.replace('__ROOT__', root).replace('__BUILD_VERSION__', buildVersion));
}
await writeFile(path.join(output, manifestName), manifest);
const gateScript = (await readFile(new URL('../web/gate.js', import.meta.url), 'utf8')).replace('__BUILD_VERSION__', buildVersion);
await writeFile(path.join(output, 'gate.js'), gateScript);
const sessionScript = (await readFile(new URL('../web/session.js', import.meta.url), 'utf8')).replace('__BUILD_VERSION__', buildVersion);
await writeFile(path.join(output, 'session.js'), sessionScript);
const worker = (await readFile(new URL('../web/sw.js', import.meta.url), 'utf8')).replace('__MANIFEST__', manifestName);
await writeFile(path.join(output, 'sw.js'), worker);
await writeFile(path.join(output, '.nojekyll'), '');
console.log(`Krypterade ${Object.keys(files).length} filer från ${projects.length} projekt i separata paket.`);
