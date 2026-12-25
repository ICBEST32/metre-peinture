// Vue 3D : murs visibles seulement de l'intérieur, donc la pièce s'ouvre toute seule côté caméra.
const View=(()=>{let R,scene,cam,ctl,box,key='',mode='dehors',dirty=false,onPick=()=>{},THREE;
const tex={};
function canvas(n,f){const c=document.createElement('canvas');c.width=c.height=n;f(c.getContext('2d'),n);return c}
function texture(k,size,n,f){if(!tex[k]){const t=new THREE.CanvasTexture(canvas(n,f));t.wrapS=t.wrapT=THREE.RepeatWrapping;t.colorSpace=THREE.SRGBColorSpace;t.repeat.set(1/size,1/size);t.anisotropy=8;tex[k]=t}return tex[k]}
const rnd=s=>()=>(s=(s*16807)%2147483647)/2147483647;
function shade(c,a){const n=parseInt(c.slice(1),16),f=v=>Math.max(0,Math.min(255,Math.round(a<0?v*(1+a):v+(255-v)*a)));return`rgb(${f(n>>16)},${f(n>>8&255)},${f(n&255)})`}
const FLOORS={chene:['Chêne clair',2,(g,n)=>planks(g,n,['#C9A578','#C09A6C','#D2AF84','#BD9566'])],noyer:['Noyer',2,(g,n)=>planks(g,n,['#6E4C35','#64432E','#7A563D','#5B3D2A'])],
 carrelage:['Carrelage clair',1.2,(g,n)=>tiles(g,n,'#DAD7CF','#B7B3AA')],ardoise:['Carrelage ardoise',1.2,(g,n)=>tiles(g,n,'#5A5D60','#3F4143')],
 beton:['Béton',3,(g,n)=>{g.fillStyle='#A9A8A4';g.fillRect(0,0,n,n);const r=rnd(5);for(let i=0;i<5000;i++){g.fillStyle=`rgba(${r()<.5?'255,255,255':'60,60,60'},.05)`;g.beginPath();g.arc(r()*n,r()*n,r()*9,0,7);g.fill()}}],
 moquette:['Moquette',.6,(g,n)=>{g.fillStyle='#A39A8C';g.fillRect(0,0,n,n);const r=rnd(9);for(let i=0;i<30000;i++){g.fillStyle=r()<.5?'rgba(255,255,255,.09)':'rgba(0,0,0,.09)';g.fillRect(r()*n,r()*n,2,2)}}]};
function planks(g,n,cs){const r=rnd(7),h=n/14;for(let y=0;y<14;y++){let x=-r()*n*.5;while(x<n){const w=n*(.35+r()*.3);g.fillStyle=cs[r()*cs.length|0];g.fillRect(x,y*h,w,h);
  g.strokeStyle='rgba(60,35,15,.10)';for(let k=0;k<5;k++){const yy=y*h+r()*h;g.beginPath();g.moveTo(x,yy);g.bezierCurveTo(x+w/3,yy+r()*5,x+w/1.5,yy-r()*5,x+w,yy);g.stroke()}
  g.strokeStyle='rgba(40,22,10,.45)';g.strokeRect(x,y*h,w,h);x+=w}}}
function tiles(g,n,a,b){const r=rnd(3),h=n/2;g.fillStyle=b;g.fillRect(0,0,n,n);for(let i=0;i<4;i++){g.fillStyle=shade(a,(r()-.5)*.08);g.fillRect((i%2)*h+3,(i>>1)*h+3,h-6,h-6)}}
const PAPERS={rayures:[.5,(g,n,c)=>{for(let i=0;i<4;i++){g.fillStyle=shade(c,-.12);g.fillRect(i*n/4,0,n/8,n)}}],
 chevrons:[.5,(g,n,c)=>{g.strokeStyle=shade(c,-.22);g.lineWidth=n/28;for(let y=-1;y<5;y++){g.beginPath();for(let x=-1;x<5;x++)g.lineTo(x*n/4,y*n/4+((x+8)%2)*n/8);g.stroke()}}],
 feuillage:[.7,(g,n,c)=>{const r=rnd(21);for(let i=0;i<34;i++){const x=r()*n,y=r()*n,a=r()*6.3,s=n*(.09+r()*.07);for(const ox of[-n,0,n])for(const oy of[-n,0,n]){g.save();g.translate(x+ox,y+oy);g.rotate(a);g.fillStyle=shade(c,i%3?-.2:-.36);g.beginPath();g.moveTo(0,-s);g.quadraticCurveTo(s*.55,0,0,s);g.quadraticCurveTo(-s*.55,0,0,-s);g.fill();g.strokeStyle=shade(c,-.05);g.lineWidth=2;g.beginPath();g.moveTo(0,-s);g.lineTo(0,s);g.stroke();g.restore()}}}],
 lin:[.3,(g,n,c)=>{const r=rnd(11);for(let i=0;i<n;i+=3){g.fillStyle=`rgba(0,0,0,${r()*.10})`;g.fillRect(i,0,2,n);g.fillStyle=`rgba(255,255,255,${r()*.13})`;g.fillRect(0,i,n,2)}}],
 terrazzo:[.8,(g,n,c)=>{const r=rnd(31);for(let i=0;i<150;i++){g.fillStyle=shade(c,[-.3,-.16,.4][i%3]);g.beginPath();const x=20+r()*(n-40),y=20+r()*(n-40);for(let k=0;k<5;k++){const a=k*1.26+r()*.6,d=5+r()*13;g.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d)}g.fill()}}]};
function paper(p,c){return texture('p'+p+c,PAPERS[p][0],512,(g,n)=>{g.fillStyle=c;g.fillRect(0,0,n,n);PAPERS[p][1](g,n,c)})}
// Fondu d'une teinte à l'autre
const seen={};let fades=[],fr=0;function fade(m,k,c){const old=seen[k];seen[k]=c;if(!old||old===c||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const b=m.color.clone();m.color.set(old);fades.push({m,a:m.color.clone(),b,t:performance.now()});if(!fr)fr=requestAnimationFrame(tick)}
function tick(now){fr=0;fades=fades.filter(f=>{const t=Math.max(0,Math.min(1,(now-f.t)/420)),e=1-(1-t)**3;f.m.color.lerpColors(f.a,f.b,e);return t<1});R.render(scene,cam);if(fades.length)fr=requestAnimationFrame(tick)}
let ao;const aoTex=()=>ao??=new THREE.CanvasTexture(canvas(256,(g,n)=>{g.fillStyle='#fff';g.fillRect(0,0,n,n);for(let i=0;i<30;i++){g.strokeStyle=`rgba(0,0,0,${.03*(1-i/30)**2*2})`;g.lineWidth=2*(i+1);g.strokeRect(0,0,n,n)}}));
function init(el,pick){THREE=LIB.THREE;box=el;onPick=pick;
  if(!R){R=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;
    scene=new THREE.Scene();cam=new THREE.PerspectiveCamera(50,1,.05,100);ctl=new LIB.OrbitControls(cam,R.domElement);ctl.enableDamping=false;ctl.addEventListener('change',draw);
    let d=null;const c=R.domElement;c.addEventListener('pointerdown',e=>d=[e.clientX,e.clientY]);
    c.addEventListener('pointerup',e=>{if(!d||Math.hypot(e.clientX-d[0],e.clientY-d[1])>7)return;const b=c.getBoundingClientRect(),q=new THREE.Raycaster();
      q.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),cam);const h=q.intersectObjects(scene.children,true).find(x=>x.object.userData.sel!=null&&x.object.parent.visible);if(h)onPick(h.object.userData.sel)});
    const ro=new ResizeObserver(size);ro.observe(el);init.ro=ro}
  if(R.domElement.parentNode!==el){el.append(R.domElement);init.ro.disconnect();init.ro.observe(el)}size()}
