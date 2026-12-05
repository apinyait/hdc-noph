// ===== ปุ่มสถานะการนำเข้าข้อมูล และสรุปข้อมูลการส่งเข้า HDC รายอำเภอ =====
window.nykStatus={
  LIST:['นำเข้าสำเร็จ','รอนำเข้า','นำเข้าไม่สำเร็จ'],
  COLOR:{'นำเข้าสำเร็จ':'#4f9a76','รอนำเข้า':'#c9962e','นำเข้าไม่สำเร็จ':'#c26466'},
  ICON:{'นำเข้าสำเร็จ':'✓','รอนำเข้า':'⏳','นำเข้าไม่สำเร็จ':'✕'},
  color(s){return this.COLOR[s]||'#7b8794';}
};

dash.calc('status_sum',{inputs:['uploads'],title:'จำนวนรายการตามสถานะการนำเข้า',
 description:'จำนวนครั้งที่นำเข้า แยกตามสถานะ (นำเข้าสำเร็จ รอนำเข้า นำเข้าไม่สำเร็จ) และร้อยละ ตามตัวกรองเดือน อำเภอ ประเภท และหน่วยบริการ (ไม่ขึ้นกับตัวกรองสถานะ)',
 fn:(uploads)=>{
  const up=nykScope(uploads,dash.params(),{status:true});
  const g=d3.rollup(up,v=>({n:v.length,units:new Set(v.map(r=>r.unit)).size}),r=>r.status);
  const list=nykStatus.LIST.concat(Array.from(g.keys()).filter(s=>!nykStatus.LIST.includes(s)));
  return list.map(s=>{const x=g.get(s)||{n:0,units:0};return {status:s,uploads:x.n,units:x.units,pct:up.length?Math.round(x.n/up.length*1000)/10:0,total:up.length};});
 }});

dash.calc('amp_summary',{inputs:['uploads','units'],title:'สรุปการส่งข้อมูลเข้า HDC รายอำเภอ',
 description:'ต่ออำเภอ: จำนวนหน่วยบริการ หน่วยที่ส่งแล้ว ความครอบคลุม (%) จำนวนครั้งที่นำเข้า แยกสถานะ และเวลาส่งล่าสุด ตามตัวกรองเดือน ประเภท หน่วยบริการ และสถานะ (แสดงทุกอำเภอ)',
 fn:(uploads,units)=>{
  const p=dash.params();
  const us=nykScope(units,p,{amphoe:true,month:true,status:true});
  const up=nykScope(uploads,p,{amphoe:true});
  const amps=Array.from(new Set(units.map(u=>u.amphoe))).sort((a,b)=>a.localeCompare(b,'th'));
  return amps.map(a=>{
    const au=us.filter(u=>u.amphoe===a);const names=new Set(au.map(u=>u.unit));
    const rs=up.filter(r=>r.amphoe===a&&names.has(r.unit));
    const sent=new Set(rs.map(r=>r.unit)).size;
    const c=s=>rs.filter(r=>r.status===s).length;
    return {amphoe:a,units:au.length,units_sent:sent,pct_sent:au.length?Math.round(sent/au.length*1000)/10:0,
      uploads:rs.length,success:c('นำเข้าสำเร็จ'),pending:c('รอนำเข้า'),fail:c('นำเข้าไม่สำเร็จ'),
      last_upload:rs.map(r=>r.upload_at).sort().pop()||''};
  });
 }});

