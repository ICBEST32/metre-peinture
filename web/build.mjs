import {build} from 'esbuild';import fs from 'fs';
const stub={name:'stub',setup(b){b.onResolve({filter:/^(html2canvas|dompurify|canvg)$/},a=>({path:a.path,namespace:'stub'}));b.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:'export default null'}))}};
const r=await build({entryPoints:['src/lib.js'],bundle:true,minify:true,format:'iife',write:false,plugins:[stub],target:'safari16',legalComments:'none'});
const rd=f=>fs.readFileSync('src/'+f,'utf8'),safe=s=>s.replace(/<\/script/gi,'<\\/script');
const js=[r.outputFiles[0].text,...['charts.js','core.js','view3d.js','pdf.js','sky.js','app.js'].map(rd)].map(s=>`<script>\n${safe(s)}\n</script>`).join('\n');
const out=rd('index.html').replace('/*CSS*/',()=>`@font-face{font-family:"Outfit Variable";font-weight:100 900;src:url(data:font/woff2;base64,${fs.readFileSync('node_modules/@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2','base64')}) format("woff2")}\n`+rd('style.css')).replace('<!--JS-->',()=>js);
fs.mkdirSync('dist',{recursive:true});fs.writeFileSync('dist/index.html',out);fs.mkdirSync('../ios/Web',{recursive:true});fs.writeFileSync('../ios/Web/index.html',out);console.log((out.length/1e6).toFixed(2)+' Mo');