function size(){const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;R.setSize(w,h);cam.aspect=w/h;cam.fov=mode==='dedans'?(w<h?78:62):(w<h?58:42);cam.updateProjectionMatrix();R.render(scene,cam)}
function draw(){if(dirty||!R)return;dirty=true;requestAnimationFrame(()=>{dirty=false;R.render(scene,cam)})}
function flat(shape,mat,sel){const g=new THREE.ShapeGeometry(shape);g.computeBoundingBox();const b=g.boundingBox,p=g.attributes.position,u=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){u[2*i]=(p.getX(i)-b.min.x)/(b.max.x-b.min.x);u[2*i+1]=(p.getY(i)-b.min.y)/(b.max.y-b.min.y)}g.setAttribute('uv1',new THREE.BufferAttribute(u,2));
  const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.userData.sel=sel;return m}
function mat(o){const m=new THREE.MeshStandardMaterial({roughness:.92,metalness:0,...o});m.aoMap=aoTex();m.aoMapIntensity=1;return m}
function build(r,opt){if(!R)return;
  fades=[];scene.traverse(o=>{if(o.isMesh||o.isLine){o.geometry.dispose();o.material.dispose()}});scene.clear();
  scene.background=new THREE.Color(opt.bg);
  scene.add(new THREE.HemisphereLight('#ffffff','#e9e4dc',2.75));
  const P=r.points,H=r.height,xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2,span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys),H);
  const sun=new THREE.DirectionalLight('#fff4e2',.75);sun.position.set(cx+span*.5,H*3+2,cy+span*.35);sun.target.position.set(cx,0,cy);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.radius=6;
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,far:H*4+span*2+5});scene.add(sun,sun.target);
  const poly=k=>new THREE.Shape(P.map(p=>new THREE.Vector2(p[0],k*p[1]))),F=FLOORS[r.floor]||FLOORS.chene;
  const fl=flat(poly(-1),mat({map:texture('f'+r.floor,F[1],1024,F[2]),roughness:.7}),'floor');fl.rotation.x=-Math.PI/2;scene.add(fl);
  const white='#ECEAE5',ce=flat(poly(1),mat({color:opt.before||!r.ceiling.on?white:r.ceiling.color}),'ceiling');ce.rotation.x=Math.PI/2;ce.position.y=H;scene.add(ce);
  P.forEach((a,i)=>{const b=Core.nx(P,i),L=Core.dist(a,b);if(L<.01)return;const w=r.walls[i],G=new THREE.Group(),ops=r.openings.filter(o=>o.wall===i),dx=(b[0]-a[0])/L,dy=(b[1]-a[1])/L;
    G.matrixAutoUpdate=false;G.matrix.makeBasis(new THREE.Vector3(dx,0,dy),new THREE.Vector3(0,1,0),new THREE.Vector3(-dy,0,dx)).setPosition(a[0],0,a[1]);
    const S=new THREE.Shape([[0,0],[L,0],[L,H],[0,H]].map(q=>new THREE.Vector2(...q)));
    ops.forEach(o=>{const l=Math.max(.002,o.pos-o.w/2),q=Math.min(L-.002,o.pos+o.w/2),y=Math.max(.002,o.sill),t=Math.min(H-.002,o.sill+o.h);if(q>l&&t>y)S.holes.push(new THREE.Path([[l,y],[l,t],[q,t],[q,y]].map(z=>new THREE.Vector2(...z))))});
    const m=opt.before||w.finish==='none'?mat({color:white}):w.finish==='paper'?mat({map:paper(w.pattern,w.color)}):mat({color:w.color});if(!opt.still&&!m.map)fade(m,r.id+i,opt.before||w.finish==='none'?white:w.color);
    if(opt.sel===i){m.emissive=new THREE.Color('#1D6FD8');m.emissiveIntensity=.13}G.add(flat(S,m,i));
    const slab=(x,y,W,h,z,c,d=.03)=>{const q=new THREE.Mesh(new THREE.BoxGeometry(W,h,d),new THREE.MeshStandardMaterial({color:c,roughness:.6}));q.position.set(x,y,z);q.userData.sel=i;G.add(q)};
    let cut=[[0,L]];ops.filter(o=>o.type!=='window').forEach(o=>{cut=cut.flatMap(([s,e])=>[[s,Math.min(e,o.pos-o.w/2)],[Math.max(s,o.pos+o.w/2),e]].filter(z=>z[1]-z[0]>.02))});
    if(r.skirting)cut.forEach(([s,e])=>slab((s+e)/2,.05,e-s,.1,.007,'#F7F5F0',.014));
    ops.forEach(o=>{const t=.06,y=o.sill+o.h/2,c='#F7F5F0';if(o.type!=='open'){slab(o.pos-o.w/2,y,t,o.h+t,.005,c);slab(o.pos+o.w/2,y,t,o.h+t,.005,c);slab(o.pos,o.sill+o.h,o.w+t,t,.005,c)}
      if(o.type==='door'){slab(o.pos,y,o.w-t,o.h-t/2,-.03,'#EFEBE2');slab(o.pos+o.w*.38,1.02,.11,.025,.02,'#55585B')}
      if(o.type==='window'){slab(o.pos,o.sill,o.w+.12,.05,.02,c,.09);const g=new THREE.Mesh(new THREE.PlaneGeometry(o.w,o.h),new THREE.MeshBasicMaterial({color:'#DCEBF5'}));g.position.set(o.pos,y,-.05);G.add(g);slab(o.pos,y,.05,o.h,-.02,c)}});
    G.userData.n=[-dy,dx,a[0],a[1]];scene.add(G)});
  if(opt.furniture)(r.objects||[]).forEach(o=>{const m=new THREE.Mesh(new THREE.BoxGeometry(o.w,o.h,o.d),new THREE.MeshStandardMaterial({color:'#B9B7B2',roughness:.9}));m.position.set(o.x,o.base+o.h/2,o.y);m.rotation.y=-o.a;m.castShadow=m.receiveShadow=true;scene.add(m)});
  const k=r.id+P.length+Math.round(span*2)+opt.mode;if(k!==key){key=k;mode=opt.mode;frame(r,cx,cy,span)}hide();draw()}
