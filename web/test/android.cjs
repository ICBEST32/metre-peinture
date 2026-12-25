// Simule le pont Android : reprise, enregistrement, mesure, retour, mise à jour.
const {chromium}=require('playwright'),A=require('assert');const O=process.argv[2];(async()=>{const b=await chromium.launch({channel:process.env.CHROME||undefined,args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:393,height:760},hasTouch:true}),er=[];p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(8000);
const w=t=>p.waitForTimeout(t),n=async t=>(await p.evaluate(()=>envois)).filter(m=>m.type===t);
await p.addInitScript(()=>{window.envois=[];window.AndroidApp={saved:()=>sessionStorage.f||'',post:j=>{const m=JSON.parse(j);envois.push(m);if(m.type==='save')sessionStorage.f=m.data}}});
const url='file://'+__dirname.replace(/\\/g,'/')+'/../dist/index.html';await p.goto(url);await w(3400);
A(await p.evaluate(()=>document.querySelector('#aide').open));A.equal(await p.evaluate(()=>onBack()),true);await w(600);A(!await p.evaluate(()=>document.querySelector('#aide').open),'Retour ferme le panneau');
A.equal(await p.evaluate(()=>onBack()),false,'Retour quitte depuis l’accueil');
await p.evaluate(()=>onMaj('9.9'));await w(300);A((await p.textContent('.maj')).includes('9.9'));if(O)await p.screenshot({path:O+'/android-maj.png'});await p.click('.maj button');A.equal((await n('update')).length,1);
await p.click('[data-a=neu]');await w(500);await p.fill('#nn','Essai Android');await p.click('[data-a="mk:scan"]');await w(500);A.equal((await n('scan')).length,1);
const mur=(x,z,dx,dz,w)=>({x,y:-.1,z,dx,dz,w,h:2.6,d:0});
await p.evaluate(j=>onScan(j),JSON.stringify({walls:[mur(2.5,0,1,0,5),mur(5,2,0,1,4),mur(2.5,4,-1,0,5),mur(0,2,0,-1,4)]}));await w(700);
const s=JSON.parse((await n('save')).at(-1).data),r=s.projects.at(-1).rooms[0];A.equal(s.projects.at(-1).name,'Essai Android');A.equal(r.points.length,4);A(Math.abs(r.height-2.6)<.01);
// Cadenas : fermé après un relevé, rien ne bouge ; ouvert, le mur se déplace.
const piece=async()=>JSON.parse((await n('save')).at(-1).data).projects.at(-1).rooms[0],coin=async()=>JSON.stringify((await piece()).points);
A.equal((await piece()).lock,true);A.equal(await p.locator('[data-m],[data-c]').count(),0,'aucune poignée');A(await p.locator('#len').isDisabled());if(O){await w(3500);await p.screenshot({path:O+'/cadenas-ferme.png'})}
const glisse=async(q,i)=>{const b=await p.locator(q).nth(i).boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x-30,y,{steps:5});await p.mouse.up();await w(150)};
const avant=await coin();await glisse('[data-clos]',1);A.equal(await coin(),avant,'verrouillé');
await p.click('[data-a=verrou]');await w(500);A.equal((await piece()).lock,false);A(!await p.locator('#len').isDisabled());if(O)await p.screenshot({path:O+'/cadenas-ouvert.png'});
await glisse('rect[data-m="0"]',0);A.notEqual(await coin(),avant,'déverrouillé');await p.click('#undo');await w(200);A.equal(await coin(),avant);A.equal((await piece()).lock,false);
await p.click('[data-a=verrou]');await w(400);A.equal((await piece()).lock,true);
await p.evaluate(()=>localStorage.clear());await p.reload();await w(3400);A((await p.textContent('main')).includes('Essai Android'),'reprise depuis le fichier Android');
await p.click('.card');await w(900);A.equal(await p.evaluate(()=>onBack()),true);await w(500);A.equal(await p.evaluate(()=>document.body.dataset.r),'accueil');
A.deepEqual(er,[]);await b.close();console.log('pont Android : OK')})().catch(e=>{console.error(e);process.exit(1)});
