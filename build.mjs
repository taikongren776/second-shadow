import { build } from 'esbuild';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const read = f=>readFileSync(f,'utf8');
const js = (await build({
  entryPoints:['src/main.js'], bundle:true, write:false, minify:true,
  platform:'browser', format:'iife', target:'es2020', legalComments:'inline'
})).outputFiles[0].text;
const face = readFileSync('src/fonts/ShadowSerif.woff2').toString('base64');
const css = read('src/style.css').replace('FONT_BASE64',face);
const notice = [read('node_modules/three/LICENSE'),read('src/fonts/OFL.txt')].join('\n');
writeFileSync('THIRD_PARTY.txt',notice);
const result = read('src/page.html')
  .replace('/*CSS*/',()=>css)
  .replace('/*APP*/',()=>js.replace(/<\/script/gi,'<\\/script'))
  .replace('</html>',()=>'<!--\n'+notice.replace(/--/g,'—')+'\n-->\n</html>');
writeFileSync('index.html',result);
console.log('index.html · '+Math.round(Buffer.byteLength(result)/1024)+' KiB');
mkdirSync('proof',{recursive:true});
await build({
  entryPoints:['tests/geometry.mjs'],bundle:true,minify:true,platform:'node',
  format:'esm',target:'node18',outfile:'proof/check-offline.mjs',
  banner:{js:'/* '+read('node_modules/three/LICENSE')+' */'}
});
