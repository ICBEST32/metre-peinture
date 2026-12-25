{
const $=s=>document.querySelector(s),esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const f=(v,n=2)=>(+v).toLocaleString('fr-FR',{minimumFractionDigits:n,maximumFractionDigits:n}),eur=v=>f(v)+' €';
const native=window.webkit?.messageHandlers?.app,KEY='metre-peinture-1';
const today=()=>{const d=new Date();return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const SET={company:'',address:'',phone:'',email:'',siret:'',vatNo:'',insurance:'',validity:30,terms:'Quantités mesurées hors ébrasements. Acompte de 30 % à la commande, solde à la fin des travaux.',
 rate:42,margin:20,coats:2,yield:10,waste:5,pWall:11,pCeil:8,pPrimer:7,pRoll:32,rollM2:5.3,pProtect:.6,pPrep:.7,pSkirt:.5,pDoor:7,hProtect:.04,hPrep:.1,hPaint:.08,hCeil:.1,hPaper:.35,hSkirt:.08,hDoor:1.2,refs:[],charts:[],seq:1};
const newPr=(n,s)=>({id:Core.uid(),name:n,number:`D${new Date().getFullYear()}-${String(s.seq++).padStart(3,'0')}`,date:today(),client:{name:'',address:'',contact:''},rooms:[],extras:[],discount:0,vat:10});
function sample(){const s={...SET,refs:[],charts:[]},p=newPr('Exemple : salon',s),r=Core.room('Salon',[[0,0],[5.2,0],[5.2,3.9],[0,3.9]]);
 r.walls[0].color='#1F5C66';[1,2,3].forEach(i=>r.walls[i].color='#E3D9C6');
 r.openings=[{id:'a',wall:1,type:'window',pos:1.95,w:1.6,h:1.35,sill:.9},{id:'b',wall:3,type:'door',pos:.8,w:.83,h:2.04,sill:0}];p.rooms=[r];return{settings:s,projects:[p],cur:0}}
let S;try{S=window.__saved||JSON.parse(localStorage.getItem(KEY))}catch{}
if(!S?.projects?.length)S=sample();S.settings={...SET,...S.settings};
let tab='piece',ri=0,sel=0,op=null,mode='dehors',before=false,furn=true,undo=[],last=JSON.stringify(S),msg='',warned=false;
try{tab=sessionStorage.getItem('tab')||tab}catch{}
const pr=()=>S.projects[S.cur]||S.projects[S.cur=0],rm=()=>pr().rooms[ri]||pr().rooms[ri=0];
function save(){const j=JSON.stringify(S);if(j===last)return;undo.push(last);if(undo.length>60)undo.shift();store(j)}
function store(j){last=j;if(native)native.postMessage({type:'save',data:j});try{localStorage.setItem(KEY,j)}catch{if(!native&&!warned){warned=true;toast('Enregistrement impossible sur cet appareil. Fais une sauvegarde dans Réglages.')}}}
let tt;function toast(m){clearTimeout(tt);$('#toast').textContent=m;$('#toast').hidden=false;tt=setTimeout(()=>$('#toast').hidden=true,4500)}
// Met à jour la page sans recréer les champs, pour ne pas fermer le clavier.
function morph(a,b){if(a.dataset?.keep!=null&&b.dataset?.keep!=null)return;
 for(const x of[...a.attributes])if(!b.hasAttribute(x.name))a.removeAttribute(x.name);for(const x of b.attributes)if(a.getAttribute(x.name)!==x.value)a.setAttribute(x.name,x.value);
 const A=[...a.childNodes],B=[...b.childNodes];B.forEach((n,i)=>{const o=A[i];if(!o)a.append(n);else if(o.nodeName!==n.nodeName||o.id!==n.id)o.replaceWith(n);else if(n.nodeType===3){if(o.data!==n.data)o.data=n.data}else if(n.nodeType===1)morph(o,n)});A.slice(B.length).forEach(n=>n.remove());
 if(a.nodeName==='SELECT'){const o=a.querySelector('option[selected]');if(o)a.value=o.value}
 if(a.nodeName==='INPUT'&&a!==document.activeElement){if(a.type==='checkbox')a.checked=b.hasAttribute('checked');else a.value=b.getAttribute('value')??''}
 if(a.nodeName==='TEXTAREA'&&a!==document.activeElement)a.value=a.textContent}
const inp=(path,label,v,o={})=>`<label class="${o.wide?'wide':''}">${label}<input id="${path}" data-b="${path}" ${o.num?'inputmode="decimal" data-n':''} type="${o.type||'text'}" value="${esc(o.num?String(v).replace('.',','):v)}" autocomplete="off"></label>`;
const pick=(path,label,v,opts)=>`<label>${label}<select id="${path}" data-b="${path}">${opts.map(([k,t])=>`<option value="${esc(k)}" ${String(k)===String(v)?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
const sw=(path,label,v)=>`<label class="sw"><input type="checkbox" id="${path}" data-b="${path}" ${v?'checked':''}>${label}</label>`;
const btn=(act,t,c='',x='')=>`<button type="button" data-a="${act}" class="${c}" ${x}>${t}</button>`;
// Nuancier
const base=Object.entries(window.CHARTS||{}).flatMap(([brand,t])=>t.split('\n').map(l=>{const[code,name,h]=l.split('|');return{brand,code,name,hex:'#'+h}}));
const allRefs=()=>[...base,...S.settings.charts.flatMap(c=>c.items)],label=x=>`${x.brand} ${x.code}${x.name?' '+x.name:''}`;
let nq='',nb='',nn=80,near=null,shown=[];
function nuRender(){const l=$('#nul'),src=allRefs().filter(x=>!nb||x.brand===nb),r=near?Core.nearest(src,near,40):Core.search(src,nq);shown=r.slice(0,nn);
 $('#nutitle').textContent=near?'Teintes proches de '+near.toUpperCase():r.length.toLocaleString('fr-FR')+' teintes';
 l.innerHTML=shown.map((x,i)=>`<button type="button" data-a="nupick:${i}"><i style="background:${esc(x.hex)}"></i><span>${esc(x.brand+' '+x.code)}<small>${esc(x.name)}</small></span><small>${x.de!=null?(x.de<1?'quasi identique':x.de<2.5?'très proche':x.de<5?'proche':'différente'):''}</small></button>`).join('')+(r.length>nn?btn('numore','Afficher plus','','style="margin-top:12px;display:block;text-align:center"'):'')||'<p>Aucune teinte trouvée. Essaie un autre nuancier ou seulement le numéro.</p>'}
function nuOpen(h){near=h;nn=80;const bs=[...new Set(allRefs().map(x=>x.brand))];if(!bs.includes(nb))nb='';$('#nub').innerHTML='<option value="">Tous les nuanciers</option>'+bs.map(b=>`<option ${b===nb?'selected':''}>${esc(b)}</option>`).join('');$('#nuq').hidden=!!h;$('#nuq').value=nq;$('#nu').showModal();nuRender();$('#nul').scrollTop=0}
$('#nuq').addEventListener('input',e=>{nq=e.target.value;nn=80;nuRender();$('#nul').scrollTop=0});$('#nub').addEventListener('change',e=>{nb=e.target.value;nn=80;nuRender()});
const used=()=>{const m=new Map;for(const r of pr().rooms)for(const w of[...r.walls,r.ceiling])if(w.ref)m.set(w.ref,w.color);return[...m]};
const TYPES={door:'Porte',window:'Fenêtre',open:'Passage'};
const chips=()=>`<div class="rooms">${pr().rooms.map((r,i)=>btn('room:'+i,esc(r.name),'',`aria-pressed="${i===ri}"`)).join('')}${btn('add','Ajouter')}</div>`;
const empty=()=>`<div class="pad"><h2>Aucune pièce</h2><p>${native?'Scanne la pièce ou saisis ses cotes.':'Ajoute une pièce, puis ajuste ses cotes.'}</p><div class="row">${btn('scan','Scanner la pièce','go')}${btn('add','Pièce rectangulaire')}${btn('addL','Pièce en L')}</div></div>`;
let fit;
function plan(r){const P=r.points,W=Math.max(300,innerWidth),H=Math.min(innerHeight*.46,430),xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const k=fit?.drag?fit.k:Math.min((W-110)/(x1-x0||1),(H-84)/(y1-y0||1)),ox=fit?.drag?fit.ox:W/2-k*(x0+x1)/2,oy=fit?.drag?fit.oy:H/2-k*(y0+y1)/2;fit={...fit,k,ox,oy,W,H};
 const X=p=>[ox+p[0]*k,oy+p[1]*k];let s='';
 s+=`<polygon points="${P.map(X).join(' ')}" fill="var(--bg)"/>`;
 P.forEach((a,i)=>{const b=Core.nx(P,i),A=X(a),B=X(b),w=r.walls[i],on=i===sel;
  s+=`<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${on?'var(--tape)':'var(--ink)'}" stroke-width="${on?12:9}" stroke-linecap="square"/><line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="${w.finish==='none'?'#999':esc(w.color)}" stroke-width="5"/>`});
 r.openings.forEach(o=>{const a=P[o.wall],b=Core.nx(P,o.wall),L=Core.dist(a,b)||1,d=[(b[0]-a[0])/L,(b[1]-a[1])/L],q=t=>X([a[0]+d[0]*t,a[1]+d[1]*t]),A=q(o.pos-o.w/2),B=q(o.pos+o.w/2);
  s+=`<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="var(--sheet)" stroke-width="13"/>`;
  if(o.type==='window')s+=`<line x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="var(--tape)" stroke-width="4"/>`;
  if(o.type==='door'){const e=[A[0]-d[1]*o.w*k,A[1]+d[0]*o.w*k];s+=`<path d="M${A}L${e}A${o.w*k} ${o.w*k} 0 0 0 ${B}" fill="none" stroke="var(--soft)" stroke-width="1.5"/>`}});
 P.forEach((a,i)=>{const b=Core.nx(P,i),A=X(a),B=X(b),L=Math.hypot(B[0]-A[0],B[1]-A[1])||1,n=[(B[1]-A[1])/L,-(B[0]-A[0])/L];
  s+=`<text x="${(A[0]+B[0])/2+n[0]*27}" y="${(A[1]+B[1])/2+n[1]*20}">${f(Core.dist(a,b))}</text><line data-w="${i}" x1="${A[0]}" y1="${A[1]}" x2="${B[0]}" y2="${B[1]}" stroke="transparent" stroke-width="40"/>`});
 P.forEach((a,i)=>{const A=X(a);s+=`<circle cx="${A[0]}" cy="${A[1]}" r="8" fill="var(--sheet)" stroke="var(--ink)" stroke-width="2.5"/><circle data-c="${i}" cx="${A[0]}" cy="${A[1]}" r="21" fill="transparent"/>`});
 const m=Core.measure(r);s+=`<text x="${ox+k*(x0+x1)/2}" y="${oy+k*(y0+y1)/2}" style="font-size:20px">${f(m.floor)} m²</text>`;
 return`<svg class="plan" id="plan" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Plan de la pièce">${s}</svg>`}
const V={
piece(){const r=rm();if(!r)return chips()+empty();sel=Math.min(+sel||0,r.points.length-1);const a=r.points[sel],L=Core.dist(a,Core.nx(r.points,sel)),ops=r.openings.map((o,i)=>[o,i]).filter(([o])=>o.wall===sel);
 return chips()+plan(r)+`<div class="pad">${r.scan?.gap>.4?`<p>Le scan a laissé un écart de ${f(r.scan.gap)} m entre deux murs. Vérifie les cotes avant de chiffrer.</p>`:''}
 <div class="row">${btn('scan','Scanner une pièce','go')}${btn('addL','Pièce en L')}${btn('dup','Dupliquer')}</div>
 <h2>Mur ${sel+1}</h2><div class="grid">${inp('len','Longueur (m)',Core.r2(L),{num:1})}${inp('r.height','Hauteur de la pièce (m)',r.height,{num:1})}</div>
 <div class="row" style="margin-top:10px">${btn('op:door','Ajouter une porte')}${btn('op:window','Une fenêtre')}${btn('op:open','Un passage')}${btn('split','Couper le mur')}${btn('merge','Retirer l’angle','',r.points.length<4?'disabled':'')}</div>
 ${ops.map(([o,i])=>`<h2>${TYPES[o.type]}</h2><div class="grid">${inp(`r.openings.${i}.w`,'Largeur (m)',o.w,{num:1})}${inp(`r.openings.${i}.h`,'Hauteur (m)',o.h,{num:1})}${o.type==='window'?inp(`r.openings.${i}.sill`,'Allège (m)',o.sill,{num:1}):''}${inp(`r.openings.${i}.pos`,'Milieu depuis l’angle (m)',o.pos,{num:1})}</div><div class="row" style="margin-top:8px">${btn('delop:'+i,'Supprimer','del')}</div>`).join('')}
 <h2>Pièce</h2><div class="grid">${inp('r.name','Nom',r.name)}${pick('r.floor','Sol',r.floor,Object.entries(View.FLOORS).map(([k,v])=>[k,v[0]]))}${pick('r.prep','État des supports',r.prep,[['legere','Bon'],['normale','Moyen'],['lourde','Abîmé']])}</div>
 <div class="grid">${sw('r.ceiling.on','Peindre le plafond',r.ceiling.on)}${sw('r.primer','Ajouter une impression',r.primer)}${sw('r.skirting','Peindre les plinthes',r.skirting)}${sw('r.doors','Peindre les portes',r.doors)}</div>
 <div class="row" style="margin-top:10px">${btn('delroom','Supprimer la pièce','del')}</div></div>`},
vue(){const r=rm();if(!r)return chips()+empty();const wi=typeof sel==='number'?Math.min(sel,r.points.length-1):sel,isW=typeof wi==='number',w=isW?r.walls[wi]:r.ceiling,c=w?.color||'';
 const refs=[...S.settings.refs.map(x=>[x.name,x.color]),...Core.COLORS];
 return`<div class="three"><div class="stage"><div class="over"><div class="seg">${btn('mode:dehors','Dehors','',`aria-pressed="${mode==='dehors'}"`)}${btn('mode:dedans','Dedans','',`aria-pressed="${mode==='dedans'}"`)}</div>${btn('before',before?'Avant':'Après','',`aria-pressed="${before}" aria-label="Comparer avant et après"`)}</div><div id="gl" data-keep style="position:absolute;inset:0"></div></div>
 <div class="tray"><div class="row"><label class="fill" style="margin:0"><select id="surf" data-b="surf" aria-label="Surface">${r.walls.map((_,i)=>`<option value="${i}" ${wi===i?'selected':''}>Mur ${i+1}, ${f(Core.dist(r.points[i],Core.nx(r.points,i)))} m</option>`).join('')}<option value="ceiling" ${wi==='ceiling'?'selected':''}>Plafond</option><option value="floor" ${wi==='floor'?'selected':''}>Sol</option></select></label>
 ${isW?`<select id="fin" data-b="w.finish" class="fill" aria-label="Finition">${[['paint','Peinture'],['paper','Papier peint'],['none','Sans travaux']].map(([k,t])=>`<option value="${k}" ${w.finish===k?'selected':''}>${t}</option>`).join('')}</select>`:''}</div>
 ${wi==='floor'?`<div class="row" style="margin-top:10px">${Object.entries(View.FLOORS).map(([k,v])=>btn('floor:'+k,v[0],'',`aria-pressed="${r.floor===k}"`)).join('')}</div>`:isW&&w.finish==='none'?'':`${isW&&w.finish==='paper'?`<div class="row" style="margin-top:10px">${Object.keys(View.PAPERS).map(k=>btn('pat:'+k,k[0].toUpperCase()+k.slice(1),w.pattern===k?'go':'')).join('')}</div>`:''}
 <div class="row" style="margin-top:10px">${btn('nu','Nuancier, '+(allRefs().length).toLocaleString('fr-FR')+' teintes','go')}${btn('near','Teintes proches')}</div>
 ${used().length?`<div class="row" style="margin-top:8px">${used().map(([n,h],i)=>`<button type="button" data-a="use:${i}" aria-pressed="${w.ref===n}"><span class="chip" style="background:${esc(h)}"></span>${esc(n)}</button>`).join('')}</div>`:''}
 <div class="pal">${refs.map(([n,h])=>`<button type="button" data-a="col:${esc(h)}" style="background:${esc(h)}" title="${esc(n)}" aria-label="${esc(n)}" aria-pressed="${!w.ref&&h.toLowerCase()===c.toLowerCase()}"></button>`).join('')}</div>
 <div class="row"><input type="color" id="cust" data-b="cust" value="${esc(c)}" aria-label="Autre couleur"><span class="fill">${esc(Core.colorName(c,S.settings,w.ref))}</span>${isW?btn('all','Tous les murs'):''}</div>`}
 ${r.objects?.length?sw('furn','Afficher les meubles scannés',furn):''}<div class="row" style="margin-top:8px">${pr().rooms.length>1?pr().rooms.map((x,i)=>btn('room:'+i,esc(x.name),'',`aria-pressed="${i===ri}"`)).join(''):''}</div></div></div>`},
metre(){const p=pr();if(!p.rooms.length)return empty();const t=Core.takeoff(p,S.settings),ms=p.rooms.map(Core.measure),sum=k=>ms.reduce((a,m)=>a+m[k],0);
 return`<div class="pad"><h2>Surfaces</h2><table><tr><th>Pièce</th><th>Murs nets</th><th>Sol</th><th>Plinthes</th></tr>${p.rooms.map((r,i)=>`<tr><td>${esc(r.name)}</td><td>${f(ms[i].net)} m²</td><td>${f(ms[i].floor)} m²</td><td>${f(ms[i].skirt)} m</td></tr>`).join('')}${ms.length>1?`<tr><td><b>Total</b></td><td><b>${f(sum('net'))} m²</b></td><td><b>${f(sum('floor'))} m²</b></td><td><b>${f(sum('skirt'))} m</b></td></tr>`:''}</table>
 <h2>À commander</h2><table>${t.materials.map(m=>`<tr><td><span class="chip" style="background:${esc(m.color)}"></span>${esc(m.name)}<small>${f(m.m2)} m²</small></td><td>${m.rolls!=null?m.rolls+' rouleaux':f(m.litres,1)+' L<small>'+m.pots+'</small>'}</td></tr>`).join('')||'<tr><td>Aucune surface à traiter</td></tr>'}</table><p class="note">Litres pour ${S.settings.coats} couches, ${f(S.settings.yield,1)} m² par litre, ${f(S.settings.waste,0)} % de perte. Papier peint : 15 % de chutes.</p>
 <h2>Temps de chantier</h2><p class="big">${f(t.hours,1)} h</p><p>Soit ${f(t.hours/7,1)} jours de 7 h pour une personne.</p>
 <h2>Détail des murs</h2><table><tr><th>Mur</th><th>Longueur</th><th>Ouvertures</th><th>Net</th></tr>${p.rooms.map((r,j)=>ms[j].walls.map((w,i)=>`<tr><td>${esc(r.name)} ${i+1}</td><td>${f(w.len)} m</td><td>${f(w.cut)} m²</td><td>${f(w.net)} m²</td></tr>`).join('')).join('')}</table></div>`},
devis(){const p=pr(),s=S.settings,t=Core.takeoff(p,s),miss=[['company','entreprise'],['address','adresse'],['siret','SIRET'],['insurance','assurance décennale']].filter(([k])=>!s[k]).map(x=>x[1]);if(!p.client.name)miss.push('client');let cur;
 return`<div class="pad"><p class="big">${eur(t.ttc)}</p><p>TTC, ${eur(t.ht)} HT. ${f(t.hours,1)} h de travail.</p><div class="row">${btn('pdf','Créer le PDF','go',t.lines.length?'':'disabled')}</div>${miss.length?`<p class="note">À compléter avant envoi : ${miss.join(', ')}.</p>`:''}
 <h2>Client</h2><div class="grid">${inp('p.client.name','Nom',p.client.name)}${inp('p.client.contact','Téléphone ou e-mail',p.client.contact)}${inp('p.client.address','Adresse',p.client.address,{wide:1})}${inp('p.name','Chantier',p.name)}${inp('p.number','Numéro',p.number)}${inp('p.date','Date',p.date,{type:'date'})}</div>
 <h2>Prestations</h2><table>${t.lines.filter(l=>!l.extra).map(l=>`${l.room!==cur?(cur=l.room,`<tr><td colspan="2"><b>${esc(l.room)}</b></td></tr>`):''}<tr><td>${esc(l.label)}<small>${f(l.qty)} ${l.unit} × ${eur(l.pu)}</small></td><td>${eur(l.total)}</td></tr>`).join('')}</table>
 ${p.extras.map((x,i)=>`<div class="grid" style="margin-top:14px">${inp(`p.extras.${i}.label`,'Prestation',x.label,{wide:1})}${inp(`p.extras.${i}.qty`,'Quantité',x.qty,{num:1})}${inp(`p.extras.${i}.unit`,'Unité',x.unit)}${inp(`p.extras.${i}.pu`,'Prix unitaire HT (€)',x.pu,{num:1})}</div><div class="row" style="margin-top:8px">${btn('delx:'+i,'Supprimer la ligne','del')}</div>`).join('')}
 <div class="row" style="margin-top:12px">${btn('addx','Ajouter une ligne')}</div>
 <h2>Total</h2><div class="grid">${inp('p.discount','Remise (%)',p.discount,{num:1})}${pick('p.vat','TVA',p.vat,[[10,'10 % (rénovation)'],[20,'20 %'],[5.5,'5,5 %'],[0,'Franchise de TVA']])}</div>
 <table class="tot" style="margin-top:12px">${t.disc?`<tr><td>Total brut HT</td><td>${eur(t.gross)}</td></tr><tr><td>Remise</td><td>−${eur(t.disc)}</td></tr>`:''}<tr><td>Total HT</td><td>${eur(t.ht)}</td></tr><tr><td>TVA</td><td>${eur(t.vat)}</td></tr><tr><td><b>Total TTC</b></td><td><b>${eur(t.ttc)}</b></td></tr></table></div>`},
reglages(){const s=S.settings,g=a=>`<div class="grid">${a.map(([k,l,n,w])=>inp('s.'+k,l,s[k],{num:n,wide:w})).join('')}</div>`;
 return`<div class="pad"><h2>Projets</h2><div class="row">${btn('newp','Nouveau projet','go')}${btn('dupp','Dupliquer')}${btn('delp','Supprimer ce projet','del')}</div>
 <h2>Entreprise</h2>${g([['company','Nom'],['phone','Téléphone'],['email','E-mail'],['siret','SIRET'],['vatNo','Numéro de TVA'],['validity','Validité du devis (jours)',1],['address','Adresse',0,1],['insurance','Assurance décennale (assureur, contrat, zone)',0,1]])}<label style="margin-top:10px">Conditions en bas du devis<textarea id="s.terms" data-b="s.terms" rows="4">${esc(s.terms)}</textarea></label>
 <h2>Prix</h2><p class="note">Valeurs d’exemple, à remplacer par les tiennes.</p>${g([['rate','Taux horaire HT (€)',1],['margin','Marge sur fournitures (%)',1],['pWall','Peinture murs (€/L)',1],['pCeil','Peinture plafond (€/L)',1],['pPrimer','Impression (€/L)',1],['pRoll','Papier peint (€/rouleau)',1],['pProtect','Protection (€/m²)',1],['pPrep','Enduit et abrasifs (€/m²)',1],['pSkirt','Fournitures plinthes (€/m)',1],['pDoor','Fournitures porte (€)',1]])}
 <h2>Rendements</h2>${g([['coats','Nombre de couches',1],['yield','Peinture (m² par litre et par couche)',1],['waste','Perte (%)',1],['rollM2','Papier peint (m² par rouleau)',1],['hProtect','Protection (h/m²)',1],['hPrep','Préparation (h/m²)',1],['hPaint','Murs, par couche (h/m²)',1],['hCeil','Plafond, par couche (h/m²)',1],['hPaper','Papier peint (h/m²)',1],['hSkirt','Plinthes (h/m)',1],['hDoor','Porte, une face (h)',1]])}
 <h2>Mes teintes</h2><p class="note">Ajoute les références de ton fournisseur. À l’écran, une teinte reste approximative : valide-la sur nuancier.</p>${s.refs.map((x,i)=>`<div class="row" style="margin-bottom:8px"><input type="color" id="s.refs.${i}.color" data-b="s.refs.${i}.color" value="${esc(x.color)}" aria-label="Couleur"><input class="fill" id="s.refs.${i}.name" data-b="s.refs.${i}.name" value="${esc(x.name)}" aria-label="Nom de la teinte">${btn('delref:'+i,'Retirer','del')}</div>`).join('')}${btn('addref','Ajouter une teinte')}
 <h2>Nuanciers</h2><p>${allRefs().length.toLocaleString('fr-FR')} teintes : ${[...new Set(allRefs().map(x=>x.brand))].map(esc).join(', ')}.</p><p class="note">Pour ajouter celui de ton fabricant, importe un fichier CSV : référence ; nom ; couleur (#RRGGBB, ou R ; V ; B). Le nom du fichier devient le nom du nuancier.</p><div class="row">${btn('impchart','Importer un nuancier')}${s.charts.map((c,i)=>btn('delchart:'+i,'Retirer '+esc(c.brand),'del')).join('')}</div><input type="file" id="csv" accept=".csv,.txt,text/csv,text/plain" hidden>
 <h2>Sauvegarde</h2><p>Les projets sont enregistrés sur cet appareil seulement. Garde une copie.</p><div class="row">${btn('export','Exporter une sauvegarde')}${btn('import','Importer')}</div><input type="file" id="file" accept=".json,application/json" hidden></div>`}};
function render(){const p=pr();$('#proj').innerHTML=S.projects.map((x,i)=>`<option value="${i}">${esc(x.name)}</option>`).join('');$('#proj').value=S.cur;$('#undo').disabled=!undo.length;
 document.querySelectorAll('nav button').forEach(b=>b.dataset.a==='tab:'+tab?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 const m=$('main'),n=document.createElement('main');n.innerHTML=V[tab]();if(m.dataset.t!==tab){m.replaceChildren(...n.childNodes);m.dataset.t=tab;m.scrollTop=0}else{n.dataset.t=tab;morph(m,n)}
 if(tab==='vue'&&rm()){if(View.supported()){View.init($('#gl'),v=>{sel=v;render()});View.build(rm(),{mode,before,sel:null,furniture:furn,bg:getComputedStyle($('.stage')).backgroundColor})}else $('#gl').textContent='La 3D n’est pas disponible dans ce navigateur.'}}
function commit(){save();render()}
const num=v=>{const n=parseFloat(String(v).replace(/\s/g,'').replace(',','.'));return isFinite(n)&&n>=0?n:null};
function setPath(path,v){const k=path.split('.'),root={r:rm(),p:pr(),s:S.settings,w:rm()?.walls[sel]}[k.shift()];let o=root;while(k.length>1)o=o[k.shift()];o[k[0]]=v}
document.addEventListener('change',async e=>{const t=e.target,b=t.dataset?.b;
 if(t.id==='proj'){S.cur=+t.value;ri=0;sel=0;return commit()}
 if(t.id==='file'){const x=t.files[0];t.value='';if(!x)return;try{const d=JSON.parse(await x.text());if(!Array.isArray(d.projects)||!d.projects.length||!d.projects.every(p=>Array.isArray(p.rooms)&&p.client))throw 0;S={...d,settings:{...SET,...d.settings}};ri=sel=0;commit();toast('Sauvegarde importée.')}catch{toast('Ce fichier n’est pas une sauvegarde valide.')}return}
 if(t.id==='csv'){const x=t.files[0];t.value='';if(!x)return;const brand=x.name.replace(/\.[^.]+$/,'').replace(/[|]/g,' '),buf=await x.arrayBuffer();let txt;try{txt=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{txt=new TextDecoder('windows-1252').decode(buf)}
  const items=Core.parseChart(txt,brand);if(!items.length)return toast('Aucune teinte lue. Il faut une référence et une couleur par ligne.');S.settings.charts=[...S.settings.charts.filter(c=>c.brand!==brand),{brand,items}];commit();return toast(items.length+' teintes ajoutées.')}
 if(!b)return;let v=t.type==='checkbox'?t.checked:t.value;if('n'in t.dataset){v=num(v);if(v==null){toast('Saisis un nombre positif.');t.value=t.defaultValue;return}if(['s.yield','s.rollM2','r.height','s.coats'].includes(b)&&v<=0){toast('Cette valeur doit être supérieure à zéro.');t.value=t.defaultValue;return}if(b==='p.discount')v=Math.min(100,v)}
 if(b==='len')Core.setLen(rm(),sel,v);else if(b==='surf'){sel=isNaN(v)?v:+v;return render()}else if(b==='furn'){furn=v;return render()}else if(b==='cust')paint(v);else setPath(b,b==='p.vat'?+v:v);
 if(b.startsWith('r.')&&rm())Core.clampOpen(rm());commit();if('n'in t.dataset&&document.activeElement===t)t.blur()});
function paint(c,ref=''){const r=rm();if(sel==='ceiling'){r.ceiling.color=c;r.ceiling.ref=ref;r.ceiling.on=true}else if(typeof sel==='number'){r.walls[sel].color=c;r.walls[sel].ref=ref;if(r.walls[sel].finish==='none')r.walls[sel].finish='paint'}}
document.addEventListener('input',e=>{if(e.target.id==='cust'){paint(e.target.value);if(rm())View.build(rm(),{mode,before,sel:null,furniture:furn,bg:getComputedStyle($('.stage')).backgroundColor})}});
const addRoom=pts=>{pr().rooms.push(Core.room('Pièce '+(pr().rooms.length+1),pts));ri=pr().rooms.length-1;sel=0;tab='piece';commit()};
const A={tab(v){tab=v;try{sessionStorage.setItem('tab',v)}catch{}render()},room(v){ri=+v;sel=0;render()},mode(v){mode=v;render()},before(){before=!before;render()},
 undo(){if(!undo.length)return;S=JSON.parse(undo.pop());store(JSON.stringify(S));render()},
 add(){addRoom([[0,0],[4,0],[4,3],[0,3]])},addL(){addRoom([[0,0],[5,0],[5,2.5],[3,2.5],[3,4],[0,4]])},
 dup(){const c=structuredClone(rm());c.id=Core.uid();c.name+=' (copie)';pr().rooms.push(c);ri=pr().rooms.length-1;commit()},
 delroom(){pr().rooms.splice(ri,1);ri=0;sel=0;commit();toast('Pièce supprimée. Le bouton Annuler la rétablit.')},
 op(t){const r=rm(),L=Core.dist(r.points[sel],Core.nx(r.points,sel)),d={door:[.83,2.04,0],window:[1.2,1.25,.95],open:[.9,2.1,0]}[t];
  // première place libre sur le mur
  const used=r.openings.filter(o=>o.wall===sel);let pos=null;for(let x=d[0]/2+.1;x<=L-d[0]/2;x+=.1)if(used.every(o=>Math.abs(o.pos-x)>=(o.w+d[0])/2+.05)){pos=x;break}
  if(pos==null)return toast('Il n’y a plus assez de place sur ce mur.');r.openings.push({id:Core.uid(),wall:sel,type:t,pos:Core.r2(pos),w:d[0],h:d[1],sill:d[2]});Core.clampOpen(r);commit()},
 delop(i){rm().openings.splice(+i,1);commit()},split(){Core.split(rm(),sel);commit();toast('Mur coupé. Déplace le nouvel angle avec le doigt.')},merge(){Core.dropCorner(rm(),sel);sel=0;commit()},
 col(c){paint(c);commit()},pat(p){rm().walls[sel].pattern=p;commit()},floor(k){rm().floor=k;commit()},
 all(){const r=rm(),w=r.walls[sel];r.walls=r.walls.map(()=>({...w}));commit()},
 addx(){pr().extras.push({id:Core.uid(),label:'',qty:1,unit:'u',pu:0});commit()},delx(i){pr().extras.splice(+i,1);commit()},
 addref(){S.settings.refs.push({name:'Nouvelle teinte',color:'#A7B8A8'});commit()},delref(i){S.settings.refs.splice(+i,1);commit()},
 help(){$('#aide').showModal();$('.guide').scrollTop=0},helpclose(){$('#aide').close()},
 nu(){nuOpen(null)},near(){const r=rm();nuOpen(sel==='ceiling'?r.ceiling.color:r.walls[sel].color)},nuclose(){$('#nu').close()},numore(){nn+=200;nuRender()},
 nupick(i){const x=shown[+i];$('#nu').close();paint(x.hex,label(x));commit()},use(i){const[n,h]=used()[+i];paint(h,n);commit()},
 impchart(){$('#csv').click()},delchart(i){S.settings.charts.splice(+i,1);commit()},
 newp(){S.projects.push(newPr('Nouveau chantier',S.settings));S.cur=S.projects.length-1;ri=sel=0;tab='piece';commit()},
 dupp(){const c=structuredClone(pr()),n=newPr('',S.settings);Object.assign(c,{id:n.id,number:n.number,date:n.date,name:c.name+' (copie)'});S.projects.push(c);S.cur=S.projects.length-1;commit()},
 delp(){S.projects.splice(S.cur,1);S.cur=0;ri=sel=0;if(!S.projects.length)S.projects.push(newPr('Nouveau chantier',S.settings));commit();toast('Projet supprimé. Le bouton Annuler le rétablit.')},
 scan(){if(native)native.postMessage({type:'scan'});else toast('Le scan fonctionne dans l’application iPhone. Ici, ajoute une pièce et saisis ses cotes.')},
 export(){send(`metre-peinture-${today()}.json`,new Blob([JSON.stringify(S,null,1)],{type:'application/json'}))},import(){$('#file').click()},
 async pdf(){const p=pr(),t=Core.takeoff(p,S.settings);let im=[];try{if(View.supported())im=p.rooms.slice(0,2).map(r=>View.shot(r,{furniture:false}))}catch{}
  const d=makePdf(p,S.settings,t,im);window.__pdf=d;await send(`Devis-${p.number.replace(/[^\w-]/g,'_')}.pdf`,d.output('blob'))}};
async function send(name,blob){if(native){const u=await new Promise(r=>{const x=new FileReader();x.onload=()=>r(x.result);x.readAsDataURL(blob)});return native.postMessage({type:'share',name,data:u.split(',')[1]})}
 if(window.claude?.use){try{const d=await window.claude.use('downloads');if(d){await d.save({filename:name,data:blob});return}}catch(e){return toast('Téléchargement annulé.')}return toast('Le téléchargement n’est pas disponible dans cette vue.')}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;const[k,...v]=b.dataset.a.split(':');A[k]?.(v.join(':'))});
let drag=null;
document.addEventListener('pointerdown',e=>{const c=e.target.dataset?.c,w=e.target.dataset?.w;if(c!=null){drag=+c;fit.drag=true;e.preventDefault()}else if(w!=null){sel=+w;render()}});
document.addEventListener('pointermove',e=>{if(drag==null)return;const s=$('#plan'),q=new DOMPoint(e.clientX,e.clientY).matrixTransform(s.getScreenCTM().inverse()),z=v=>Math.round(v*20)/20;Core.moveCorner(rm(),drag,z((q.x-fit.ox)/fit.k),z((q.y-fit.oy)/fit.k));render()});
for(const x of['pointerup','pointercancel'])document.addEventListener(x,()=>{if(drag==null)return;drag=null;fit.drag=false;
 if(Core.signed(rm().points)<.2){S=JSON.parse(last);toast('Cet angle ne peut pas aller là.')}commit()});
// Appelé par l'application iPhone
window.onScan=j=>{try{const r=Core.fromScan(typeof j==='string'?JSON.parse(j):j,'Pièce '+(pr().rooms.length+1));pr().rooms.push(r);ri=pr().rooms.length-1;sel=0;tab='piece';commit();toast('Pièce scannée. Contrôle une ou deux cotes au mètre.')}catch(e){toast(e.message)}};
window.onNative=toast;
$('#aide').addEventListener('close',()=>{if(!S.settings.seen){S.settings.seen=true;store(JSON.stringify(S))}});
addEventListener('resize',()=>{if(tab==='piece'&&document.activeElement?.tagName!=='INPUT')render()});
const th=new MutationObserver(()=>tab==='vue'&&render());th.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
render();
if(!S.settings.seen)A.help();
}
