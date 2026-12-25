// Vue 3D : murs visibles seulement de l'intérieur, donc la pièce s'ouvre toute seule côté caméra.
const View=(()=>{let R,scene,cam,ctl,box,key='',mode='dehors',dirty=false,onPick=()=>{},onMove=()=>{},THREE,last=null;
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
// Meubles : volumes simples construits à la bonne taille. [nom, famille, largeur, hauteur, profondeur, couleur]
const FURN={canape:['Canapé','Assises',2.1,.82,.92,'#5F7F70'],angle:['Canapé d’angle','Assises',2.6,.82,1.7,'#C9C3B6'],fauteuil:['Fauteuil','Assises',.85,.85,.82,'#C4622D'],chaise:['Chaise','Assises',.46,.86,.5,'#2F4B3E'],pouf:['Pouf','Assises',.5,.42,.5,'#D8C3A5'],
 table:['Table à manger','Tables',1.8,.75,.9,'#B98B5E'],ronde:['Table ronde','Tables',1.1,.75,1.1,'#B98B5E'],basse:['Table basse','Tables',1.1,.38,.6,'#8A6242'],bureau:['Bureau','Tables',1.3,.75,.65,'#D3B48C'],
 tv:['Meuble TV','Rangements',1.7,1.25,.42,'#6E4C35'],commode:['Commode','Rangements',1.1,.85,.46,'#E9E4DA'],armoire:['Armoire','Rangements',1.5,2.1,.6,'#EDEAE3'],biblio:['Bibliothèque','Rangements',1,2,.32,'#B98B5E'],
 cuisine:['Plan de cuisine','Cuisine',2.4,.92,.62,'#33463D'],ilot:['Îlot central','Cuisine',1.8,.92,.9,'#EDEAE3'],frigo:['Réfrigérateur','Cuisine',.7,1.85,.68,'#B9BDBF'],
 lit:['Lit double','Chambre',1.65,1,2.1,'#7E95A6'],simple:['Lit simple','Chambre',.95,.9,2.05,'#C9A578'],chevet:['Chevet','Chambre',.45,.5,.4,'#B98B5E'],
 tapis:['Tapis','Décoration',2.2,.02,1.5,'#D9CDB8'],plante:['Plante','Décoration',.6,1.4,.6,'#4E7F46'],lampe:['Lampadaire','Décoration',.42,1.6,.42,'#E8D9B5']};
function model(o){const G=new THREE.Group(),c=o.color||'#B9B7B2',w=o.w,h=o.h,d=o.d,W='#8A6242';
  const put=(geo,col,x,y,z,r=.85)=>{const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:col,roughness:r}));m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;m.userData.obj=o.id;G.add(m);return m};
  const b=(x,y,z,a,e,f,col=c,r)=>put(new THREE.BoxGeometry(a,e,f),col,x,y+e/2,z,r),cy=(x,y,z,r1,r2,e,col=c,n=24)=>put(new THREE.CylinderGeometry(r1,r2,e,n),col,x,y+e/2,z);
  const legs=(H,t,col=W,ix=.06,iz=.06)=>{for(const i of[-1,1])for(const j of[-1,1])b(i*(w/2-ix),0,j*(d/2-iz),t,H,t,col)};
  const sofa=(x,z,a,f)=>{b(x,.1,z,a,.22,f,shade2(c,-.12));const n=Math.max(1,Math.round(a/.75)),k=(a-.36)/n;for(let i=0;i<n;i++){b(x-a/2+.18+k*(i+.5),.32,z+.1,k-.02,.14,f-.26);b(x-a/2+.18+k*(i+.5),.44,z-f/2+.24,k-.03,.34,.14,shade2(c,.08))}b(x,.1,z-f/2+.09,a,h-.12,.18);for(const i of[-1,1])b(x+i*(a/2-.09),.1,z,.18,.5,f)};
  switch(o.kind){
  case'canape':case'fauteuil':sofa(0,0,w,d);break;
  case'angle':sofa(0,-d/2+.46,w,.92);b(w/2-.46,.1,.4,.92,.22,d-.8,shade2(c,-.12));b(w/2-.46,.32,.4,.88,.14,d-.82);break;
  case'chaise':legs(.44,.035);b(0,.44,0,w,.05,d);b(0,.5,-d/2+.03,w,h-.5,.04);break;
  case'pouf':cy(0,0,0,w/2,w/2,h);break;
  case'table':case'bureau':legs(h-.05,.06,shade2(c,-.35));b(0,h-.05,0,w,.05,d,c,.5);break;
  case'ronde':cy(0,h-.05,0,w/2,w/2,.05,c,40);cy(0,.03,0,.05,.05,h-.08,'#2B2F2D');cy(0,0,0,.28,.28,.03,'#2B2F2D',32);break;
  case'basse':legs(h-.05,.04,'#2B2F2D');b(0,h-.05,0,w,.05,d,c,.5);break;
  case'tv':b(0,.08,0,w,.4,d);b(0,0,0,w-.2,.08,d-.1,'#2B2F2D');b(0,.56,-.05,Math.min(1.35,w-.2),h-.56,.05,'#15191A',.3);b(0,.48,-.05,.4,.1,.16,'#15191A');break;
  case'commode':case'chevet':{b(0,0,0,w,h,d);const n=o.kind==='commode'?3:2;for(let i=0;i<n;i++){b(0,.05+i*(h-.08)/n,d/2,w-.06,(h-.08)/n-.03,.015,shade2(c,.12));b(0,.05+(i+.5)*(h-.08)/n-.02,d/2+.015,.14,.018,.015,'#55585B')}break}
  case'armoire':b(0,0,0,w,h,d);for(const i of[-1,1]){b(i*w/4,.06,d/2,w/2-.03,h-.1,.015,shade2(c,.15));b(i*.05,h*.45,d/2+.015,.018,.22,.015,'#55585B')}break;
  case'biblio':{for(const i of[-1,1])b(i*(w/2-.015),0,0,.03,h,d);b(0,0,-d/2+.01,w,h,.02,shade2(c,-.15));const cs=['#C4622D','#2F4B3E','#D8C3A5','#7E95A6','#EDEAE3'];for(let k=0;k<6;k++){const y=k*(h-.03)/5;b(0,y,0,w,.03,d);if(k<5)for(let i=0;i<9;i++)b(-w/2+.09+i*.085,y+.03,0,.05,.2+((i*7+k*3)%5)*.018,d*.6,cs[(i+k)%5])}break}
  case'cuisine':case'ilot':b(0,.08,0,w,h-.12,d-.04);b(0,0,0,w,.08,d-.12,'#2B2F2D');b(0,h-.04,0,w+.02,.04,d+.02,'#D9D3C7',.4);{const n=Math.round(w/.6);for(let i=1;i<n;i++)b(-w/2+i*w/n,.1,d/2-.02,.008,h-.18,.008,'#1b1e21')}if(o.kind==='cuisine')b(-w/4,h,0,.58,.008,.5,'#15191A',.2);break;
  case'frigo':b(0,0,0,w,h,d,c,.35);b(0,h*.62,d/2,w,.012,.012,'#55585B');b(-w/2+.06,h*.68,d/2+.02,.02,.4,.02,'#55585B');b(-w/2+.06,h*.3,d/2+.02,.02,.5,.02,'#55585B');break;
  case'lit':case'simple':b(0,.05,0,w,.25,d,W);b(0,.3,.02,w-.06,.2,d-.08,'#F4F1EA');b(0,.42,d*.14,w-.02,.1,d*.68,c);b(0,0,-d/2+.03,w+.04,h,.06,W);{const n=o.kind==='lit'?2:1;for(let i=0;i<n;i++)b(n>1?(i-.5)*w*.47:0,.5,-d/2+.32,w/n*.8,.12,.38,'#FFFFFF')}break;
  case'tapis':b(0,.003,0,w,.012,d);b(0,.016,0,w-.24,.002,d-.24,shade2(c,.25));break;
  case'plante':{cy(0,0,0,.17,.13,.32,'#EDEAE3');const r=rnd(17);for(let i=0;i<16;i++){const a=i*2.4,l=h-.45,m=put(new THREE.ConeGeometry(.055,l*(.75+r()*.25),5),shade2(c,(r()-.5)*.35),Math.cos(a)*.11,.3+l*.42,Math.sin(a)*.11);m.rotation.set(Math.sin(a)*.42,0,-Math.cos(a)*.42)}break}
  case'lampe':cy(0,0,0,.14,.14,.03,'#2B2F2D');cy(0,.03,0,.012,.012,h-.3,'#2B2F2D');{const m=cy(0,h-.3,0,.14,.2,.3);m.material.emissive=new THREE.Color('#FFE9B8');m.material.emissiveIntensity=.55}break;
  default:b(0,0,0,w,h,d)}
  G.position.set(o.x,o.base||0,o.y);G.rotation.y=-o.a;G.userData.id=o.id;return G}
