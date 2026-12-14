import {readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync} from 'node:fs';
import {extname} from 'node:path';
import {createHash} from 'node:crypto';

const mime = {'.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.txt': 'text/plain', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png'};
const assets = {};
for (const file of readdirSync('static', {recursive: true, withFileTypes: true})) {
  if (!file.isFile()) continue;
  const path = file.parentPath + '/' + file.name;
  const extension = extname(path);
  const bytes = readFileSync(path);
  const url = path.replace(/^static\/(js|css|assets)\//, 'games/$1/');
  assets['/' + url] = [mime[extension], bytes.toString(['.woff2', '.webp', '.png'].includes(extension) ? 'base64' : 'utf8'), ['.woff2', '.webp', '.png'].includes(extension)];
}
// Publish the stylesheet with the HTML so a cached sheet cannot leave the
// page using a layout from another release. Use absolute font paths in HTML.
const stylesheet = assets['/static/style.css'][1];
const operationsStyle = assets['/static/operations.css'][1];
const scripts = new Map();
function renderPage(name) {
  return readFileSync('pages/' + name + '.html', 'utf8')
    .replace('<link rel="stylesheet" href="/static/style.css">', () => `<style>
${stylesheet}${name === "game" || name === "lobby" ? "\n" + operationsStyle : ""}
</style>`)
    .replace(/src="(\/static\/[a-z-]+\.js)(?:\?[^"]*)?"/g, (_, path) => {
      if (!scripts.has(path)) {
        const asset = assets[path];
        const hash = createHash('sha256').update(asset[1]).digest('hex').slice(0, 12);
        const versioned = path.replace(/\.js$/, `.${hash}.js`);
        assets[versioned] = asset;
        scripts.set(path, versioned);
      }
      return `src="${scripts.get(path)}"`;
    });
}
const pages = Object.fromEntries(['guest', 'signin', 'lobby', 'game', 'log'].map(name => [name, renderPage(name)]));
// Bundle the same targeting, timing and damage rules for authoritative results.
const rules=['config','state','util','battle'].map(name=>readFileSync('static/js/'+name+'.js','utf8')).join('\n');
const simulation=`function simulate(plan,initialSeed){
  const headless=true,ui=()=>{},hud=()=>{};
  let outcome;
  ${rules}
  Object.assign(PLAN,plan);
  seed=initialSeed;
  reset();start();
  while(!outcome && tick<20000){
    tick++;
    const due=timers.filter(t=>t.due<=tick);
    timers=timers.filter(t=>t.due>tick);
    due.forEach(t=>t.fn());
    shots=shots.filter(sh=>{
      sh.age++;
      if(sh.kind==='beam'&&!sh.s.alive)return false;
      const impact=sh.kind==='beam'?sh.charge+1:sh.dur;
      if(sh.age<impact)return true;
      if(sh.dmg)hit(sh.t,sh.dmg);
      return false;
    });
  }
  if(!outcome)throw new Error('Simulation limit');
  return outcome;
}`;
const worker = simulation+'\n'+readFileSync('worker/index.mjs', 'utf8');
const auth = readFileSync('worker/auth.mjs', 'utf8');
const manifest = JSON.parse(readFileSync('.openai/hosting.json', 'utf8'));
mkdirSync('dist/server', {recursive: true});
mkdirSync('dist/.openai', {recursive: true});
mkdirSync('dist/server/drizzle', {recursive: true});
mkdirSync('dist/drizzle', {recursive: true});
for (const migration of readdirSync('drizzle').filter(file => file.endsWith('.sql'))) {
  copyFileSync('drizzle/' + migration, 'dist/server/drizzle/' + migration);
  copyFileSync('drizzle/' + migration, 'dist/drizzle/' + migration);
}
copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');
writeFileSync('dist/server/wrangler.json', JSON.stringify({
  name: manifest.project_id,
  main: 'index.js',
  compatibility_date: '2026-01-01',
  d1_databases: [{binding: 'DB', database_name: 'DB', database_id: 'DB', migrations_dir: 'drizzle'}],
}));
writeFileSync('dist/server/index.js', `const ASSETS = ${JSON.stringify(assets)};\nconst PAGES = ${JSON.stringify(pages)};\n${auth}\n${worker}`);
