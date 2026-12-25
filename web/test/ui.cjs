const {chromium}=require('playwright'),A=require('assert');const O=process.argv[2];(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:393,height:760},hasTouch:true});const er=[];p.on('pageerror',e=>er.push(e.message));p.on('console',m=>m.type()==='error'&&er.push(m.text()));
const s=n=>O&&p.screenshot({path:O+'/'+n+'.png'}),w=t=>p.waitForTimeout(t),T=async t=>{await p.click(`#nav [data-a="tab:${t}"]`);await w(650)},data=()=>p.evaluate(()=>JSON.parse(localStorage['metre-peinture-1']));
await p.goto('file://'+__dirname+'/../dist/index.html');for(let i=1;i<=6;i++){await w(i===1?500:260);await s('b'+i)}
await w(2600);A(await p.evaluate(()=>document.querySelector('#aide').open));await s('u0');await p.click('#aide .go');await w(500);A(!await p.evaluate(()=>document.querySelector('#aide').open));await s('u1');
await p.click('.card');await w(250);await s('b7');await w(1000);await s('u2');
await p.fill('#len','6');await p.press('#len','Tab');await w(100);A((await p.textContent('#plan')).includes('23,40 m²'));
const c=await p.locator('[data-c="2"]').boundingBox();await p.mouse.move(c.x+20,c.y+20);await p.mouse.down();await p.mouse.move(c.x-20,c.y-10,{steps:4});await p.mouse.up();
await p.click('#undo');await p.click('#undo');A((await p.textContent('#plan')).includes('20,28 m²'));
await T('vue');await w(500);await s('u3');await p.click('#traygrab');await w(700);await s('u4');
const g=await p.locator('#gl').boundingBox();await p.mouse.click(g.x+g.width/2,g.y+g.height*.62);await w(200);console.log('touché :',await p.inputValue('#surf'));
const h=await p.locator('#traygrab').boundingBox();await p.mouse.move(200,h.y+15);await p.mouse.down();await p.mouse.move(200,h.y-190,{steps:6});await p.mouse.up();await w(600);A.equal(await p.evaluate(()=>document.querySelector('#tray').style.getPropertyValue('--tray')),'52%');
await p.selectOption('#surf','0');await p.click('[data-a=nu]');await w(600);await p.fill('#nuq','7016');await s('u5');await p.click('#nul button');await w(900);A.equal((await data()).projects[0].rooms[0].walls[0].ref,'RAL Classic 7016');await s('u6');
await p.click('[data-a=nu]');await w(600);const q=await p.locator('#nu .grab').boundingBox();await p.mouse.move(200,q.y+15);await p.mouse.down();await p.mouse.move(200,q.y+260,{steps:5});await p.mouse.up();await w(500);A(!await p.evaluate(()=>document.querySelector('#nu').open),'glisser ferme');
await T('metre');await s('u7');await T('devis');await w(500);await s('u8');await p.fill('[id="p.client.name"]','Mme Élodie Œuvrard');await p.keyboard.press('Tab');
const [d]=await Promise.all([p.waitForEvent('download'),p.click('[data-a=pdf]')]);if(O)await d.saveAs(O+'/devis.pdf');
await p.click('[data-a="go:accueil"]');await w(1000);await p.click('[data-a="go:reglages"]');await w(1000);await s('u9');await p.setInputFiles('#csv',{name:'MaMarque.csv',mimeType:'text/csv',buffer:Buffer.from('A1;Été;#ABCDEF\nA2;Nuit;1;2;3')});await w(200);A.equal((await data()).settings.charts.length,1);
await p.click('[data-a="go:accueil"]');await w(900);await p.click('[data-a=neu]');await w(600);await p.fill('#nn','Chambre bleue');await p.fill('#nc','M. Durand');await s('u10');await p.click('[data-a="mk:addL"]');await w(1200);A.equal((await data()).projects[1].rooms[0].points.length,6);
await p.evaluate(()=>onScan({walls:[{x:0,z:0,dx:1,dz:0,w:5,h:2.5,y:0},{x:2.5,z:1.5,dx:0,dz:1,w:3,h:2.5,y:0},{x:0,z:3,dx:-1,dz:0,w:5,h:2.5,y:0},{x:-2.5,z:1.5,dx:0,dz:-1,w:3,h:2.5,y:0}]}));await w(700);await s('u11');A.equal((await data()).projects[1].rooms.length,2);
await p.click('[data-a=menu]');await w(500);await p.click('[data-a=delp]');await w(900);A.equal((await data()).projects.length,1);await s('u12');await p.click('#toast button');await w(300);A.equal((await data()).projects.length,2);
await p.emulateMedia({colorScheme:'dark'});await w(400);await s('u13');await p.click('.card');await w(1100);await s('u14');
for(const W of[360,1100]){await p.setViewportSize({width:W,height:760});await w(300);for(const t of['piece','vue','metre','devis']){await T(t);const o=await p.evaluate(()=>[...document.querySelectorAll('main *,header *')].filter(e=>!e.closest('.rooms')&&!e.closest('svg')&&e.getBoundingClientRect().right>innerWidth+1).map(e=>e.id||e.tagName));if(o.length)console.log('déborde',W,t,o.slice(0,5))}}
await T('vue');await s('u15');console.log('erreurs',er);A.equal(er.length,0);await b.close();console.log('interface : OK')})().catch(e=>{console.error(e);process.exit(1)});
