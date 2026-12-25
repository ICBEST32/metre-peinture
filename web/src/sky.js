// Rubans animés : chaque couche recouvre tout ce qui est sous sa courbe, d'une forme à l'autre par interpolation.
const Sky=(()=>{const N=[24,20,92],IND=[74,60,240];
const C=[[N,[17,14,70]],[[38,32,150],[44,36,170]],[[66,54,236],[84,86,255]],[[84,140,250],[112,244,252]],[[128,112,246],[190,164,252]],[[214,104,248],[255,140,246]],[N,[34,27,120]],[[92,112,250],[116,240,252]],[[246,150,246],[206,176,252]]];
const S={// hauteurs relatives à l'en-tête, en 4 points de contrôle
 accueil:{y:[[-.4,-.4,-.4,-.4],[.16,.36,-.14,.08],[.21,.46,-.03,.17],[.26,.56,.06,.19],[.30,.66,.20,.32],[.34,.76,.34,.45],[.38,.86,.42,.56],[.96,1.0,.78,.86],[.975,1.02,.81,.885],[1,1.04,.84,.91]],six:N},
 projet:{y:[[-.4,-.4,-.4,-.4],[-.6,-.6,-.5,-.4],[-.7,-.7,-.5,-.2],[-1.5,-1.1,-.4,.5],[-1.4,-1,-.05,.9],[-1.3,-.8,.3,1.3],[-1.2,-.6,.62,1.7],[1.0,.93,1.02,.93],[1.01,.95,1.03,.95],[1.0,.93,1.02,.93]],six:IND},
 reglages:{y:[[-.4,-.4,-.4,-.4],[-.5,-.4,-.3,-.4],[.1,-.3,-.5,-.6],[.5,.0,-.5,-.9],[.75,.3,-.3,-.9],[1.0,.55,-.1,-.8],[1.25,.8,.05,-.7],[.95,1.0,.9,.99],[.965,1.015,.92,1.0],[.98,1.03,.94,1.02]],six:IND}};
let c,g,W,H,cur=null,raf=0,base=IND,hh=0;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),rgb=a=>`rgb(${a.map(Math.round)})`,ease=t=>t<.5?4*t*t*t:1-(-2*t+2)**3/2;
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const goal=(n,h)=>({y:S[n].y.map(r=>r.map(v=>v*h)),six:S[n].six});
function draw(o){g.setTransform(c.width/W,0,0,c.height/H,0,0);g.fillStyle=rgb(base);g.fillRect(0,0,W,H);const sheet=getComputedStyle(document.body).getPropertyValue('--probe')&&getComputedStyle(document.querySelector('#probe')).backgroundColor;
 o.y.forEach((r,i)=>{if(Math.min(...r)>H)return;let f=sheet;if(i<9){f=g.createLinearGradient(0,0,W,0);const p=i===6?[o.six,mix(o.six,[96,80,255],o.six===N?0:.35)]:C[i];f.addColorStop(0,rgb(p[0]));f.addColorStop(1,rgb(p[1]))}
  g.fillStyle=f;g.beginPath();g.moveTo(-2,r[0]);g.bezierCurveTo(W*.34,r[1],W*.66,r[2],W+2,r[3]);g.lineTo(W+2,H+2);g.lineTo(-2,H+2);g.fill()})}
function fit(){W=innerWidth;H=innerHeight;const d=Math.min(devicePixelRatio||1,2);c.width=W*d;c.height=H*d}
let name='accueil';
function to(n,h,ms=720,from){cancelAnimationFrame(raf);const a=from||cur||goal(n,h),b=goal(n,h);name=n;hh=h;if(calm()||!ms){cur=b;draw(b);return}
 const t0=performance.now(),k=a.y.length,st=.045;
 const step=now=>{const t=Math.min(1,(now-t0)/ms);cur={y:b.y.map((r,i)=>{const u=Math.max(0,Math.min(1,(t*(1+st*(k-1))-i*st))),e=ease(u),w=Math.sin(Math.PI*u)*h*.16;return r.map((v,j)=>a.y[i][j]+(v-a.y[i][j])*e+(j===1?w:j===2?-w:0))}),six:mix(a.six,b.six,ease(t))};
  draw(cur);if(t<1)raf=requestAnimationFrame(step);else{cur=b;draw(b)}};raf=requestAnimationFrame(step)}
return{init(el){c=el;g=c.getContext('2d');fit()},flat(){cur={y:S.accueil.y.map(()=>[1.03,1.5,2.1,2.8].map(v=>v*H)),six:N};draw(cur)},to,
 resize(h){fit();cancelAnimationFrame(raf);cur=goal(name,h);draw(cur)},redraw(){cur&&draw(cur)}}})();
