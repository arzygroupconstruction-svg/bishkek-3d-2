// Собирает карту в один файл, который открывается без интернета (в том числе в старом браузере Android-экранов).
// Один раз: npm i --prefix <папка> esbuild three@0.180.0 · затем: node pack.mjs <папка> <куда.html>
import { createRequire } from 'node:module'; import { readFileSync, writeFileSync } from 'node:fs'; import { resolve } from 'node:path';
const [kit, out] = process.argv.slice(2).map((p) => resolve(p)), need = createRequire(kit + '/x.js');
const { build, transform } = need('esbuild'), target = 'chrome70';
const { outputFiles: [code] } = await build({
  entryPoints: ['scene.js'], bundle: true, minify: true, write: false, format: 'esm', target, supported: { 'top-level-await': true }, charset: 'utf8', nodePaths: [kit + '/node_modules'],
  define: { 'import.meta.url': '"file:///"' },
  plugins: [{ name: 'three', setup(b) { b.onResolve({ filter: /^https:.*three\.module\.js$/ }, (a) => b.resolve('three', { kind: a.kind, resolveDir: a.resolveDir })); } }],
});
const text = (f) => readFileSync(f, 'utf8'), b64 = (f) => readFileSync(f).toString('base64');
let page = text('index.html'); const { code: css } = await transform(text('style.css'), { loader: 'css', target });
// шрифты: латиница и кириллица
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36' } }); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; };
const faces = (await (await get(page.match(/https:\/\/fonts\.googleapis\.com[^"]+/)[0])).text()).split('/* ').filter((f) => /^(latin|cyrillic|cyrillic-ext) \*/.test(f)).map((f) => f.slice(f.indexOf('@')));
const fonts = await Promise.all(faces.map(async (f) => { const url = f.match(/https:[^)]+/)[0]; return f.replace(url, `data:font/woff2;base64,${Buffer.from(await (await get(url)).arrayBuffer()).toString('base64')}`); }));
const data = Object.fromEntries(['city.bin', 'city.json', 'near.json'].map((f) => [f, b64('data/' + f)]));
page = page.replace(/ *<link rel="(preconnect|stylesheet)" href="https[^>]+>\n/g, '').replace(/ *<script type="importmap">.*?<\/script>\n/s, '')
  .replace(/<link rel="stylesheet" href="style\.css[^>]+>/, () => `<style>${fonts.join('')}${css}</style>`)
  .replace(/<script src="([\w-]+\.js)[^>]+><\/script>/g, (_, f) => `<script>${text(f)}</script>`)
  .replace(/<script type="module"[^>]+><\/script>/, () => `<script>if (![].at) Array.prototype.at = function (i) { return this[i < 0 ? this.length + i : i]; };\n{ const data = ${JSON.stringify(data)}, web = fetch; fetch = (u) => web('data:;base64,' + data[u.split('/').pop()]); }</script>\n  <script type="module">(async () => {${code.text}})();</script>`);
const left = page.match(/(?:src|href)="(?!data:)[^"]+"|url\((?!data:|["']?#)[^)]+\)|cdn\.jsdelivr[^"']*/g); if (left) throw new Error('осталась ссылка наружу: ' + left.slice(0, 3));
writeFileSync(out, page); console.log(out, (page.length / 1e6).toFixed(1), 'МБ,', fonts.length, 'шрифтов');