const shade2=(c,a)=>{const m=shade(c,a).match(/\d+/g);return'#'+m.map(v=>(+v).toString(16).padStart(2,'0')).join('')};
// Vignettes du catalogue, dessinées une seule fois avec un petit moteur à part.
let mini;function thumbs(){if(mini)return mini;THREE=LIB.THREE;mini={};let q;try{q=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})}catch{return mini}q.setSize(200,160);const s=new THREE.Scene(),k=new THREE.PerspectiveCamera(28,1.25,.1,50);
  for(const[id,[,,w,h,d,color]]of Object.entries(FURN)){s.clear();s.add(new THREE.HemisphereLight('#fff','#d8d2c8',2.4));const l=new THREE.DirectionalLight('#fff',1.4);l.position.set(2,4,3);s.add(l);const g=model({id,kind:id,w,h,d,color,x:0,y:0,a:0});s.add(g);
    const R0=Math.hypot(w,h,d)/2,D0=R0/Math.sin(14*Math.PI/180)*.98;k.position.set(D0*.5,h/2+D0*.42,D0*.76);k.lookAt(0,h/2,0);q.render(s,k);mini[id]=q.domElement.toDataURL('image/png');g.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})}
  q.dispose();q.forceContextLoss();return mini}
function init(el,pick,move){THREE=LIB.THREE;box=el;onPick=pick;if(move)onMove=move;
  if(!R){R=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});R.setPixelRatio(Math.min(devicePixelRatio,2));R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;
    scene=new THREE.Scene();cam=new THREE.PerspectiveCamera(50,1,.05,100);ctl=new LIB.OrbitControls(cam,R.domElement);ctl.enableDamping=false;ctl.addEventListener('change',draw);
    let d=null,g=null;const c=R.domElement,cast=e=>{const b=c.getBoundingClientRect(),q=new THREE.Raycaster();q.setFromCamera(new THREE.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),cam);return q};
    const sol=e=>cast(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0),new THREE.Vector3());
    // En mode meubles, le doigt posé sur un meuble le déplace au lieu de tourner la vue.
    c.addEventListener('pointerdown',e=>{d=[e.clientX,e.clientY];if(!last?.opt.edit)return;const h=cast(e).intersectObjects(scene.children,true).find(x=>x.object.parent.visible&&(x.object.userData.obj!=null||x.object.userData.sel!=null)),p=sol(e);
      if(h?.object.userData.obj!=null&&p){g={G:h.object.parent,x:h.object.parent.position.x-p.x,z:h.object.parent.position.z-p.z,m:0};ctl.enabled=false;c.setPointerCapture(e.pointerId)}},true);
    c.addEventListener('pointermove',e=>{if(!g)return;const p=sol(e);if(!p)return;if(d&&Math.hypot(e.clientX-d[0],e.clientY-d[1])>7)g.m=1;if(!g.m)return;const x=Math.round((p.x+g.x)*20)/20,z=Math.round((p.z+g.z)*20)/20;if(!Core.inside(last.r.points,x,z))return;g.G.position.x=x;g.G.position.z=z;const f=scene.getObjectByName('cadre');if(f){f.visible=f.userData.id===g.G.userData.id;f.position.x=x;f.position.z=z}draw()});
    for(const x of['pointerup','pointercancel'])c.addEventListener(x,()=>{if(!g)return;const k=g;g=null;ctl.enabled=true;if(k.m){d=null;onMove(k.G.userData.id,Core.r2(k.G.position.x),Core.r2(k.G.position.z))}},true);
    c.addEventListener('pointerup',e=>{if(!d||Math.hypot(e.clientX-d[0],e.clientY-d[1])>7)return;const h=cast(e).intersectObjects(scene.children,true).find(x=>x.object.parent.visible&&(x.object.userData.sel!=null||last?.opt.edit&&x.object.userData.obj!=null));if(h)onPick(h.object.userData.obj!=null?{obj:h.object.userData.obj}:h.object.userData.sel)});
    const ro=new ResizeObserver(size);ro.observe(el);init.ro=ro}
  if(R.domElement.parentNode!==el){el.append(R.domElement);init.ro.disconnect();init.ro.observe(el)}size()}