(function(){
  const P=()=>dash.params();const setP=o=>dash.setParams(o);
  const fmt=v=>nyk.fmt.format(v);
  const pick=s=>setP({status:P().status===s?'':s});
  const dot=s=>{const i=document.createElement('i');i.className='nyk-dot';i.style.setProperty('--c',nykStatus.color(s));return i;};

  // ปุ่มสถานะในแผงตัวกรอง
  dash.draw('f-status',el=>{
    const d=dash.data('status_sum');const rows=d.status==='ok'?d.data:[];const cur=P().status||'';
    const tot=rows.length?rows[0].total:0;
    const mk=(v,label,n)=>{const b=document.createElement('button');b.type='button';b.className=cur===v?'on':'';b.setAttribute('aria-pressed',String(cur===v));
      if(v)b.appendChild(dot(v));b.appendChild(document.createTextNode(label+(n==null?'':' ('+fmt(n)+')')));b.onclick=()=>setP({status:v});return b;};
    el.replaceChildren(mk('','ทุกสถานะ',tot),...rows.filter(r=>r.uploads||nykStatus.LIST.includes(r.status)).map(r=>mk(r.status,r.status,r.uploads)));
  });

  // ปุ่มสถานะขนาดใหญ่ในการ์ดสรุป
  dash.draw('s-status',el=>{
    const d=dash.data('status_sum');el.replaceChildren();
    if(d.status!=='ok'){const e=document.createElement('div');e.className='nyk-empty';e.textContent=d.status==='error'?'โหลดข้อมูลไม่สำเร็จ':'—';el.appendChild(e);return;}
    const cur=P().status||'';const tot=d.data.length?d.data[0].total:0;
    const card=(s,label,n,sub,color)=>{
      const b=document.createElement('button');b.type='button';b.className='nyk-stbtn'+(cur===s?' on':'');b.style.setProperty('--c',color);
      b.setAttribute('aria-pressed',String(cur===s));b.title=s?'แตะเพื่อกรองเฉพาะสถานะ "'+s+'" แตะซ้ำเพื่อยกเลิก':'แสดงทุกสถานะ';
      const t=document.createElement('span');t.className='t';t.textContent=(s?nykStatus.ICON[s]||'•':'Σ')+' '+label;
      const v=document.createElement('b');v.textContent=fmt(n);
      const sm=document.createElement('small');sm.textContent=sub;
      b.append(t,v,sm);b.onclick=()=>s?pick(s):setP({status:''});return b;};
    el.appendChild(card('','ทั้งหมด',tot,'ครั้งที่นำเข้าในช่วงที่เลือก','var(--navy)'));
    d.data.filter(r=>r.uploads||nykStatus.LIST.includes(r.status)).forEach(r=>
      el.appendChild(card(r.status,r.status,r.uploads,`${r.pct.toLocaleString('th-TH')}% · ${fmt(r.units)} หน่วยบริการ`,nykStatus.color(r.status))));
  });

  // ข้อความสรุป
  dash.draw('s-lead',el=>{
    const d=dash.data('status_sum'),a=dash.data('amp_summary');
    if(d.status!=='ok'||a.status!=='ok'||!d.data.length){el.textContent='—';return;}
    const by=Object.fromEntries(d.data.map(r=>[r.status,r]));const tot=d.data[0].total;
    const u=a.data.reduce((s,r)=>s+r.units,0),us=a.data.reduce((s,r)=>s+r.units_sent,0);
    const b=t=>{const x=document.createElement('b');x.textContent=t;return x;};
    const ok=by['นำเข้าสำเร็จ']||{uploads:0,pct:0},pe=by['รอนำเข้า']||{uploads:0,units:0},fa=by['นำเข้าไม่สำเร็จ']||{uploads:0};
    const parts=['หน่วยบริการ จ.นครนายก ส่งข้อมูลเข้า HDC แล้ว ',b(fmt(us)+'/'+fmt(u)),' หน่วย รวม ',b(fmt(tot)),' ครั้ง · นำเข้าสำเร็จ ',b(fmt(ok.uploads)+' ('+ok.pct.toLocaleString('th-TH')+'%)')];
    if(pe.uploads)parts.push(' · รอนำเข้า ',b(fmt(pe.uploads)),' ครั้ง จาก '+fmt(pe.units)+' หน่วย');
    if(fa.uploads)parts.push(' · นำเข้าไม่สำเร็จ ',b(fmt(fa.uploads)),' ครั้ง ควรประสานแก้ไข');
    if(P().status)parts.push(' · กำลังกรองสถานะ "'+P().status+'"');
    el.replaceChildren(...parts.map(x=>typeof x==='string'?document.createTextNode(x):x));
  });

  // ตารางสรุปรายอำเภอ
  dash.draw('t-amp',tb=>{
    const d=dash.data('amp_summary');tb.replaceChildren();const p=P();
    const msg=t=>{const td=tb.insertRow().insertCell();td.colSpan=9;td.className='nyk-empty';td.textContent=t;};
    if(d.status!=='ok')return msg(d.status==='error'?'โหลดข้อมูลไม่สำเร็จ':'—');
    const pill=(n,s)=>{const sp=document.createElement('span');sp.className='nyk-spill';sp.style.setProperty('--c',nykStatus.color(s));sp.textContent=fmt(n);return sp;};
    const row=(r,isTot)=>{
      const tr=tb.insertRow();if(isTot)tr.className='nyk-tot';else if(p.amphoe===r.amphoe)tr.classList.add('sel');
      const c=(t,n)=>{const td=tr.insertCell();if(t instanceof Node)td.appendChild(t);else td.textContent=t;if(n)td.className='n';return td;};
      c(isTot?'รวมทั้งจังหวัด':'อ.'+r.amphoe);c(fmt(r.units),1);c(fmt(r.units_sent),1);c(r.pct_sent.toLocaleString('th-TH')+'%',1);c(fmt(r.uploads),1);
      c(pill(r.success,'นำเข้าสำเร็จ'),1);c(r.pending?pill(r.pending,'รอนำเข้า'):'0',1);c(r.fail?pill(r.fail,'นำเข้าไม่สำเร็จ'):'0',1);c(nyk.tLabel(r.last_upload));
      if(!isTot)tr.onclick=()=>setP({amphoe:p.amphoe===r.amphoe?'':r.amphoe,unit:''});
    };
    d.data.forEach(r=>row(r,false));
    const s=k=>d.data.reduce((a,r)=>a+r[k],0);const U=s('units'),S=s('units_sent');
    row({units:U,units_sent:S,pct_sent:U?Math.round(S/U*1000)/10:0,uploads:s('uploads'),success:s('success'),pending:s('pending'),fail:s('fail'),
      last_upload:d.data.map(r=>r.last_upload).sort().pop()||''},true);
  });
})();
