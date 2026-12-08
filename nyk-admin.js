// ===== หน้าผู้ดูแลระบบ (ฉบับ GitHub Pages): นำเข้าไฟล์ ตั้งค่า แล้วดาวน์โหลดไฟล์ข้อมูลไปอัปโหลดขึ้น GitHub =====
(function(){
  const A={parsed:null,msg:'',ok:'',batches:null,dB:false,dS:false};
  const MAX_BYTES=5*1024*1024,MAX_ROWS=50000,START_DAY='2026-10-01';
  const $=s=>document.querySelectorAll(s);
  const fmt=v=>nyk.fmt.format(v);
  const showDirty=()=>{$('#dirty-note').forEach(e=>{e.hidden=!(A.dB||A.dS);});};
  const markDirty=on=>{A.dB=on;showDirty();};const markSet=on=>{A.dS=on;showDirty();};
  window.addEventListener('beforeunload',ev=>{if(A.dB||A.dS){ev.preventDefault();ev.returnValue='';}});

  const download=async(name,obj)=>{const dl=await claude.use('downloads');
    await dl.save({filename:name,data:new Blob([JSON.stringify(obj,null,1)],{type:'application/json'})});};

  // ---------- อ่านไฟล์ ----------
  function decode(buf){try{return new TextDecoder('utf-8',{fatal:true}).decode(buf);}catch(e){return new TextDecoder('windows-874').decode(buf);}}
  function parseCSV(text){
    text=text.replace(/^﻿/,'');const first=text.split(/\r?\n/)[0]||'';
    const dl=[',','\t',';'].sort((a,b)=>first.split(b).length-first.split(a).length)[0];
    const rows=[];let row=[],f='',q=false;
    for(let i=0;i<text.length;i++){const c=text[i];
      if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
      else if(c==='"')q=true;else if(c===dl){row.push(f);f='';}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f='';}
      else f+=c;}
    if(f!==''||row.length){row.push(f);rows.push(row);}
    return rows.filter(r=>r.some(v=>String(v).trim()!==''));
  }
  async function unzip(buf){
    const dv=new DataView(buf);let e=buf.byteLength-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;
    if(e<0)throw new Error('ไม่ใช่ไฟล์ xlsx');
    const n=dv.getUint16(e+10,true);let p=dv.getUint32(e+16,true);const out={};
    for(let i=0;i<n;i++){const meth=dv.getUint16(p+10,true),cs=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),el=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true);
      const name=new TextDecoder().decode(new Uint8Array(buf,p+46,nl));
      out[name]=async()=>{const ln=dv.getUint16(lo+26,true),le=dv.getUint16(lo+28,true);const data=new Uint8Array(buf,lo+30+ln+le,cs);
        if(meth===0)return new TextDecoder().decode(data);
        const s=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return await new Response(s).text();};
      p+=46+nl+el+cl;}
    return out;
  }
  async function parseXLSX(buf){
    const z=await unzip(buf);const X=s=>new DOMParser().parseFromString(s,'application/xml');
    const ss=z['xl/sharedStrings.xml']?Array.from(X(await z['xl/sharedStrings.xml']()).getElementsByTagName('si')).map(si=>Array.from(si.getElementsByTagName('t')).map(t=>t.textContent).join('')):[];
    const sheet=Object.keys(z).filter(k=>/^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a,b)=>parseInt(a.match(/\d+/))-parseInt(b.match(/\d+/)))[0];
    if(!sheet)throw new Error('ไม่พบแผ่นงานในไฟล์');
    const doc=X(await z[sheet]());const rows=[];
    for(const r of Array.from(doc.getElementsByTagName('row'))){const arr=[];
      for(const c of Array.from(r.getElementsByTagName('c'))){const ref=c.getAttribute('r')||'';const col=ref.replace(/\d+/g,'').split('').reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1;
        const t=c.getAttribute('t');const v=c.getElementsByTagName('v')[0];let val='';
        if(t==='s')val=ss[+(v&&v.textContent)]||'';else if(t==='inlineStr')val=Array.from(c.getElementsByTagName('t')).map(x=>x.textContent).join('');else val=v?v.textContent:'';
        arr[col<0?arr.length:col]=val;}
      rows.push(Array.from(arr,v=>v??''));}
    return rows.filter(r=>r.some(v=>String(v).trim()!==''));
  }
  function parseDate(v){
    v=String(v||'').trim();if(!v)return null;
    if(/^\d+(\.\d+)?$/.test(v)&&+v>20000&&+v<80000){const d=new Date(Math.round((+v-25569)*86400000));return d.toISOString().slice(0,16).replace('T',' ');}
    let m=v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:[ T,]+(\d{1,2})[:.](\d{2}))?/);
    if(m){let y=+m[3];if(y<100)y+=2500;if(y>2400)y-=543;const p=n=>String(n).padStart(2,'0');return `${y}-${p(m[2])}-${p(m[1])} ${p(m[4]||0)}:${p(m[5]||0)}`;}
    m=v.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
    if(m){let y=+m[1];if(y>2400)y-=543;return `${y}-${m[2]}-${m[3]} ${m[4]||'00'}:${m[5]||'00'}`;}
    return null;
  }
  function build(table,fileName){
    const units=dash.data('units').data||[];
    const byName=new Map(units.map(u=>[nyk.normName(u.unit),u]));const byCode=new Map(units.map(u=>[u.code,u]));
    const hi=table.findIndex(r=>r.some(c=>/หน่วย|hospcode|รหัส/i.test(c))&&r.some(c=>/วัน|date|เวลา/i.test(c)));
    if(hi<0)throw new Error('ไม่พบหัวคอลัมน์ "หน่วยงาน" และ "วันที่อัพโหลด"');
    const H=table[hi].map(c=>String(c).trim());const ci=re=>H.findIndex(h=>re.test(h));
    const cCode=ci(/hospcode|รหัสหน่วย|^รหัส/i),cName=ci(/หน่วยงาน|หน่วยบริการ|ชื่อหน่วย|^hosname/i),cDate=ci(/วันที่|date|เวลา/i),cStat=ci(/สถานะ|status/i);
    if(cDate<0||(cName<0&&cCode<0))throw new Error('ต้องมีคอลัมน์วันที่อัพโหลด และ หน่วยงาน หรือ รหัสหน่วยบริการ');
    if(table.length>MAX_ROWS)throw new Error('ไฟล์มีมากกว่า '+MAX_ROWS.toLocaleString()+' แถว กรุณาแบ่งไฟล์ทีละเดือน');
    const rows=[],unknown=new Map();let bad=0,outRange=0;
    const maxDay=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
    for(const r of table.slice(hi+1)){
      const at=parseDate(r[cDate]);if(!at){bad++;continue;}
      if(at.slice(0,10)<START_DAY||at.slice(0,10)>maxDay){outRange++;continue;}
      let u=null;const code=cCode>=0?String(r[cCode]||'').trim().padStart(5,'0'):'';
      if(code&&byCode.has(code))u=byCode.get(code);
      const raw=cName>=0?String(r[cName]||'').trim():'';
      if(!u&&raw)u=byName.get(nyk.normName(raw));
      const st=cStat>=0?String(r[cStat]||'').replace(/\s+/g,'').trim():'';
      if(u)rows.push([u.code,at,st||'ไม่ระบุ']);
      else{const nm=(raw||code||'ไม่ทราบหน่วย').slice(0,120);unknown.set(nm,(unknown.get(nm)||0)+1);rows.push(['',at,st||'ไม่ระบุ',nm]);}
    }
    if(!rows.length)throw new Error('ไม่พบแถวข้อมูลที่อ่านวันที่ได้');
    const ats=rows.map(r=>r[1]).sort();
    return {file:String(fileName).slice(0,120),rows,bad,outRange,unknown:[...unknown],from:ats[0],to:ats[ats.length-1],status:d3.rollups(rows,v=>v.length,r=>r[2])};
  }

  $('#admin-file').forEach(inp=>inp.addEventListener('change',async()=>{
    const f=inp.files&&inp.files[0];A.parsed=null;A.msg='';A.ok='';
    if(f){try{
      if(/\.pdf$/i.test(f.name))throw new Error('ไฟล์ PDF อ่านในหน้าเว็บไม่ได้ กรุณาส่งออกจากระบบเป็น Excel หรือ CSV');
      if(!/\.(csv|xlsx|txt)$/i.test(f.name))throw new Error('รับเฉพาะไฟล์ .xlsx .csv หรือ .txt');
      if(f.size>MAX_BYTES)throw new Error('ไฟล์ใหญ่เกิน 5 MB กรุณาแบ่งไฟล์ทีละเดือน');
      if(!f.size)throw new Error('ไฟล์ว่าง');
      const buf=await f.arrayBuffer();
      const table=/\.xlsx$/i.test(f.name)?await parseXLSX(buf):parseCSV(decode(buf));
      A.parsed=build(table,f.name);
    }catch(e){A.msg=(e&&e.message)||'อ่านไฟล์ไม่สำเร็จ';}}
    dash.draw('admin-preview');
  }));

  const cur=()=>{const d=dash.data('batches');return d.status==='ok'?d.data:[];};
  const api=(a,b)=>{if(!window.nykApi)throw new Error('ยังไม่ได้เข้าสู่ระบบ');return nykApi(a,b);};
  // ---------- เทียบกับข้อมูลเดิม: ใหม่ / อัปเดตสถานะ / ซ้ำ (หลักเดียวกับเซิร์ฟเวอร์) ----------
  function existing(){
    const units=dash.data('units').data||[];const codeOf=new Map(units.map(u=>[u.unit,u.code]));
    const list=[];const seed=dash.data('seed').data||[];
    if(seed.length)list.push({t:'',rows:seed.map(r=>codeOf.has(r.unit)?[codeOf.get(r.unit),r.upload_at,r.status]:['',r.upload_at,r.status,r.unit])});
    (dash.data('batches').data||[]).forEach(b=>{let rows=b.rows;if(typeof rows==='string'){try{rows=JSON.parse(rows);}catch(e){rows=[];}}list.push({t:String(b.imported_at||''),rows:rows||[]});});
    list.sort((a,b)=>a.t.localeCompare(b.t));
    const idx=new Map();let last='';
    list.forEach(b=>{const m=new Map();b.rows.forEach(r=>{const k=JSON.stringify([r[0],r[1],r[0]?'':(r[3]||'')]);if(!m.has(k))m.set(k,[]);m.get(k).push(r[2]);if(r[1]>last)last=r[1];});
      for(const [k,sts] of m){const o=idx.get(k);idx.set(k,{n:Math.max(o?o.n:0,sts.length),sts});}});
    return {idx,last};
  }
  function diff(rows){
    const ex=existing();const g=new Map();
    rows.forEach(r=>{const k=JSON.stringify([r[0],r[1],r[0]?'':(r[3]||'')]);if(!g.has(k))g.set(k,[]);g.get(k).push(r);});
    let added=0,updated=0,dup=0;const changes={};
    for(const [k,grp] of g){const o=ex.idx.get(k),sts=grp.map(r=>r[2]);
      if(!o){added+=grp.length;continue;}
      const extra=Math.max(0,grp.length-o.n);const changed=sts.join('|')!==o.sts.slice(0,sts.length).join('|');
      if(extra||changed){added+=extra;const u=grp.length-extra;if(changed){updated+=u;const key=o.sts[o.sts.length-1]+' → '+sts[sts.length-1];changes[key]=(changes[key]||0)+u;}else dup+=u;}
      else dup+=grp.length;}
    return {added,updated,dup,changes,last:ex.last};
  }
  // ความต่อเนื่องของช่วงเวลา: ไฟล์ใหม่ต่อจากข้อมูลเดิมหรือไม่
  function continuity(pz,d){
    if(!d.last)return {ok:true,text:'ยังไม่มีข้อมูลเดิม'};
    const lastDay=d.last.slice(0,10),from=pz.from.slice(0,10),to=pz.to.slice(0,10);
    const next=new Date(Date.parse(lastDay+'T00:00:00Z')+86400000).toISOString().slice(0,10);
    if(to<=lastDay&&!d.added)return {ok:true,text:`ไฟล์นี้อยู่ในช่วงข้อมูลเดิม (ถึง ${nyk.tLabel(d.last)}) ใช้อัปเดตสถานะ`};
    if(from<=next)return {ok:true,text:`ต่อเนื่องจากข้อมูลเดิม: เดิมถึง ${nyk.tLabel(d.last)} → ใหม่ถึง ${nyk.tLabel(pz.to)}`};
    const gapTo=new Date(Date.parse(from+'T00:00:00Z')-86400000).toISOString().slice(0,10);
    return {ok:false,text:`มีช่วงว่าง ${nyk.dLabel(next)} – ${nyk.dLabel(gapTo)} ระหว่างข้อมูลเดิม (ถึง ${nyk.tLabel(d.last)}) กับไฟล์นี้ (เริ่ม ${nyk.tLabel(pz.from)}) · ควรส่งออกรายงานจาก HDC ให้ครอบคลุมช่วงนี้ หรือเลือกช่วงวันที่เริ่มจาก ${nyk.dLabel(next)}`};
  }

  async function addBatch(btn){
    const pz=A.parsed;if(!pz||A.busy)return;A.busy=true;A.msg='';if(btn){btn.disabled=true;btn.textContent='กำลังบันทึก…';}
    try{
      const j=await api('importBatch',{file:pz.file,rows:pz.rows});
      A.ok=j.n?`อัปเดตข้อมูลจากไฟล์ ${pz.file} แล้ว: เพิ่มใหม่ ${fmt(j.added)} แถว · อัปเดตสถานะ ${fmt(j.updated)} แถว · ข้ามรายการซ้ำ ${fmt(j.dup)} แถว · แดชบอร์ดแสดงข้อมูลล่าสุดทันที`
        :`ไฟล์ ${pz.file}: ${j.message||'ไม่มีข้อมูลใหม่'} (ข้าม ${fmt(j.dup)} แถว)`;A.parsed=null;
      $('#admin-file').forEach(i=>{i.value='';});await dash.reload();
    }catch(e){A.msg='บันทึกไม่สำเร็จ: '+e.message;}
    A.busy=false;dash.draw('admin-preview');
  }

  dash.draw('admin-preview',el=>{
    el.replaceChildren();const mk=(tag,cls,t)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(t!=null)e.textContent=t;el.appendChild(e);return e;};
    if(A.msg)mk('p','nyk-adm bad',A.msg);
    if(A.ok)mk('p','nyk-adm good',A.ok);
    const pz=A.parsed;if(!pz)return;
    const box=mk('div','nyk-adm-box');const line=t=>{const p=document.createElement('p');p.textContent=t;box.appendChild(p);};
    line(`ไฟล์: ${pz.file} · อ่านได้ ${fmt(pz.rows.length)} แถว · ช่วง ${nyk.tLabel(pz.from)} – ${nyk.tLabel(pz.to)}`);
    line('สถานะในไฟล์: '+pz.status.map(([s,n])=>`${s} ${fmt(n)}`).join(' · '));
    const d=diff(pz.rows),cont=continuity(pz,d);
    const sum=document.createElement('div');sum.className='nyk-diff';box.appendChild(sum);
    const chip=(cls,t)=>{const x=document.createElement('span');x.className='nyk-dchip '+cls;x.textContent=t;sum.appendChild(x);};
    chip('new',`➕ ใหม่ ${fmt(d.added)} แถว`);
    chip('upd',`🔄 อัปเดตสถานะ ${fmt(d.updated)} แถว`+(Object.keys(d.changes).length?' ('+Object.entries(d.changes).map(([k,n])=>`${k} ${fmt(n)}`).join(', ')+')':''));
    chip('dup',`⏭ ซ้ำกับข้อมูลเดิม ${fmt(d.dup)} แถว (ไม่บันทึกซ้ำ)`);
    const cp=document.createElement('p');cp.className='nyk-adm '+(cont.ok?'good':'bad');cp.textContent=(cont.ok?'✓ ':'⚠ ')+cont.text;box.appendChild(cp);
    pz.nothing=!d.added&&!d.updated;
    if(pz.bad)line(`ข้ามแถวที่อ่านวันที่ไม่ได้ ${fmt(pz.bad)} แถว`);
    if(pz.outRange)line(`ข้ามแถวที่วันที่อยู่นอกช่วงที่ระบบติดตาม (ก่อน 1 ต.ค. 2569 หรือเป็นวันในอนาคต) ${fmt(pz.outRange)} แถว`);
    if(pz.unknown.length)line(`ไม่พบในรายชื่อหน่วยบริการ ${pz.unknown.length} ชื่อ (จะแสดงอำเภอ "ไม่ระบุ"): `+pz.unknown.slice(0,8).map(([n,c])=>`${n} (${c})`).join(', ')+(pz.unknown.length>8?' …':''));
    const b=document.createElement('button');b.type='button';b.className='nyk-btn';
    if(pz.nothing){b.textContent='ไม่มีข้อมูลใหม่ให้บันทึก';b.disabled=true;}else{b.textContent='💾 อัปเดตข้อมูลเข้า Google Sheets';b.onclick=()=>addBatch(b);}box.appendChild(b);
    const c=document.createElement('button');c.type='button';c.className='nyk-btn ghost';c.textContent='ยกเลิก';c.onclick=()=>{A.parsed=null;$('#admin-file').forEach(i=>{i.value='';});dash.draw('admin-preview');};box.appendChild(c);
  });

  dash.draw('admin-batches',tb=>{
    tb.replaceChildren();const d=dash.data('batches');
    if(d.status!=='ok'){const td=tb.insertRow().insertCell();td.colSpan=5;td.textContent='—';return;}
    const g=d3.groups(cur(),r=>r.batch||r.id).map(([id,docs])=>({id,docs,f:docs[0]})).sort((a,b)=>String(b.f.imported_at).localeCompare(String(a.f.imported_at)));
    if(!g.length){const td=tb.insertRow().insertCell();td.colSpan=5;td.textContent='ยังไม่มีไฟล์';return;}
    g.forEach(b=>{const tr=tb.insertRow();const c=(t,n)=>{const td=tr.insertCell();td.textContent=t;if(n)td.className='n';};
      c(b.f.file);c(fmt(b.docs.reduce((s,x)=>s+(x.n||(x.rows||[]).length),0)),1);c(`${nyk.tLabel(b.f.from)} – ${nyk.tLabel(b.f.to)}`);
      const ia=b.f.imported_at?new Date(b.f.imported_at):null;c(ia&&!isNaN(ia)?ia.toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'}):'—');
      const td=tr.insertCell();if(!window.nykRole||nykRole()!=='admin')return;const del=document.createElement('button');del.type='button';del.className='nyk-btn ghost';del.textContent='ลบ';
      let armed=false;del.onclick=async()=>{if(!armed){armed=true;del.textContent='ยืนยันลบ';return;}
        del.disabled=true;del.textContent='กำลังลบ…';
        try{await api('deleteBatch',{batch:b.id});A.ok=`ลบไฟล์ ${b.f.file} ออกจาก Google Sheets แล้ว`;A.msg='';await dash.reload();}
        catch(e){A.msg='ลบไม่สำเร็จ: '+e.message;del.disabled=false;del.textContent='ลบ';}dash.draw('admin-preview');};
      td.appendChild(del);});
  });

  // ผลหลังรวมข้อมูล (คำนวณจากชุดข้อมูลปัจจุบันในหน้านี้)
  dash.draw('admin-result',el=>{
    const k=dash.data('kpi'),l=dash.data('latest');
    if(k.status!=='ok'||l.status!=='ok'){el.textContent='—';return;}
    const r=k.data[0],lt=l.data[0];const pend=(dash.data('uploads').data||[]).filter(x=>x.status==='รอนำเข้า').length;
    el.textContent=`ผลหลังรวมทุกไฟล์: ${fmt(r.uploads)} รายการ · หน่วยที่ส่งแล้ว ${fmt(r.units_sent)}/${fmt(r.units_total)} · นำเข้าสำเร็จ ${r.success_pct}% · รอนำเข้า ${fmt(pend)} · ข้อมูล ${nyk.dLabel(lt.first_date)} – ${nyk.dLabel(lt.last_date)}`;
  });

  // สำรองข้อมูล: ดาวน์โหลดสำเนาจาก Google Sheets เป็นไฟล์ (ใช้เป็นไฟล์สำรองบน GitHub ได้)
  $('#dl-batches').forEach(b=>b.addEventListener('click',async()=>{
    const st=dash.data('settings').data||[];const s0=Object.assign({},st[0]||{});delete s0.id;
    await download('batches.json',cur());await download('settings.json',s0);
    const u=dash.data('units').data||[];const csv='code,unit,unit_type,tambon,amphoe\n'+u.map(x=>[x.code,x.unit,x.unit_type,x.tambon,x.amphoe].join(',')).join('\n')+'\n';
    const dl=await claude.use('downloads');await dl.save({filename:'units.csv',data:new Blob([csv],{type:'text/csv'})});
    if(window.nykLog)nykLog('ดาวน์โหลดสำรองข้อมูล',`${cur().length} ไฟล์ · ${u.length} หน่วยบริการ`);
    A.ok='ดาวน์โหลดสำรองแล้ว: batches.json · settings.json · units.csv (อัปโหลดขึ้น GitHub เพื่อเป็นไฟล์สำรองเมื่อ Google ขัดข้อง)';dash.draw('admin-preview');}));

  // ย้ายข้อมูลตั้งต้นจากไฟล์บน GitHub เข้า Google Sheets (ครั้งแรกครั้งเดียว)
  const showMigrate=()=>{const src=window.nykSource||{};const need=src.api&&src.src!=='google'&&window.nykRole&&nykRole()==='admin';
    $('#admin-migrate').forEach(e=>{e.hidden=!need;});$('#migrate-err').forEach(e=>{e.textContent=src.err?('สาเหตุ: '+src.err):'';});};
  dash.onData(showMigrate);document.addEventListener('nyk-login',showMigrate);
  $('#migrate-btn').forEach(btn=>btn.addEventListener('click',async()=>{
    const m=$('#migrate-msg')[0];m.hidden=true;btn.disabled=true;btn.textContent='กำลังย้ายข้อมูล…';
    try{
      const get=async(p,t)=>{const r=await fetch(p,{cache:'no-store'});if(!r.ok)throw new Error('อ่าน '+p+' ไม่ได้');return t==='csv'?r.text():r.json();};
      const csv=t=>{const L=t.replace(/^\uFEFF/,'').trim().split(/\r?\n/);const H=L[0].split(',');return L.slice(1).map(l=>{const v=l.split(',');return Object.fromEntries(H.map((h,i)=>[h,v[i]||'']));});};
      const [seedT,unitT,batches,settings]=await Promise.all([get('seed.csv','csv'),get('units.csv','csv'),get('batches.json'),get('settings.json')]);
      const units=csv(unitT);const codeOf=new Map(units.map(u=>[u.unit,u.code]));
      const seedRows=csv(seedT).map(r=>codeOf.has(r.unit)?[codeOf.get(r.unit),r.upload_at,r.status]:['',r.upload_at,r.status,r.unit]);
      const all=[{batch:'seed',file:'ไฟล์ตั้งต้น (PDF ณ 3 ธ.ค. 2569)',imported_at:'2026-12-03T03:21:00.000Z',rows:seedRows}].concat(batches);
      const j=await api('migrate',{units,settings,batches:all});
      m.className='nyk-adm good';m.textContent=`ย้ายข้อมูลแล้ว: หน่วยบริการ ${fmt(j.units)} หน่วย · ${fmt(j.rows)} แถว · ต่อจากนี้ข้อมูลทั้งหมดอยู่ใน Google Sheets`;m.hidden=false;
      await dash.reload();
    }catch(e){m.className='nyk-adm bad';m.textContent='ย้ายข้อมูลไม่สำเร็จ: '+e.message;m.hidden=false;}
    btn.disabled=false;btn.textContent='ย้ายข้อมูลตั้งต้นเข้า Google Sheets';
  }));

  // ---------- ตั้งค่าเกณฑ์ ----------
  const toThai=s=>{const [y,m,d]=s.split('-');return `${+d}/${+m}/${+y+543}`;};
  let filled=false;
  dash.onData(()=>{
    if(filled)return;const s=dash.data('settings');if(s.status!=='ok')return;const c=nykMon.cfg(s.data);filled=true;
    $('#set-target').forEach(e=>{e.value=c.target;});$('#set-alert').forEach(e=>{e.value=c.alert;});
    $('#set-deadline').forEach(e=>{e.value=c.deadline;});$('#set-owner').forEach(e=>{e.value=c.owner;});
    $('#set-hol').forEach(e=>{e.value=c.holidays.map(toThai).join(', ');});
  });
  ['set-target','set-alert','set-deadline','set-owner'].forEach(id=>$('#'+id).forEach(e=>e.addEventListener('input',()=>markSet(true))));
  $('[data-draw="hol-cal"]').forEach(e=>e.addEventListener('click',ev=>{if(ev.target.closest('.hc-day,.hc-x,.nyk-btn:not(.hc-nav)'))markSet(true);}));
  $('[data-draw="hol-cal"]').forEach(e=>e.addEventListener('change',()=>markSet(true)));
  const parseD=v=>{v=v.trim();let m=v.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
    if(m){let y=+m[3];if(y>2400)y-=543;return `${y}-${String(m[2]).padStart(2,'0')}-${String(m[1]).padStart(2,'0')}`;}
    m=v.match(/^(\d{4})-(\d{2})-(\d{2})$/);if(m){let y=+m[1];if(y>2400)y-=543;return `${y}-${m[2]}-${m[3]}`;}return null;};
  $('#set-save').forEach(btn=>btn.addEventListener('click',()=>{
    // ปฏิทินวันหยุดเขียนค่าลง #set-hol ก่อน (ตัวจับคลิกแบบ capture ใน nyk-holcal.js)
    setTimeout(async()=>{
      $('#set-ok').forEach(e=>{e.hidden=true;});$('#set-bad').forEach(e=>{e.hidden=true;});
      try{
        const t=+(($('#set-target')[0]||{}).value),a=+(($('#set-alert')[0]||{}).value);
        const raw=(($('#set-hol')[0]||{}).value||'').split(/[\n,]+/).map(s=>s.trim()).filter(Boolean);
        const dl=+(($('#set-deadline')[0]||{}).value||7),ow=String((($('#set-owner')[0]||{}).value)||'').trim().slice(0,120);
        const hol=raw.map(parseD);if(!(t>=1&&t<=100)||!(a>=1&&a<=90)||!(dl>=1&&dl<=60)||!ow||hol.some(h=>!h))throw new Error('bad');
        const list=Array.from(new Set(hol)).sort();
        const obj={alert_days:a,deadline_days:dl,target_pct:t,owner:ow,holidays:list,holiday_names:window.nykHolNames?nykHolNames(list):{},updated_at:new Date().toISOString()};
        btn.disabled=true;
        try{await api('saveSettings',{settings:obj});}catch(err){btn.disabled=false;$('#set-bad').forEach(x=>{x.textContent='บันทึกไม่สำเร็จ: '+err.message;x.hidden=false;});return;}
        btn.disabled=false;await dash.reload();
        $('#set-ok').forEach(e=>{e.hidden=false;});markSet(false);
      }catch(e){$('#set-bad').forEach(x=>{x.textContent='ค่าที่กรอกไม่ถูกต้อง ตรวจเกณฑ์ (1–100) วันแจ้งเตือน (1–90) กำหนดดำเนินการ (1–60) และผู้ติดตามผล';x.hidden=false;});}
    },0);
  }));
})();
