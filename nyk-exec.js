// ===== สรุปสำหรับผู้บริหาร · ภาพมงคล · เมนูข้าง =====
(function(){
  const $=s=>document.querySelectorAll(s);
  const fmt=v=>nyk.fmt.format(v);
  const AUTHOR='นางสาวอภิญญา บำรุงสุข นักวิชาการคอมพิวเตอร์ปฏิบัติการ กลุ่มงานสุขภาพดิจิทัล สำนักงานสาธารณสุขจังหวัดนครนายก';
  const LOGO='moph-logo.png';
  const rows=id=>{const d=dash.data(id);return d.status==='ok'&&Array.isArray(d.data)?d.data:null;};
  const today=()=>{const d=new Date();const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};

  // ---------- ภาพมงคล (ซ่อน/แสดง จำค่าในเครื่อง) ----------
  let showG=true;try{showG=localStorage.getItem('nyk-ganesha')!=='0';}catch(e){}
  const applyG=()=>{$('#ganesha').forEach(e=>{e.hidden=!showG;});$('#ganesha-toggle .g-on').forEach(e=>{e.hidden=!showG;});$('#ganesha-toggle .g-off').forEach(e=>{e.hidden=showG;});};
  applyG();
  $('#ganesha-toggle').forEach(b=>b.addEventListener('click',()=>{showG=!showG;try{localStorage.setItem('nyk-ganesha',showG?'1':'0');}catch(e){}applyG();}));

  // ---------- โมเดลสรุปผู้บริหาร ----------
  function model(){
    const sm=rows('comp_summary'),k=rows('kpi'),al=rows('alerts'),ca=rows('comp_amphoe'),cp=rows('compliance'),st=rows('settings'),mo=rows('monthly');
    if(!sm||!k||!al||!ca||!cp||!mo||!sm[0]||!k[0])return null;
    const s=sm[0],kp=k[0],c=nykMon.cfg(st||[]),p=dash.params();
    const scope=[p.month?nyk.mLabel(p.month):'ทุกเดือนในระบบ',p.amphoe?'อ.'+p.amphoe:'ทุกอำเภอ',p.utype||'ทุกประเภทหน่วยบริการ',p.unit||''].filter(Boolean).join(' · ');
    const byA=d3.rollups(al,v=>v.length,r=>r.amphoe).sort((a,b)=>b[1]-a[1]);
    const none=cp.filter(r=>r.level===4),low=cp.filter(r=>r.level===3);
    const lowA=d3.rollups(low,v=>v.length,r=>r.amphoe).sort((a,b)=>b[1]-a[1]);
    const partial=(p.month?mo.filter(m=>m.month===p.month):mo).filter(m=>!m.full_month);
    const points=[
      `หน่วยบริการส่งข้อมูลเข้า HDC ${fmt(kp.units_sent)} จาก ${fmt(kp.units_total)} แห่ง (${kp.pct_sent}%) รวม ${fmt(kp.uploads)} ครั้ง`,
      `ส่งข้อมูลสม่ำเสมอตามเกณฑ์ (≥ ${s.target}% ของวันทำการ) ${fmt(s.good)} แห่ง (${s.good_pct}%) · ร้อยละวันทำการที่ส่งเฉลี่ย ${s.avg_pct}% จาก ${fmt(s.workdays)} วันทำการ`,
      al.length?`มีหน่วยบริการไม่ได้ส่งข้อมูลตั้งแต่ ${s.alert_days} วันขึ้นไป ${fmt(al.length)} แห่ง`+(byA.length?` มากที่สุดที่ อ.${byA[0][0]} (${byA[0][1]} แห่ง)`:''):`ไม่มีหน่วยบริการที่ขาดส่งข้อมูลเกิน ${s.alert_days} วัน`
    ];
    const when=`ภายใน ${c.deadline} วันทำการ นับจากวันที่ได้รับแจ้ง`;
    const recs=[];
    if(al.length)recs.push({found:`หน่วยบริการ ${al.length} แห่ง ไม่ได้ส่งข้อมูลเข้า HDC ตั้งแต่ ${s.alert_days} วันขึ้นไป (ข้อมูลถึง ${nyk.dLabel(s.period_to)})`,
      who:byA.map(([a,n])=>`สสอ.${a} (${n} แห่ง)`).join(', ')+' และหน่วยบริการตามรายชื่อ',todo:'ตรวจสอบสาเหตุ (ระบบ เครือข่าย ผู้รับผิดชอบ) และส่งข้อมูลเข้า HDC ให้เป็นปัจจุบัน',when,follow:c.owner});
    if(none.length)recs.push({found:`หน่วยบริการ ${none.length} แห่ง ไม่มีการส่งข้อมูลเลยในช่วงนี้: ${none.slice(0,6).map(r=>r.unit).join(', ')}${none.length>6?' …':''}`,
      who:Array.from(new Set(none.map(r=>'สสอ.'+r.amphoe))).join(', ')+' และหน่วยบริการดังกล่าว',todo:'ยืนยันสถานะการให้บริการ รหัสหน่วยบริการ และช่องทางการส่งข้อมูลเข้า HDC',when,follow:c.owner});
    if(low.length)recs.push({found:`หน่วยบริการ ${low.length} แห่ง ส่งข้อมูลน้อยกว่า 50% ของวันทำการ`,
      who:lowA.slice(0,4).map(([a,n])=>`สสอ.${a} (${n} แห่ง)`).join(', ')+(lowA.length>4?' และอำเภออื่น':''),todo:`กำหนดรอบส่งข้อมูลทุกวันทำการ และมอบหมายผู้รับผิดชอบสำรอง ให้ถึงเกณฑ์ ≥ ${s.target}%`,when:'ภายในเดือนถัดไป',follow:c.owner});
    if(partial.length)recs.push({found:`ข้อมูลในระบบยังไม่ครบเดือน: ${partial.map(m=>`${nyk.mShort(m.month)} (${nyk.dLabel(m.data_from)}–${nyk.dLabel(m.data_to)})`).join(', ')}`,
      who:'ผู้ดูแลระบบ กลุ่มงานสุขภาพดิจิทัล',todo:'ส่งออกรายงานผลการนำเข้าจาก HDC ให้ครบช่วงเดือน และนำเข้าระบบ',when,follow:'หัวหน้ากลุ่มงานสุขภาพดิจิทัล'});
    const amps=Array.from(d3.group(ca,r=>r.amphoe),([a,v])=>({amphoe:a,total:v[0].total,lv:[1,2,3,4].map(l=>(v.find(x=>x.level===l)||{n:0}).n)}));
    return {scope,s,kp,points,recs,amps,alerts:al.slice(0,10),alertTotal:al.length,made:today(),c};
  }

  // ---------- แสดงบนหน้า ----------
  const el=(tag,cls,txt,parent)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;if(parent)parent.appendChild(e);return e;};
  dash.draw('exec-body',root=>{
    root.replaceChildren();const m=model();
    if(!m){el('p','nyk-empty','กำลังเตรียมข้อมูล…',root);return;}
    const head=el('div','ex-head',null,root);const img=el('img',null,null,head);img.src=LOGO;img.alt='ตรากระทรวงสาธารณสุข';
    const ht=el('div',null,null,head);el('div','ex-org','สำนักงานสาธารณสุขจังหวัดนครนายก',ht);
    el('div','ex-title','สรุปผลการส่งข้อมูลเข้าระบบ HDC ของหน่วยบริการ จังหวัดนครนายก',ht);
    el('div','ex-sub',`ขอบเขต: ${m.scope} · ช่วงข้อมูล ${nyk.dLabel(m.s.period_from)} – ${nyk.dLabel(m.s.period_to)} · จัดทำ ${nyk.dLabel(m.made)}`,ht);
    el('h3','ex-h','ประเด็นสำคัญ',root);const ol=el('ol','ex-points',null,root);m.points.forEach(t=>el('li',null,t,ol));
    const kg=el('div','ex-kpis',null,root);
    [['ความครอบคลุมการส่ง',m.kp.pct_sent+'%',`${m.kp.units_sent}/${m.kp.units_total} แห่ง`,'#17694f'],['ส่งสม่ำเสมอ',fmt(m.s.good)+' แห่ง',`${m.s.good_pct}% ของหน่วย`,'#4f9a76'],
     ['ต้องติดตาม (ขาดส่ง ≥ '+m.s.alert_days+' วัน)',fmt(m.alertTotal)+' แห่ง','ประสานเฉพาะหน่วยที่เกี่ยวข้อง','#cf8a5e'],['ไม่ส่งเลย',fmt(m.s.none)+' แห่ง','ต้องยืนยันสถานะ','#c26466']]
      .forEach(([l,v,sub,col])=>{const b=el('div','ex-kpi',null,kg);b.style.borderTopColor=col;el('div','l',l,b);const vv=el('div','v',v,b);vv.style.color=col;el('div','s',sub,b);});
    el('h3','ex-h','ระดับความสม่ำเสมอรายอำเภอ',root);
    const leg=el('div','nyk-legend',null,root);[1,2,3,4].forEach(l=>{const s=el('span',null,nykMon.LV[l],leg);s.style.setProperty('--c',nykMon.COLOR[l]);});
    m.amps.forEach(a=>{const r=el('div','ex-bar',null,root);el('span','ex-bl','อ.'+a.amphoe,r);const t=el('div','ex-track',null,r);
      a.lv.forEach((n,i)=>{if(!n)return;const seg=el('div',null,String(n),t);seg.style.flex=n;seg.style.background=nykMon.COLOR[i+1];});el('span','ex-bn',a.total+' แห่ง',r);});
    el('h3','ex-h',`หน่วยบริการที่ต้องติดตาม (${fmt(m.alertTotal)} แห่ง${m.alertTotal>10?' แสดง 10 อันดับแรก':''})`,root);
    const tw=el('div','nyk-tablebox',null,root);const tb=el('table',null,null,tw);const th=tb.createTHead().insertRow();
    ['รหัสหน่วย','หน่วยบริการ','อำเภอ','ส่งล่าสุด','ไม่ได้ส่ง (วัน)'].forEach(h=>el('th',null,h,th));const bd=tb.createTBody();
    if(!m.alerts.length){const td=bd.insertRow().insertCell();td.colSpan=5;td.textContent='ไม่มี';}
    m.alerts.forEach(r=>{const tr=bd.insertRow();[nyk.code(r.code),r.unit,r.amphoe,r.last_upload?nyk.tLabel(r.last_upload):'ไม่พบการส่ง',r.gap_days==null?'—':fmt(r.gap_days)].forEach(v=>{tr.insertCell().textContent=v;});});
    el('h3','ex-h','ข้อเสนอต่อผู้บริหาร',root);
    const rw=el('div','nyk-tablebox',null,root);const rt=el('table','ex-recs',null,rw);const rh=rt.createTHead().insertRow();
    ['ตรวจสอบแล้วพบอะไร','ใครเกี่ยวข้อง','ต้องทำอะไร','ภายในเมื่อใด','ใครติดตามผล'].forEach(h=>el('th',null,h,rh));const rb=rt.createTBody();
    if(!m.recs.length){const td=rb.insertRow().insertCell();td.colSpan=5;td.textContent='ไม่มีประเด็นที่ต้องดำเนินการเพิ่มเติม';}
    m.recs.forEach(r=>{const tr=rb.insertRow();[r.found,r.who,r.todo,r.when,r.follow].forEach(v=>{tr.insertCell().textContent=v;});});
    el('p','ex-by','จัดทำโดย '+AUTHOR,root);
  });

  // ---------- เปิด/ปิด ----------
  $('#exec-open').forEach(b=>b.addEventListener('click',()=>{$('#exec').forEach(s=>{s.hidden=false;s.scrollIntoView({behavior:nyk.reduce?'auto':'smooth',block:'start'});});}));
  $('#exec-close').forEach(b=>b.addEventListener('click',()=>{$('#exec').forEach(s=>{s.hidden=true;});$('#header').forEach(h=>h.scrollIntoView({block:'start'}));}));

  // ---------- PDF A4 แนวตั้ง ----------
  const enc=new TextEncoder();
  function pdfFromJpegs(pages,W,H,pw,ph){
    const chunks=[];let off=0;const offs=[];const add=b=>{const u=typeof b==='string'?enc.encode(b):b;chunks.push(u);off+=u.length;};
    const obj=(n,body)=>{offs[n]=off;add(`${n} 0 obj\n`);body();add('\nendobj\n');};
    add('%PDF-1.4\n');const n=pages.length,kids=[];for(let i=0;i<n;i++)kids.push(`${3+i*3} 0 R`);
    obj(1,()=>add('<< /Type /Catalog /Pages 2 0 R >>'));obj(2,()=>add(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${n} >>`));
    pages.forEach((img,i)=>{const pn=3+i*3;const cs=`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
      obj(pn,()=>add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${pn+2} 0 R >> >> /Contents ${pn+1} 0 R >>`));
      obj(pn+1,()=>add(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
      obj(pn+2,()=>{add(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);add(img);add('\nendstream');});});
    const xref=off,count=3+n*3;let xr=`xref\n0 ${count}\n0000000000 65535 f \n`;for(let i=1;i<count;i++)xr+=String(offs[i]).padStart(10,'0')+' 00000 n \n';
    add(xr+`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);return new Blob(chunks);
  }
  const loadImg=src=>new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>res(null);i.src=src;});
  async function execPdf(m){
    const W=1240,H=1754,P=80,F='"TH SarabunPSK","TH Sarabun New","Sarabun","Leelawadee UI","Tahoma",sans-serif';
    const seg=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('th',{granularity:'word'}):null;
    const pages=[];let cv,g,y;
    const newPage=()=>{cv=document.createElement('canvas');cv.width=W;cv.height=H;g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,W,H);g.textBaseline='top';y=P;};
    const flush=async()=>{g.font=`22px ${F}`;g.fillStyle='#64748b';g.textAlign='right';g.fillText(`NYK Health Analytics · สสจ.นครนายก · หน้า ${pages.length+1}`,W-P,H-50);g.textAlign='left';
      const b=await new Promise(r=>cv.toBlob(r,'image/jpeg',0.92));pages.push(new Uint8Array(await b.arrayBuffer()));};
    const ensure=async h=>{if(y+h>H-90){await flush();newPage();}};
    const wrap=(t,w)=>{const parts=seg?Array.from(seg.segment(String(t)),s=>s.segment):String(t).split('');const lines=[];let cur='';
      for(const p of parts){if(g.measureText(cur+p).width>w&&cur){lines.push(cur);cur=p.trimStart();}else cur+=p;}if(cur)lines.push(cur);return lines;};
    const text=async(t,size,col,w,lh,bold,x)=>{g.font=`${bold?'bold ':''}${size}px ${F}`;g.fillStyle=col;const ls=wrap(t,w);for(const l of ls){await ensure(lh);g.font=`${bold?'bold ':''}${size}px ${F}`;g.fillStyle=col;g.fillText(l,x??P,y);y+=lh;}};
    newPage();
    g.fillStyle='#17694f';g.fillRect(0,0,W,190);const logo=await loadImg(LOGO);
    if(logo){g.fillStyle='#fff';g.beginPath();g.arc(P+60,95,62,0,Math.PI*2);g.fill();try{g.drawImage(logo,P+4,39,112,112);}catch(e){}}
    g.fillStyle='#cbe6db';g.font=`26px ${F}`;g.fillText('สำนักงานสาธารณสุขจังหวัดนครนายก',P+150,38);
    g.fillStyle='#fff';g.font=`bold 40px ${F}`;wrap('สรุปผลการส่งข้อมูลเข้าระบบ HDC ของหน่วยบริการ จังหวัดนครนายก',W-P*2-150).forEach((l,i)=>g.fillText(l,P+150,74+i*44));
    y=212;await text(`ขอบเขต: ${m.scope} · ช่วงข้อมูล ${nyk.dLabel(m.s.period_from)} – ${nyk.dLabel(m.s.period_to)} · จัดทำ ${nyk.dLabel(m.made)}`,26,'#587068',W-P*2,34);
    y+=10;await text('ประเด็นสำคัญ',34,'#124a3a',W-P*2,44,true);
    for(let i=0;i<m.points.length;i++){g.font=`bold 28px ${F}`;g.fillStyle='#17694f';g.fillText(`${i+1}.`,P,y);await text(m.points[i],28,'#1c2e28',W-P*2-40,38,false,P+40);y+=4;}
    y+=10;await ensure(150);const kw=(W-P*2-30)/4;
    [['ความครอบคลุมการส่ง',m.kp.pct_sent+'%','#17694f'],['ส่งสม่ำเสมอ',m.s.good+' แห่ง','#4f9a76'],['ต้องติดตาม',m.alertTotal+' แห่ง','#cf8a5e'],['ไม่ส่งเลย',m.s.none+' แห่ง','#c26466']].forEach(([l,v,c],i)=>{
      const x=P+i*(kw+10);g.fillStyle='#f1f7f4';g.fillRect(x,y,kw,130);g.fillStyle=c;g.fillRect(x,y,kw,8);
      g.fillStyle='#587068';g.font=`24px ${F}`;g.fillText(l,x+16,y+22);g.fillStyle=c;g.font=`bold 48px ${F}`;g.fillText(v,x+16,y+58);});
    y+=150;await text('ระดับความสม่ำเสมอรายอำเภอ',34,'#124a3a',W-P*2,44,true);
    let lx=P;g.font=`22px ${F}`;[1,2,3,4].forEach(l=>{g.fillStyle=nykMon.COLOR[l];g.fillRect(lx,y+6,18,18);g.fillStyle='#587068';g.fillText(nykMon.LV[l],lx+24,y);lx+=g.measureText(nykMon.LV[l]).width+60;});y+=38;
    for(const a of m.amps){await ensure(46);g.fillStyle='#1c2e28';g.font=`bold 26px ${F}`;g.fillText('อ.'+a.amphoe,P,y+4);const x0=P+190,tw=W-P*2-190-110;let x=x0;
      a.lv.forEach((n,i)=>{if(!n)return;const w=tw*n/a.total;g.fillStyle=nykMon.COLOR[i+1];g.fillRect(x,y,w-2,36);if(w>30){g.fillStyle='#fff';g.font=`bold 22px ${F}`;g.fillText(String(n),x+w/2-8,y+6);}x+=w;});
      g.fillStyle='#587068';g.font=`22px ${F}`;g.fillText(a.total+' แห่ง',x0+tw+12,y+6);y+=46;}
    y+=6;await text(`หน่วยบริการที่ต้องติดตาม (${m.alertTotal} แห่ง${m.alertTotal>10?' · 10 อันดับแรก':''})`,34,'#124a3a',W-P*2,44,true);
    const cols=[[0,130,'รหัสหน่วย'],[130,560,'หน่วยบริการ'],[690,180,'อำเภอ'],[870,190,'ไม่ได้ส่ง (วัน)']];
    const rowT=async(vals,head)=>{await ensure(40);if(head){g.fillStyle='#17694f';g.fillRect(P,y,W-P*2,40);}g.font=`${head?'bold ':''}23px ${F}`;g.fillStyle=head?'#fff':'#1c2e28';
      cols.forEach(([x,w],i)=>{let t=String(vals[i]);while(g.measureText(t).width>w-16&&t.length>2)t=t.slice(0,-2)+'…';g.fillText(t,P+x+8,y+8);});
      if(!head){g.strokeStyle='#d6e7df';g.beginPath();g.moveTo(P,y+40);g.lineTo(W-P,y+40);g.stroke();}y+=40;};
    await rowT(cols.map(c=>c[2]),true);
    if(!m.alerts.length)await rowT(['—','ไม่มี','',''],false);
    for(const r of m.alerts)await rowT([nyk.code(r.code),r.unit,r.amphoe,r.gap_days==null?'ไม่พบการส่ง':r.gap_days],false);
    y+=16;await text('ข้อเสนอต่อผู้บริหาร',34,'#124a3a',W-P*2,44,true);
    const L=[['ตรวจสอบแล้วพบ','found'],['ใครเกี่ยวข้อง','who'],['ต้องทำอะไร','todo'],['ภายในเมื่อใด','when'],['ใครติดตามผล','follow']];
    for(let i=0;i<m.recs.length;i++){const r=m.recs[i];await ensure(80);g.fillStyle='#e3f2ec';g.fillRect(P,y,W-P*2,36);g.fillStyle='#17694f';g.font=`bold 26px ${F}`;g.fillText(`ข้อ ${i+1}`,P+10,y+4);y+=42;
      for(const [lab,key] of L){await ensure(34);g.font=`bold 24px ${F}`;g.fillStyle='#17694f';g.fillText(lab,P+10,y);const yy=y;await text(r[key],24,'#1c2e28',W-P*2-230,32,false,P+220);if(y===yy)y+=32;}
      y+=8;}
    if(!m.recs.length)await text('ไม่มีประเด็นที่ต้องดำเนินการเพิ่มเติม',24,'#1c2e28',W-P*2,32);
    y+=14;await text('จัดทำโดย '+AUTHOR,22,'#64748b',W-P*2,30);
    await flush();return pdfFromJpegs(pages,W,H,595,842);
  }
  $('#exec-pdf').forEach(btn=>btn.addEventListener('click',async()=>{
    $('#exec-fail').forEach(e=>{e.hidden=true;});$('#exec-busy').forEach(e=>{e.hidden=false;});btn.disabled=true;
    try{const m=model();if(!m)throw new Error('nodata');const blob=await execPdf(m);const dl=await claude.use('downloads');
      const p=dash.params();await dl.save({filename:`NYK_HDC_สรุปผู้บริหาร_${p.month||'ทุกเดือน'}.pdf`,data:blob});}
    catch(e){$('#exec-fail').forEach(x=>{x.hidden=false;});}
    finally{$('#exec-busy').forEach(e=>{e.hidden=true;});btn.disabled=false;}
  }));

  // ---------- ไฮไลต์เมนูข้างตามส่วนที่กำลังดู ----------
  (function(){
    const links=Array.from($('.nyk-side-nav a'));if(!links.length||!('IntersectionObserver' in window))return;
    const mark=id=>links.forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+id));
    const ids=Array.from(new Set(links.map(a=>a.getAttribute('href').slice(1))));
    const io=new IntersectionObserver(es=>{const vis=es.filter(e=>e.isIntersecting).sort((a,b)=>a.boundingClientRect.top-b.boundingClientRect.top);if(vis.length)mark(vis[0].target.id);},
      {rootMargin:'-15% 0px -70% 0px',threshold:0});
    ids.forEach(id=>$('#'+id).forEach(e=>io.observe(e)));
    links.forEach(a=>a.addEventListener('click',ev=>{ev.preventDefault();const id=a.getAttribute('href').slice(1);const t=document.getElementById(id);if(t)t.scrollIntoView({behavior:nyk.reduce?'auto':'smooth',block:'start'});mark(id);}));
    mark('overview');
  })();
})();