function size(){const w=box.clientWidth,h=box.clientHeight;if(!w||!h)return;R.setSize(w,h);cam.aspect=w/h;cam.fov=mode==='dedans'?(w<h?78:62):(w<h?58:42);cam.updateProjectionMatrix();R.render(scene,cam)}
function draw(){if(dirty||!R)return;dirty=true;requestAnimationFrame(()=>{dirty=false;R.render(scene,cam)})}
function flat(shape,mat,sel){const g=new THREE.ShapeGeometry(shape);g.computeBoundingBox();const b=g.boundingBox,p=g.attributes.position,u=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){u[2*i]=(p.getX(i)-b.min.x)/(b.max.x-b.min.x);u[2*i+1]=(p.getY(i)-b.min.y)/(b.max.y-b.min.y)}g.setAttribute('uv1',new THREE.BufferAttribute(u,2));
  const m=new THREE.Mesh(g,mat);m.receiveShadow=true;m.userData.sel=sel;return m}
function mat(o){const m=new THREE.MeshStandardMaterial({roughness:.92,metalness:0,...o});m.aoMap=aoTex();m.aoMapIntensity=1;return m}
function build(r,opt){if(!R)return;last={r,opt};
  fades=[];scene.traverse(o=>{if(o.isMesh||o.isLine){o.geometry.dispose();o.material.dispose()}});scene.clear();
  scene.background=new THREE.Color(opt.bg);
  scene.add(new THREE.HemisphereLight('#ffffff','#e9e4dc',2.75));
  const P=r.points,H=r.height,xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2,span=Math.max(Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys),H);
  const sun=new THREE.DirectionalLight('#fff4e2',.75);sun.position.set(cx+span*.5,H*3+2,cy+span*.35);sun.target.position.set(cx,0,cy);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.radius=6;
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,far:H*4+span*2+5});scene.add(sun,sun.target);
  const poly=k=>new THREE.Shape(P.map(p=>new THREE.Vector2(p[0],k*p[1]))),F=FLOORS[r.floor]||FLOORS.chene;
  const fl=flat(poly(-1),mat({map:texture('f'+r.floor,F[1],1024,F[2]),roughness:.7}),'floor');fl.rotation.x=-Math.PI/2;scene.add(fl);
  if(opt.lawn){const g=new THREE.Mesh(new THREE.CircleGeometry(70,48),new THREE.MeshStandardMaterial({map:texture('gazon',3,512,(g,n)=>{g.fillStyle='#86A95A';g.fillRect(0,0,n,n);const r=rnd(13);for(let i=0;i<16000;i++){g.fillStyle=['rgba(60,95,35,.22)','rgba(190,215,130,.20)','rgba(110,150,60,.25)'][i%3];g.fillRect(r()*n,r()*n,1.5,2+r()*5)}}),roughness:1}));
    const u=g.geometry.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,u.getX(i)*140,u.getY(i)*140);g.rotation.x=-Math.PI/2;g.position.set(cx,-.04,cy);g.receiveShadow=true;scene.add(g)}
  const white='#ECEAE5',ce=flat(poly(1),mat({color:opt.before||!r.ceiling.on?white:r.ceiling.color}),'ceiling');ce.rotation.x=Math.PI/2;ce.position.y=H;scene.add(ce);
  P.forEach((a,i)=>{const b=Core.nx(P,i),L=Core.dist(a,b);if(L<.01)return;const w=r.walls[i],G=new THREE.Group(),ops=r.openings.filter(o=>o.wall===i),dx=(b[0]-a[0])/L,dy=(b[1]-a[1])/L;
    G.matrixAutoUpdate=false;G.matrix.makeBasis(new THREE.Vector3(dx,0,dy),new THREE.Vector3(0,1,0),new THREE.Vector3(-dy,0,dx)).setPosition(a[0],0,a[1]);
    const S=new THREE.Shape([[0,0],[L,0],[L,H],[0,H]].map(q=>new THREE.Vector2(...q)));
    ops.forEach(o=>{const l=Math.max(.002,o.pos-o.w/2),q=Math.min(L-.002,o.pos+o.w/2),y=Math.max(.002,o.sill),t=Math.min(H-.002,o.sill+o.h);if(q>l&&t>y)S.holes.push(new THREE.Path([[l,y],[l,t],[q,t],[q,y]].map(z=>new THREE.Vector2(...z))))});
    const m=opt.before||w.finish==='none'?mat({color:white}):w.finish==='paper'?mat({map:paper(w.pattern,w.color)}):mat({color:w.color});if(!opt.still&&!m.map)fade(m,r.id+i,opt.before||w.finish==='none'?white:w.color);
    G.add(flat(S,m,i));
    {const e=new THREE.Mesh(new THREE.ExtrudeGeometry(S,{depth:.14,bevelEnabled:false}),new THREE.MeshStandardMaterial({color:'#F4F3EF',roughness:.95}));e.position.z=-.145;e.userData.sel=i;G.add(e)}
    if(opt.sel===i){const t=.045,q=(x,y,W,h)=>{const e=new THREE.Mesh(new THREE.BoxGeometry(W,h,.02),new THREE.MeshBasicMaterial({color:'#D2621F'}));e.position.set(x,y,.02);G.add(e)};q(L/2,t/2,L,t);q(L/2,H-t/2,L,t);q(t/2,H/2,t,H);q(L-t/2,H/2,t,H)}
    const slab=(x,y,W,h,z,c,d=.03)=>{const q=new THREE.Mesh(new THREE.BoxGeometry(W,h,d),new THREE.MeshStandardMaterial({color:c,roughness:.6}));q.position.set(x,y,z);q.userData.sel=i;G.add(q)};
    let cut=[[0,L]];ops.filter(o=>o.type!=='window').forEach(o=>{cut=cut.flatMap(([s,e])=>[[s,Math.min(e,o.pos-o.w/2)],[Math.max(s,o.pos+o.w/2),e]].filter(z=>z[1]-z[0]>.02))});
    if(r.skirting)cut.forEach(([s,e])=>slab((s+e)/2,.05,e-s,.1,.007,'#F7F5F0',.014));
    ops.forEach(o=>{const t=.06,y=o.sill+o.h/2,c='#F7F5F0';if(o.type!=='open'){slab(o.pos-o.w/2,y,t,o.h+t,.005,c);slab(o.pos+o.w/2,y,t,o.h+t,.005,c);slab(o.pos,o.sill+o.h,o.w+t,t,.005,c)}
      if(o.type==='door'){slab(o.pos,y,o.w-t,o.h-t/2,-.03,'#EFEBE2');slab(o.pos+o.w*.38,1.02,.11,.025,.02,'#55585B')}
      if(o.type==='window'){slab(o.pos,o.sill,o.w+.12,.05,.02,c,.09);const g=new THREE.Mesh(new THREE.PlaneGeometry(o.w,o.h),new THREE.MeshBasicMaterial({color:'#DCEBF5'}));g.position.set(o.pos,y,-.05);G.add(g);slab(o.pos,y,.05,o.h,-.02,c)}});
    G.userData.n=[-dy,dx,a[0],a[1]];scene.add(G)});
  if(opt.furniture)(r.objects||[]).forEach(o=>{scene.add(model(o));if(opt.obj===o.id){const f=new THREE.Group(),t=.035,a=o.w+.12,b=o.d+.12;for(const[x,z,W,D]of[[0,-b/2,a,t],[0,b/2,a,t],[-a/2,0,t,b],[a/2,0,t,b]]){const e=new THREE.Mesh(new THREE.BoxGeometry(W,.012,D),new THREE.MeshBasicMaterial({color:'#D2621F'}));e.position.set(x,.012,z);f.add(e)}f.name='cadre';f.userData.id=o.id;f.position.set(o.x,o.base||0,o.y);f.rotation.y=-o.a;scene.add(f)}});
  const k=r.id+P.length+Math.round(span*2)+opt.mode;if(k!==key){key=k;mode=opt.mode;frame(r,cx,cy,span)}hide();draw()}
