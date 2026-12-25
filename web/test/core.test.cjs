const C=require('./core.cjs'),A=require('assert');
for(const[h,c,n,f]of[['#F9A800','1003','Jaune de sécurité','Jaunes'],['#5E2028','3005','Rouge vin','Rouges'],['#00387B','5002','Bleu outremer','Bleus'],['#26392F','6012','Vert noir','Verts'],['#D0B084','1001','Beige','Beiges']]){A.equal(C.family(h,'RAL Classic',c,n),f)}
for(const[h,f]of[['#F9A800','Jaunes'],['#5E2028','Rouges'],['#20214F','Bleus'],['#FFFFFF','Blancs'],['#0A0A0A','Noirs'],['#808080','Gris'],['#6B4A2F','Bruns'],['#2E7D32','Verts']])A.equal(C.family(h),f,h);
const near=(a,b,t=.02)=>A(Math.abs(a-b)<=t,a+' ≠ '+b);
let r=C.room('A',[[0,0],[4,0],[4,3],[0,3]]);A(C.signed(r.points)>0);
r.openings.push({id:'d',wall:0,type:'door',pos:1,w:.8,h:2,sill:0},{id:'f',wall:1,type:'window',pos:1.5,w:1.2,h:1.2,sill:.9});
let m=C.measure(r);near(m.net,14*2.5-1.6-1.44);near(m.floor,12);near(m.skirt,13.2);
C.setLen(r,0,5);near(C.measure(r).floor,15);C.setLen(r,3,2);near(C.measure(r).floor,10);A(r.openings[1].pos<=1.4);
const S={rate:40,yield:10,waste:0,margin:0,coats:2,hProtect:.05,pProtect:.5,hPrep:.1,pPrep:.5,hPaint:.07,pWall:10,hCeil:.09,pCeil:8,pPrimer:6,hPaper:.35,pRoll:30,rollM2:5,hSkirt:.08,pSkirt:.4,hDoor:1,pDoor:6,refs:[]};
r=C.room('A',[[0,0],[4,0],[4,3],[0,3]]);
let t=C.takeoff({rooms:[r],extras:[{id:1,label:'x',qty:2,unit:'u',pu:10}],discount:10,vat:10},S);
// 12*2.5 + 47*4.5 + 35*7.6 + 12*8.8 + 14*3.6 + 20
near(t.gross,30+211.5+266+105.6+50.4+20);near(t.ttc,C.r2(C.r2(t.gross*.9)*1.1));near(t.materials[0].litres,7);
A.equal(C.pots(7),'3 × 2,5 L');A.equal(C.pots(13.2),'1 × 10 L + 1 × 2,5 L + 1 × 1 L');A.equal(C.pots(9.9),'1 × 10 L');
for(let l=.1;l<60;l+=.13){const tot=C.pots(l).split(' + ').reduce((s,x)=>{const[a,b]=x.replace(',','.').split(' × ');return s+a*parseFloat(b)},0);A(tot>=l-.011,l+' '+C.pots(l))}
// scan simulé d'une pièce en L, tournée, bruitée, murs dans le désordre et inversés
const P=[[0,0],[5,0],[5,2],[3,2],[3,4],[0,4]];
for(let k=0;k<200;k++){const th=Math.random()*6.28,c=Math.cos(th),s=Math.sin(th),R=(x,y)=>[x*c-y*s+3,x*s+y*c-7],e=()=>(Math.random()-.5)*.03;
 const surf=(i,pos,w,h,y)=>{const a=P[i],b=C.nx(P,i),L=C.dist(a,b),d=[(b[0]-a[0])/L,(b[1]-a[1])/L],q=R(a[0]+d[0]*pos,a[1]+d[1]*pos),f=Math.random()<.5?-1:1;
  return{x:q[0]+e(),z:q[1]+e(),dx:f*(d[0]*c-d[1]*s),dz:f*(d[0]*s+d[1]*c),w,h,y}};
 const walls=P.map((a,i)=>{const L=C.dist(a,C.nx(P,i));return surf(i,L/2,L+e(),2.6,1.3-1.4)}).sort(()=>Math.random()-.5);
 const g=C.fromScan({walls,doors:[surf(5,1,.8,2.04,1.02-1.4)],windows:[surf(0,3.5,1.2,1.2,1.6-1.4)]},'S'),q=C.measure(g);
 A.equal(g.points.length,6);near(q.floor,16,.35);near(q.per,18,.25);A.equal(g.openings.length,2);A(C.signed(g.points)>0);
 near(q.walls[g.openings[0].wall].len,4,.08);near(q.walls[g.openings[1].wall].len,5,.08);near(g.openings[1].sill,1,.01);near(g.height,2.6)}
A.throws(()=>C.fromScan({walls:[]},'x'));
r=C.room('A',[[0,0],[4,0],[4,3],[0,3]]);r.openings.push({id:'d',wall:0,type:'door',pos:3,w:.8,h:2,sill:0});C.split(r,0);A.equal(r.openings[0].wall,1);near(r.openings[0].pos,1);C.dropCorner(r,1);A.equal(r.openings[0].wall,0);near(r.openings[0].pos,3);
const F=require('fs').readFileSync(__dirname+'/../src/charts.js','utf8'),w={};new Function('window',F)(w);const L=Object.entries(w.CHARTS).flatMap(([brand,t])=>t.split('\n').map(l=>{const[code,name,h]=l.split('|');return{brand,code,name,hex:'#'+h}}));
A(L.length>10000);A(L.every(x=>x.code&&/^#[0-9A-F]{6}$/.test(x.hex)));A.equal(C.search(L,'ral 7016')[0].code,'7016');A.equal(C.search(L.filter(x=>x.brand==='RAL Classic'),'7016').length,1);
const k=L.find(x=>x.code==='7016');near(C.nearest(L,k.hex,1)[0].de,0,1e-6);let T=Date.now();C.nearest(L,'#336699');A(Date.now()-T<1500);
near(C.lab('#FFFFFF')[0],100,.1);A(C.delta(C.lab('#336699'),C.lab('#336799'))<1);
const cs=C.parseChart('ref;nom;hex\nT12;Bleu;#aabbcc\n"X 1";Gris;10;20;30\n;;\n','M');A.deepEqual(cs.map(x=>x.code+x.name+x.hex),['T12Bleu#AABBCC','X 1Gris#0A141E']);
{const r=C.room('A',[[0,0],[4,0],[4,3],[0,3]]);r.walls[0].ref='RAL 7016';r.walls[0].color=k.hex;const t=C.takeoff({rooms:[r],extras:[],discount:0,vat:10},S);A(t.lines.some(l=>l.label.endsWith('RAL 7016')));A.equal(t.materials.length,3)}
console.log('core : OK,',L.length,'teintes');
