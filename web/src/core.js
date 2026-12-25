// Géométrie, métré et devis : fonctions pures, testées par test/core.test.cjs
const Core=(()=>{
const r2=n=>Math.round((n+1e-9)*100)/100, uid=()=>Math.random().toString(36).slice(2,9);
const nx=(a,i)=>a[(i+1)%a.length], pv=(a,i)=>a[(i-1+a.length)%a.length];
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const signed=p=>p.reduce((s,a,i)=>{const b=nx(p,i);return s+a[0]*b[1]-b[0]*a[1]},0)/2;
const wall=()=>({finish:'paint',color:'#F1EEE6',pattern:'rayures'});
function room(name,pts,h=2.5){return{id:uid(),name,height:h,points:pts,walls:pts.map(wall),openings:[],objects:[],
  ceiling:{on:true,color:'#FFFFFF'},floor:'chene',prep:'normale',support:'peint',primer:false,skirting:true,doors:true}}
// Changer une longueur en gardant les angles droits : on déplace le mur suivant.
function setLen(r,i,L){const p=r.points,n=p.length,a=p[i],b=p[(i+1)%n],d=dist(a,b);if(!(L>.05)||!d)return;
  const k=(L-d)/d,dx=(b[0]-a[0])*k,dy=(b[1]-a[1])*k;
  for(const j of[(i+1)%n,(i+2)%n])if(j!==i)p[j]=[r2(p[j][0]+dx),r2(p[j][1]+dy)];clampOpen(r)}
function moveCorner(r,i,x,y){const p=r.points,n=p.length,o=p[i];
  for(const j of[(i+1)%n,(i-1+n)%n]){const q=p[j];if(Math.abs(q[0]-o[0])<.03)q[0]=x;else if(Math.abs(q[1]-o[1])<.03)q[1]=y}
  p[i]=[x,y];clampOpen(r)}
// Glisse un mur parallèlement à lui-même, d (m) vers la droite du sens de tracé.
function moveWall(r,i,d){const p=r.points,a=p[i],b=nx(p,i),L=dist(a,b)||1,n=[(b[1]-a[1])/L*d,-(b[0]-a[0])/L*d];
  for(const q of[a,b]){q[0]=r2(q[0]+n[0]);q[1]=r2(q[1]+n[1])}clampOpen(r)}
// Angle intérieur au point i, en degrés.
function angle(r,i){const p=r.points,b=p[i],a=pv(p,i),c=nx(p,i),t=Math.atan2(a[1]-b[1],a[0]-b[0])-Math.atan2(c[1]-b[1],c[0]-b[0]);return Math.round(((t*180/Math.PI)%360+360)%360)}
function inside(P,x,y){let k=false;P.forEach((p,i)=>{const q=nx(P,i);if((p[1]>y)!==(q[1]>y)&&x<(q[0]-p[0])*(y-p[1])/(q[1]-p[1])+p[0])k=!k});return k}
function clampOpen(r){for(const o of r.openings){const L=dist(r.points[o.wall],nx(r.points,o.wall));
  o.w=Math.min(o.w,r2(L));o.h=Math.min(o.h,r.height);o.sill=Math.max(0,Math.min(o.sill,r2(r.height-o.h)));
  o.pos=r2(Math.max(o.w/2,Math.min(L-o.w/2,o.pos)))}}
function split(r,i){const a=r.points[i],b=nx(r.points,i),L=dist(a,b)/2;
  r.points.splice(i+1,0,[r2((a[0]+b[0])/2),r2((a[1]+b[1])/2)]);r.walls.splice(i+1,0,{...r.walls[i]});
  for(const o of r.openings){if(o.wall>i)o.wall++;else if(o.wall===i&&o.pos>L){o.wall++;o.pos-=L}}clampOpen(r)}
function dropCorner(r,i){if(r.points.length<4)return;const prev=(i-1+r.points.length)%r.points.length,L=dist(r.points[prev],r.points[i]);
  for(const o of r.openings)if(o.wall===i){o.wall=prev;o.pos+=L}
  r.points.splice(i,1);r.walls.splice(i,1);
  for(const o of r.openings)if(o.wall>i)o.wall--;clampOpen(r)}
function measure(r){const p=r.points,walls=p.map((a,i)=>{const len=dist(a,nx(p,i)),op=r.openings.filter(o=>o.wall===i),cut=op.reduce((s,o)=>s+o.w*o.h,0);
    return{len,gross:len*r.height,cut,net:Math.max(0,len*r.height-cut)}});
  const floor=Math.abs(signed(p)),per=walls.reduce((s,w)=>s+w.len,0);
  const atFloor=r.openings.filter(o=>o.type!=='window').reduce((s,o)=>s+o.w,0);
  return{walls,floor,per,skirt:Math.max(0,per-atFloor),doors:r.openings.filter(o=>o.type==='door').length,
    net:walls.reduce((s,w)=>s+w.net,0),volume:floor*r.height}}
const SUPPORTS={peint:'Mur déjà peint',placo:'Placo neuf',platre:'Plâtre',tapisse:'Papier peint',bois:'Bois',beton:'Béton'};
const PREP={legere:['Préparation légère (lessivage, rebouchage ponctuel)',.5],normale:['Préparation (rebouchage, ponçage)',1],lourde:['Préparation lourde (enduit de lissage, ponçage)',2.5]};
function takeoff(pr,s){
  const lines=[],mat={},add=(room,label,qty,unit,h,m)=>{qty=r2(qty);if(qty<=0)return;
    const pu=r2(h*s.rate+m);lines.push({room,label,qty,unit,pu,total:r2(qty*pu),hours:qty*h})};
  const paint=(k,name,color,m2,coats,price)=>{const l=m2*coats/s.yield*(1+s.waste/100);
    const e=mat[k]??={name,color,litres:0,m2:0,price};e.litres+=l;e.m2+=m2};
  const pm=(coats,price)=>coats/s.yield*(1+s.waste/100)*price*(1+s.margin/100);
  for(const r of pr.rooms){const m=measure(r),n=r.name;let painted=0;
    const groups={},papers={};
    r.walls.forEach((w,i)=>{const a=m.walls[i].net;if(w.finish==='paint'){(groups[w.color+'|'+(w.ref||'')]??=0);groups[w.color+'|'+(w.ref||'')]+=a;painted+=a}
      else if(w.finish==='paper'){const k=w.pattern+w.color;(papers[k]??={w,a:0,len:0}).a+=a;painted+=a}});
    const ceil=r.ceiling.on?m.floor:0,work=painted+ceil;
    if(r.protect!==false&&(work>0||r.skirting||r.doors))add(n,'Protection des sols et installation',m.floor,'m²',s.hProtect,s.pProtect);
    if(r.strip)add(n,'Dépose de l’ancien papier peint',m.net,'m²',s.hStrip||0,0);
    add(n,PREP[r.prep][0]+(r.support?', support : '+SUPPORTS[r.support].toLowerCase():''),work,'m²',s.hPrep*PREP[r.prep][1],s.pPrep*PREP[r.prep][1]);
    if(r.primer){add(n,'Impression, 1 couche',work,'m²',s.hPaint,pm(1,s.pPrimer));if(work)paint('primer','Impression','#ffffff',work,1,s.pPrimer)}
    for(const[k,a]of Object.entries(groups)){const[c,...z]=k.split('|'),ref=z.join('|');add(n,`Peinture murs, ${s.coats} couches, ${colorName(c,s,ref)}`,a,'m²',s.hPaint*s.coats,pm(s.coats,s.pWall));
      paint('w'+k,'Murs : '+colorName(c,s,ref),c,a,s.coats,s.pWall)}
    if(ceil){add(n,`Peinture plafond, ${s.coats} couches, ${colorName(r.ceiling.color,s,r.ceiling.ref)}`,ceil,'m²',s.hCeil*s.coats,pm(s.coats,s.pCeil));
      paint('c'+r.ceiling.color+(r.ceiling.ref||''),'Plafond : '+colorName(r.ceiling.color,s,r.ceiling.ref),r.ceiling.color,ceil,s.coats,s.pCeil)}
    for(const{w,a}of Object.values(papers)){add(n,'Papier peint posé, motif '+w.pattern,a,'m²',s.hPaper,s.pRoll/s.rollM2*1.15*(1+s.margin/100));
      const e=mat['p'+w.pattern+w.color]??={name:'Papier peint : '+w.pattern,color:w.color,rolls:0,m2:0,price:s.pRoll};e.m2+=a;e.rolls+=a*1.15/s.rollM2}
    if(r.skirting)add(n,'Peinture des plinthes',m.skirt,'ml',s.hSkirt,s.pSkirt);
    if(r.doors)add(n,'Peinture de porte, une face',m.doors,'u',s.hDoor,s.pDoor);
    if(r.trash)add(n,'Enlèvement et recyclage des déchets',1,'forfait',0,s.pTrash||0)}
  for(const x of pr.extras){const q=+x.qty||0,pu=+x.pu||0;if(x.label||q*pu)lines.push({room:'Divers',label:x.label||'Prestation',qty:q,unit:x.unit||'u',pu,total:r2(q*pu),hours:0,extra:x.id})}
  const materials=Object.values(mat).map(e=>e.rolls!=null?{...e,rolls:Math.ceil(e.rolls-1e-9)}:{...e,pots:pots(e.litres)});
  const gross=r2(lines.reduce((a,l)=>a+l.total,0)),disc=r2(gross*(+pr.discount||0)/100),ht=r2(gross-disc),vat=r2(ht*pr.vat/100);
  return{lines,materials,hours:lines.reduce((a,l)=>a+l.hours,0),gross,disc,ht,vat,ttc:r2(ht+vat)}}
function pots(l){const o={};let rest=l;for(const v of[10,2.5,1]){let n=Math.floor(rest/v+1e-9);if(n){o[v]=n;rest-=n*v}}
  if(rest>.01)o[1]=(o[1]||0)+1;
  if((o[1]||0)>=2){o[2.5]=(o[2.5]||0)+1;delete o[1]}if((o[2.5]||0)>=4){o[10]=(o[10]||0)+1;o[2.5]-=4;if(!o[2.5])delete o[2.5]}
  return[10,2.5,1].filter(v=>o[v]).map(v=>`${o[v]} × ${String(v).replace('.',',')} L`).join(' + ')}
const COLORS=[['Blanc','#FFFFFF'],['Blanc cassé','#F1EEE6'],['Lin','#E3D9C6'],['Sable','#D4BF9C'],['Argile','#B99B80'],['Terre cuite','#B5674A'],['Brique','#8E4332'],['Prune','#5E3345'],
['Rose poudré','#E2BFB6'],['Pêche','#EDB48E'],['Ocre','#C8933B'],['Jaune paille','#EBD27F'],['Tilleul','#C9CC9A'],['Sauge','#9BAA8E'],['Olive','#6F7347'],['Sapin','#2F4B3E'],
['Eau','#BCD5D1'],['Canard','#1F5C66'],['Ciel','#B5CDE0'],['Bleu gris','#7E95A6'],['Nuit','#22344F'],['Gris perle','#D3D4D2'],['Gris souris','#8D8E8C'],['Anthracite','#3B3E41']];
function colorName(c,s,ref){if(ref)return ref;const f=[...(s?.refs||[]).map(r=>[r.name,r.color]),...COLORS].find(x=>x[1].toLowerCase()===c.toLowerCase());return f?f[0]:c.toUpperCase()}
/* Scan RoomPlan -> pièce. Entrée : {walls,doors,windows,openings,objects}, chaque surface {x,z,dx,dz,w,h,y},
   centre (x,y,z) en mètres, direction (dx,dz) unitaire, repère vu de dessus. */
function fromScan(s,name){
  const W=(s.walls||[]).filter(w=>w.w>.15);if(W.length<3)throw Error('Moins de trois murs détectés. Refais le scan en filmant chaque mur en entier.');
  const big=W.reduce((a,b)=>b.w>a.w?b:a),t=-Math.atan2(big.dz,big.dx),c=Math.cos(t),n=Math.sin(t),rot=(x,z)=>[x*c-z*n,x*n+z*c];
  const seg=W.map(w=>{let m=rot(w.x,w.z),d=rot(w.dx,w.dz);if(Math.abs(d[1])<.06)d=[Math.sign(d[0]),0];else if(Math.abs(d[0])<.06)d=[0,Math.sign(d[1])];
    const h=w.w/2;return{m,d,a:[m[0]-d[0]*h,m[1]-d[1]*h],b:[m[0]+d[0]*h,m[1]+d[1]*h]}});
  // chaînage par extrémité la plus proche, en partant du plus grand mur
  const start=W.indexOf(big),left=seg.filter((_,i)=>i!==start),chain=[seg[start]];let gap=0;
  while(left.length){const e=chain.at(-1).b;let k=0,f=false,best=1e9;left.forEach((q,i)=>{for(const z of[false,true]){const D=dist(e,z?q.b:q.a);if(D<best){best=D;k=i;f=z}}});
    const q=left.splice(k,1)[0];
    if(best>1.5&&dist(e,chain[0].a)<best){gap=Math.max(gap,best);continue} // cloison isolée : ignorée
    gap=Math.max(gap,best);chain.push(f?{...q,a:q.b,b:q.a,d:[-q.d[0],-q.d[1]]}:q)}
  gap=Math.max(gap,dist(chain.at(-1).b,chain[0].a));
  let pts=[];chain.forEach((A,i)=>{const B=nx(chain,i),cr=A.d[0]*B.d[1]-A.d[1]*B.d[0];
    if(Math.abs(cr)>.2){const u=((B.a[0]-A.b[0])*B.d[1]-(B.a[1]-A.b[1])*B.d[0])/cr,q=[A.b[0]+A.d[0]*u,A.b[1]+A.d[1]*u];
      if(dist(q,A.b)<1&&dist(q,B.a)<1){pts.push(q);return}}
    pts.push(A.b);if(dist(A.b,B.a)>.05)pts.push(B.a)});
  pts=pts.filter((p,i)=>dist(p,nx(pts,i))>.03);
  if(pts.length<3)throw Error('Le contour de la pièce est incomplet. Refais le scan.');
  const mx=Math.min(...pts.map(p=>p[0])),my=Math.min(...pts.map(p=>p[1]));pts=pts.map(p=>[r2(p[0]-mx),r2(p[1]-my)]);
  if(signed(pts)<0)pts.reverse();
  const hs=W.map(w=>w.h).sort((a,b)=>a-b),r=room(name,pts,r2(hs[hs.length>>1])),base=Math.min(...W.map(w=>w.y-w.h/2));
  const put=(q,type)=>{const g=rot(q.x,q.z),P=[g[0]-mx,g[1]-my];let b=null;pts.forEach((a,i)=>{const e=nx(pts,i),L=dist(a,e),d=[(e[0]-a[0])/L,(e[1]-a[1])/L],v=[P[0]-a[0],P[1]-a[1]];
      const pos=v[0]*d[0]+v[1]*d[1],off=Math.abs(v[0]*d[1]-v[1]*d[0])+Math.max(0,-pos,pos-L);if(!b||off<b.off)b={i,pos,off}});
    if(b.off<.6)r.openings.push({id:uid(),wall:b.i,type,pos:r2(b.pos),w:r2(q.w),h:r2(q.h),sill:type==='window'?r2(Math.max(0,q.y-q.h/2-base)):0})};
  (s.doors||[]).forEach(q=>put(q,'door'));(s.windows||[]).forEach(q=>put(q,'window'));(s.openings||[]).forEach(q=>put(q,'open'));
  r.objects=(s.objects||[]).map(o=>{const g=rot(o.x,o.z),d=rot(o.dx,o.dz);return{x:g[0]-mx,y:g[1]-my,a:Math.atan2(d[1],d[0]),w:o.w,h:o.h,d:o.d,base:Math.max(0,o.y-o.h/2-base)}});
  clampOpen(r);r.scan={gap:r2(gap)};return r}
// Famille de couleur d'une teinte, pour ranger le nuancier.
const FAMILIES=['Blancs','Beiges','Jaunes','Oranges','Rouges','Roses','Violets','Bleus','Verts','Bruns','Gris','Noirs'];
// Le RAL Classic suit ses séries officielles ; les autres nuanciers sont classés d'après la teinte.
function family(hex,brand='',code='',name=''){if(brand==='RAL Classic'&&/^[1-9]\d{3}$/.test(code)){const n=name.toLowerCase();
    if(/^(beige|ivoire)|^blanc perlé/.test(n))return'Beiges';if(/^blanc/.test(n))return'Blancs';if(/^noir/.test(n))return'Noirs';if(/^(rose|rosé|telemagenta|vieux rose)/.test(n))return'Roses';
    return['Jaunes','Oranges','Rouges','Violets','Bleus','Verts','Gris','Bruns','Gris'][code[0]-1]}
  const[L,a,b]=lab(hex),C=Math.hypot(a,b),h=(Math.atan2(b,a)*180/Math.PI+360)%360;
  if(L<22&&C<14)return'Noirs';if(L>89&&C<13)return'Blancs';if(C<5)return L>89?'Blancs':'Gris';
  if(h>=105&&h<190)return'Verts';if(h>=190&&h<308)return'Bleus';if(h>=308&&h<325)return'Violets';
  if(h>=325||h<18)return L>58||h>=325&&L>45?'Roses':'Rouges';
  if(h<35&&C>=25&&L<=62)return'Rouges';
  if(h>=68&&C>45&&L>=42)return'Jaunes';if(C<32)return L>62?(h<40&&C>12?'Roses':'Beiges'):'Bruns';
  if(h<45)return h>=35&&L<32?'Bruns':L>68?'Roses':h<40||L<48?'Rouges':'Oranges';
  if(h<78)return L<48?'Bruns':'Oranges';return L<42?'Bruns':'Jaunes'}
// Mises en couleur : plusieurs propositions de teintes pour la même pièce.
const snap=r=>structuredClone({walls:r.walls,ceiling:r.ceiling});
function useScheme(r,i){r.schemes??=[{name:'Mise en couleur 1'}];r.si??=0;Object.assign(r.schemes[r.si],snap(r));
  if(i>=r.schemes.length){r.schemes.push({name:'Mise en couleur '+(r.schemes.length+1),...snap(r)});i=r.schemes.length-1}
  r.si=i;const c=structuredClone(r.schemes[i]);r.walls=r.points.map((_,k)=>c.walls[k]||{...c.walls[0]});r.ceiling=c.ceiling}
function dropScheme(r){if(!(r.schemes?.length>1))return;const k=r.si;useScheme(r,k?k-1:1);r.schemes.splice(k,1);r.si=k?k-1:0}
// Nuanciers : recherche et équivalences (écart CIE94, D65)
const lab=h=>{const v=[1,3,5].map(i=>{const c=parseInt(h.substr(i,2),16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}),g=t=>t>.008856?Math.cbrt(t):7.787*t+16/116,
  x=g((.4124*v[0]+.3576*v[1]+.1805*v[2])/.95047),y=g(.2126*v[0]+.7152*v[1]+.0722*v[2]),z=g((.0193*v[0]+.1192*v[1]+.9505*v[2])/1.08883);return[116*y-16,500*(x-y),200*(y-z)]};
function delta(p,q){const c1=Math.hypot(p[1],p[2]),c2=Math.hypot(q[1],q[2]),dc=c1-c2,h2=Math.max(0,(p[1]-q[1])**2+(p[2]-q[2])**2-dc*dc),c=Math.sqrt(c1*c2);return Math.sqrt((p[0]-q[0])**2+(dc/(1+.045*c))**2+h2/(1+.015*c)**2)}
const plain=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
function search(list,q){const w=plain(q).split(/\s+/).filter(Boolean);if(!w.length)return list;const hit=list.filter(x=>{const t=x.k??=plain(x.brand+' '+x.code+' '+x.name+' '+x.code.replace(/[\s-]/g,''));return w.every(z=>t.includes(z))});
  const e=w.at(-1);return hit.sort((a,b)=>(plain(b.code)===e)-(plain(a.code)===e))}
function nearest(list,hex,n=12){const L=lab(hex);return list.map(x=>({...x,de:delta(L,x.lab??=lab(x.hex))})).sort((a,b)=>a.de-b.de).slice(0,n)}
// Import CSV : référence ; nom ; couleur, soit #RRGGBB, soit trois colonnes R ; V ; B
function parseChart(txt,brand){const out=[];for(const l of txt.replace(/^\ufeff/,'').split(/\r?\n/)){const sep=l.includes(';')?';':l.includes('\t')?'\t':',',c=l.split(sep).map(v=>v.trim().replace(/^"|"$/g,''));
  const i=c.findIndex((v,j)=>/^#[0-9a-f]{6}$/i.test(v)||j>=1&&/^[0-9a-f]{6}$/i.test(v));let hex,rest;
  if(i>=0){hex='#'+c[i].replace('#','');rest=c.filter((_,j)=>j!==i)}else{const t=c.slice(-3).map(Number);if(c.length<4||c.slice(-3).some(v=>v==='')||t.some(v=>!(v>=0&&v<=255)))continue;hex='#'+t.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');rest=c.slice(0,-3)}
  if(rest[0])out.push({brand,code:rest[0],name:rest[1]||'',hex:hex.toUpperCase()})}return out}
return{FAMILIES,SUPPORTS,family,useScheme,dropScheme,moveWall,angle,inside,lab,delta,search,nearest,parseChart,r2,uid,nx,dist,signed,room,wall,setLen,moveCorner,clampOpen,split,dropCorner,measure,takeoff,pots,COLORS,colorName,fromScan,PREP}})();
if(typeof module!=='undefined')module.exports=Core;