// Masque les menuiseries des murs vus de dos
function hide(){scene.children.forEach(g=>{const n=g.userData.n;if(n){const f=(cam.position.x-n[2])*n[0]+(cam.position.z-n[3])*n[1]>0;g.visible=f}})}
function centre(P){let best=null;const xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys);
  for(let i=1;i<20;i++)for(let j=1;j<20;j++){const x=a+(b-a)*i/20,y=c+(d-c)*j/20;let ins=false,m=1e9;P.forEach((p,k)=>{const q=Core.nx(P,k);if((p[1]>y)!==(q[1]>y)&&x<(q[0]-p[0])*(y-p[1])/(q[1]-p[1])+p[0])ins=!ins;
    const L=Core.dist(p,q)||1,t=Math.max(0,Math.min(1,((x-p[0])*(q[0]-p[0])+(y-p[1])*(q[1]-p[1]))/L/L));m=Math.min(m,Math.hypot(x-p[0]-t*(q[0]-p[0]),y-p[1]-t*(q[1]-p[1])))});if(ins&&(!best||m>best[2]))best=[x,y,m]}
  return best||[(a+b)/2,(c+d)/2]}
function limits(){const inn=mode==='dedans';size();ctl.enableZoom=!inn;ctl.enablePan=false;ctl.rotateSpeed=inn?-.35:.7;ctl.minPolarAngle=inn?.7:.15;ctl.maxPolarAngle=inn?2.5:1.5;ctl.minDistance=0;ctl.maxDistance=60}
function frame(r,cx,cy,span){const inn=mode==='dedans';limits();
  if(inn){const c=centre(r.points);cam.position.set(c[0],1.55,c[1]);ctl.target.set(c[0]-.007,1.549,c[1]-.007)}
  else{const d=(span+1.6)*(cam.aspect<1?1.1/Math.max(.62,cam.aspect):1.2)+.8;ctl.target.set(cx,r.height*.22,cy);cam.position.set(cx+d*.52,r.height*.4+d*.68,cy+d*.62)}ctl.update()}
