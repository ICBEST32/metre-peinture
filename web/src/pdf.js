// Devis PDF A4
function makePdf(pr,s,t,imgs,o={}){const site=o.site;const d=new LIB.jsPDF({unit:'mm',format:'a4'}),X=16,W=178;let y=18;
 const cl=v=>String(v??'').replace(/[\u202f\u00a0]/g,' ').replace(/[’‘]/g,"'").replace(/œ/g,'oe').replace(/–|—/g,'-'),eur=v=>cl(v.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2}))+' €',q=v=>cl(v.toLocaleString('fr-FR',{maximumFractionDigits:2}));
 const tx=(v,x,yy,o={})=>{d.setFont('helvetica',o.b?'bold':'normal');d.setFontSize(o.s||9.5);d.setTextColor(o.c||'#1b1e21');d.text(cl(v),x,yy,{align:o.a||'left'})};
 const para=(v,x,w,o={})=>{d.setFont('helvetica',o.b?'bold':'normal');d.setFontSize(o.s||9.5);for(const l of d.splitTextToSize(cl(v),w)){room(5);tx(l,x,y,o);y+=(o.s||9.5)*.45}};
 const room=h=>{if(y+h>280){d.addPage();y=18;return true}};
 const dt=v=>v?v.split('-').reverse().join('/'):'';
 tx(s.company||'Entreprise à compléter',X,y,{b:1,s:15});tx((site?'Fiche chantier ':'Devis ')+pr.number,X+W,y,{b:1,s:15,a:'right'});y+=6;const y0=y;
 para([s.address,s.phone,s.email,s.siret&&'SIRET '+s.siret,s.vatNo&&'TVA '+s.vatNo,s.insurance&&'Assurance décennale : '+s.insurance].filter(Boolean).join('\n'),X,95,{s:9,c:'#4a5056'});
 let yr=y0;for(const l of['Date : '+dt(pr.date),site?`Durée : ${q(Math.max(.5,Math.ceil(t.hours/3.5)/2))} jours`:`Validité : ${s.validity} jours`])tx(l,X+W,yr,{s:9,a:'right'}),yr+=4.3;
 y=Math.max(y,yr)+5;d.setFillColor('#eef0f1');const cs=d.setFontSize(9.5)&&d.splitTextToSize(cl([pr.client.name||'Client à compléter',pr.client.address,pr.client.contact].filter(Boolean).join('\n')),W-12);
 d.rect(X,y,W,cs.length*4.6+9,'F');tx('Client',X+5,y+5.5,{s:8,c:'#4a5056'});cs.forEach((l,i)=>tx(l,X+5,y+10+i*4.6,{b:!i}));y+=cs.length*4.6+16;
 tx('Chantier : '+pr.name,X,y,{b:1,s:11});y+=5;
 if(imgs.length){const n=Math.min(imgs.length,2),w=n===1?110:87,h=w*560/900;imgs.slice(0,2).forEach((u,i)=>d.addImage(u,'JPEG',X+i*(w+4),y,w,h));y+=h+7}
 const C=[X+112,X+124,X+150,X+W-2],head=()=>{d.setFillColor('#12382B');d.rect(X,y,W,7,'F');['Désignation'].forEach(v=>tx(v,X+2,y+4.8,{b:1,s:8.5,c:'#fff'}));(site?[['Qté',C[2]],['Unité',C[3]]]:[['Qté',C[0]],['Unité',C[1]],['PU HT',C[2]],['Total HT',C[3]]]).forEach(([v,x])=>tx(v,x,y+4.8,{b:1,s:8.5,c:'#fff',a:'right'}));y+=11.5};
 room(30);head();let cur=null;for(const l of t.lines){if(l.room!==cur){if(room(16))head();cur=l.room;tx(cur,X+2,y,{b:1});y+=5.5}
  d.setFont('helvetica','normal');d.setFontSize(9);const L=d.splitTextToSize(cl(l.label),94);if(room(L.length*4+3))head();L.forEach((v,i)=>tx(v,X+2,y+i*4,{s:9}));
  tx(q(l.qty),C[site?2:0],y,{s:9,a:'right'});tx(l.unit,C[site?3:1],y,{s:9,a:'right'});if(!site){tx(eur(l.pu),C[2],y,{s:9,a:'right'});tx(eur(l.total),C[3],y,{s:9,a:'right'})}
  y+=L.length*4;d.setDrawColor('#d9dcde');d.line(X,y-.9,X+W,y-.9);y+=3.2}
 const foot=()=>{const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);tx(`${site?'Fiche chantier':'Devis'} ${pr.number}, page ${i}/${n}`,X+W,291,{s:8,c:'#6a7076',a:'right'})}return d};
 if(site){room(20);y+=3;tx('Matériel à prévoir',X,y,{b:1,s:11});y+=6;for(const m of t.materials){room(7);d.setFillColor(m.color);d.setDrawColor('#9aa0a5');d.rect(X,y-3.4,5,4.4,'FD');tx(m.name,X+8,y);tx(m.rolls!=null?m.rolls+' rouleaux':q(Math.ceil(m.litres*10)/10)+' L  ('+m.pots+')',X+W-2,y,{a:'right'});y+=6}return foot()}
 room(40);y+=2;const row=(a,v,b)=>{tx(a,C[2]-14,y,{b,a:'right',s:b?12:9.5});tx(eur(v),C[3],y,{b,a:'right',s:b?12:9.5});y+=b?8:5.5};
 if(t.disc){row('Total brut HT',t.gross);row(`Remise ${q(+pr.discount)} %`,-t.disc)}row('Total HT',t.ht);row(`TVA ${q(+pr.vat)} %`,t.vat);y+=1;row('Total TTC',t.ttc,1);
 if(+pr.deposit>0){const a=Math.round(t.ttc*pr.deposit)/100;y-=1;row(`Acompte ${q(+pr.deposit)} % à la commande`,a);row('Solde à la fin des travaux',t.ttc-a)}
 y+=3;para([+pr.vat===0?'TVA non applicable, art. 293 B du CGI.':'',t.lines.some(l=>/^Peinture (murs|plafond)/.test(l.label))?'Teintes à valider sur nuancier physique avant commande.':'',s.terms].filter(Boolean).join('\n'),X,W,{s:8.5,c:'#4a5056'});
 y+=5;room(34);d.setDrawColor('#9aa0a5');d.rect(X+W-86,y,86,30);tx('Bon pour accord, date et signature du client',X+W-83,y+5,{s:8.5});
 if(o.sign){d.addImage(o.sign.img,'PNG',X+W-70,y+7,54,17);tx(`${o.sign.name?o.sign.name+', ':''}le ${dt(o.sign.date)}`,X+W-83,y+27.5,{s:8,c:'#4a5056'})}
 return foot()}
