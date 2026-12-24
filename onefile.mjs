// node onefile.mjs  ->  sillage-mobile.html : the whole hero in a single file that opens straight from a phone's storage
import fs from 'node:fs'; import path from 'node:path';
const R = 'hero/', OUT = 'sillage-mobile.html', F = {};
const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => { const p = path.posix.join(d, e.name); e.isDirectory() ? walk(p) : p.endsWith('.webp') && (F[p.slice(R.length)] = 'data:image/webp;base64,' + fs.readFileSync(p).toString('base64')); });
walk('hero/img');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
let h = fs.readFileSync(R + 'index.html', 'utf8');
h = h.replace(/\s*<link[^>]*rel="preload"[^>]*as="image"[^>]*>/g, '')
  .replace(/<link[^>]*href="hero\.css[^"]*"[^>]*>/, () => `<style>\n${fs.readFileSync(R + 'hero.css', 'utf8')}</style>`)
  .replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, m => m.replace('>', ' media="print" onload="this.media=\'all\'">'))   // never wait for the font server
  .replace(/(srcset|src)="(img\/[^"]+)"/g, (_, a, p) => { if (!F[p]) throw Error('missing ' + p); return `${a}="${F[p]}"`; })
  .replace(/<script src="bottle\.js[^"]*"><\/script>/, () => `<script>window.FILES=${JSON.stringify(F)}</script>\n<script>${safe(fs.readFileSync(R + 'bottle.js', 'utf8'))}</script>`)
  .replace(/<script src="hero\.js[^"]*"><\/script>/, () => `<script>${safe(fs.readFileSync(R + 'hero.js', 'utf8'))}</script>`);
const left = h.match(/(?:src|href|srcset)="(?!data:|https:|#|\.\/")[^"]{1,60}"/g); if (left) throw Error('still external: ' + left);
fs.writeFileSync(OUT, h); console.log(OUT, (h.length / 1024 | 0) + ' KB', Object.keys(F).length + ' pictures');
