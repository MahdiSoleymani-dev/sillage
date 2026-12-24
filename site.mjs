// node site.mjs  ->  sillage-site.zip : the hero as separate files for the web server. Every link is stamped with this
// upload's version (a hash of the files), so a host's cache, which may keep scripts and pictures for hours, never mixes
// old and new files.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import zlib from 'node:zlib';
const R = 'hero', OUT = 'sillage-site.zip';
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(R).sort().map(f => [path.relative(R, f).replaceAll(path.sep, '/'), fs.readFileSync(f)]);
const h = crypto.createHash('sha1'); for (const [n, b] of files) h.update(n).update(b); const V = h.digest('hex').slice(0, 8);
const body = [], index = []; let at = 0;
for (let [name, b] of files) {
  if (name === 'index.html' || name === 'hero.js') b = Buffer.from(b.toString('utf8').replace(/\?v=dev/g, `?v=${V}`).replace("const V = 'dev';", `const V = '${V}';`));
  const n = Buffer.from(name), z = zlib.deflateRawSync(b), head = Buffer.alloc(26);          // the fields both zip headers share
  head.writeUInt16LE(20, 0); head.writeUInt16LE(0x800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(0x21, 8);
  head.writeUInt32LE(zlib.crc32(b), 10); head.writeUInt32LE(z.length, 14); head.writeUInt32LE(b.length, 18); head.writeUInt16LE(n.length, 22);
  const tail = Buffer.alloc(14); tail.writeUInt32LE(at, 10);
  body.push(Buffer.from('PK\x03\x04'), head, n, z); index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), head, tail, n); at += 30 + n.length + z.length;
}
const dir = Buffer.concat(index), end = Buffer.alloc(22); end.write('PK\x05\x06', 'latin1');
end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
fs.writeFileSync(OUT, Buffer.concat([...body, dir, end]));
console.log(OUT, 'version', V, files.length, 'files', Math.round(fs.statSync(OUT).size / 1024), 'KB');