// Masque les menuiseries des murs vus de dos
function hide(){scene.children.forEach(g=>{const n=g.userData.n;if(n){const f=(cam.position.x-n[2])*n[0]+(cam.position.z-n[3])*n[1]>0;g.visible=f}})}
function centre(P){let best=null;const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
  for(let i=1;i<20;i++)for(let j=1;j<20;j++){const x=a+(b-a)*i/20,y=c+(d-c)*j/20;let ins=false,m=1e9;P.forEach((p,k)=>{const q=Core.nx(P,k);if((p[1]>y)!==(q[1]>y)&&x<(q[0]-p[0])*(y-p[1])/(q[1]-p[1])+p[0])ins=!ins;
    const L=Core.dist(p,q)||1,t=Math.max(0,Math.min(1,((x-p[0])*(q[0]-p[0])+(y-p[1])*(q[1]-p[1]))/L/L));m=Math.min(m,Math.hypot(x-p[0]-t*(q[0]-p[0]),y-p[1]-t*(q[1]-p[1])))});if(ins&&(!best||m>best[2]))best=[x,y,m]}
  return best||[(a+b)/2,(c+d)/2]}
function frame(r,cx,cy,span){const inn=mode==='dedans';size();ctl.enableZoom=!inn;ctl.enablePan=false;ctl.rotateSpeed=inn?-.35:.7;
  ctl.minPolarAngle=inn?.7:.15;ctl.maxPolarAngle=inn?2.5:1.5;ctl.minDistance=0;ctl.maxDistance=60;
  if(inn){const c=centre(r.points);cam.position.set(c[0],1.55,c[1]);ctl.target.set(c[0]-.007,1.549,c[1]-.007)}
  else{const d=(span+1.6)*(cam.aspect<1?1.1/Math.max(.62,cam.aspect):1.2)+.8;ctl.target.set(cx,r.height*.22,cy);cam.position.set(cx+d*.52,r.height*.4+d*.68,cy+d*.62)}ctl.update()}
function shot(r,opt){ // image pour le devis
  const host=document.createElement('div'),old=box;host.style.cssText='position:fixed;left:-2000px;top:0;width:900px;height:560px';document.body.append(host);init(host,onPick);key='';build(r,{...opt,mode:'dehors',still:1,sel:null,bg:'#ffffff'});hide();R.render(scene,cam);
  const u=R.domElement.toDataURL('image/jpeg',.88);key='';if(old&&old!==host&&old.isConnected)init(old,onPick);host.remove();return u}
const wrap=(r,o)=>{build(r,o);if(!wrap.on){wrap.on=1;ctl.addEventListener('change',hide)}};
return{init,build:wrap,shot,FLOORS,PAPERS,reset(){key=''},supported(){try{return!!document.createElement('canvas').getContext('webgl2')}catch{return false}}}})();