const pose=()=>({mode,p:cam.position.toArray().map(Core.r2),t:ctl.target.toArray().map(v=>Math.round(v*1000)/1000)});
const place=o=>{mode=o.mode;ctl.minPolarAngle=0;ctl.maxPolarAngle=Math.PI;cam.position.fromArray(o.p);ctl.target.fromArray(o.t);limits();ctl.update()};
// Image d'une pièce, pour le devis ou un point de vue enregistré. La vue en cours est rétablie après.
function shot(r,opt,W=900,H=560){const host=document.createElement('div'),old=box,prev=R?{key,pose:pose()}:null;host.style.cssText=`position:fixed;left:-4000px;top:0;width:${W}px;height:${H}px`;document.body.append(host);init(host,onPick);
  const v=opt.pose,m=v?.mode||'dehors';key='';build(r,{...opt,mode:m,still:1,sel:null,obj:null,edit:false,lawn:!!v&&m==='dehors',bg:v?'#DCE9EE':'#ffffff'});if(v)place(v);hide();R.render(scene,cam);
  const u=R.domElement.toDataURL('image/jpeg',.9);key='';if(old&&old!==host&&old.isConnected){init(old,onPick);if(prev){key=prev.key;place(prev.pose)}}host.remove();return u}
const wrap=(r,o)=>{build(r,o);if(!wrap.on){wrap.on=1;ctl.addEventListener('change',hide)}};
return{pose,thumbs,centre,FURN,init,build:wrap,shot,FLOORS,PAPERS,reset(){key=''},supported(){try{return!!document.createElement('canvas').getContext('webgl2')}catch{return false}}}})();
