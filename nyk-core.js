// ===== ตัวช่วยกลาง: วันที่ไทย สี และการจัดรูปแบบ =====
(function(){
  const TM=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  const nyk=window.nyk={
    TM,
    mLabel(m){const [y,mm]=m.split('-');return TM[+mm-1]+' '+(+y+543);},
    mShort(m){const [y,mm]=m.split('-');return TM[+mm-1]+' '+String(+y+543).slice(2);},
    dLabel(d){if(!d)return '—';const [y,m,dd]=d.split('-');return (+dd)+' '+TM[+m-1]+' '+String(+y+543).slice(2);},
    tLabel(t){if(!t)return '—';const [d,hm]=t.split(' ');return nyk.dLabel(d)+' '+(hm||'')+' น.';},
    code(c){return /^\d{5}$/.test(c||'')?c:'—';},
    fmt:new Intl.NumberFormat('th-TH'),
    mColor(m,months){const i=months.indexOf(m),n=months.length;if(i<0)return '#3a9a78';
      if(n<=3){const pal=['#9fd6c0','#3a9a78','#17694f'].slice(3-n);return pal[i];}
      return d3.interpolateRgb('#bfe5d5','#17694f')(i/(n-1));},
    reduce:!window.matchMedia||window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    normName(s){
      s=String(s||'').replace(/[\s​ ]+/g,'').replace(/ํา/g,'ำ');
      s=s.replace(/^โรงพยาบาลส่งเสริมสุขภาพตำบล/,'รพ.สต.').replace(/^รพสต\.?/,'รพ.สต.');
      const pre=s.startsWith('รพ.สต.')?'รพ.สต.':(s.startsWith('สถานีอนามัย')?'สถานีอนามัย':'');
      if(pre){let rest=s.slice(pre.length);rest=rest.replace(/(ตำบล|ต\.).*$/,'');s=pre+rest;}
      return s;
    },
    tip(box){let t=box.querySelector('.nyk-tip');if(!t){t=document.createElement('div');t.className='nyk-tip';t.hidden=true;box.appendChild(t);}
      return {show(ev,txt){t.textContent=txt;t.hidden=false;const r=box.getBoundingClientRect();let x=ev.clientX-r.left+12,y=ev.clientY-r.top-34;
        x=Math.min(x,r.width-t.offsetWidth-4);t.style.left=Math.max(0,x)+'px';t.style.top=Math.max(0,y)+'px';},hide(){t.hidden=true;}};}
  };
})();

// ===== การคำนวณหลัก =====
function nykScope(rows,p,skip){
  skip=skip||{};
  return rows.filter(r=>(skip.amphoe||!p.amphoe||r.amphoe===p.amphoe)&&(!p.utype||r.unit_type===p.utype)&&(!p.unit||r.unit===p.unit)&&(skip.month||!p.month||r.month===undefined||r.month===p.month)&&(skip.status||!p.status||r.status===undefined||r.status===p.status));
}
window.nykScope=nykScope;

// รวมไฟล์ตั้งต้นกับไฟล์ที่นำเข้าเพิ่ม: แถวเดียวกัน = หน่วย + วันเวลา · จำนวนแถวใช้ค่ามากที่สุดของทุกไฟล์ · สถานะใช้จากไฟล์ที่นำเข้าล่าสุด
dash.calc('uploads',{inputs:['seed','batches','units'],
 fn:(seed,batches,units)=>{
  const byCode=new Map(units.map(u=>[u.code,u]));
  const codeOf=new Map(units.map(u=>[u.unit,u.code]));
  const add=(m,k,st)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(st||'ไม่ระบุ');};
  const sm=new Map();
  for(const r of seed)add(sm,JSON.stringify([codeOf.get(r.unit)||'',r.upload_at,codeOf.has(r.unit)?'':r.unit]),r.status);
  const bm=new Map();
  for(const doc of batches){
    let rows=doc.rows;if(typeof rows==='string'){try{rows=JSON.parse(rows);}catch(e){rows=[];}}
    if(!Array.isArray(rows))continue;
    const b=doc.batch||doc.id;if(!bm.has(b))bm.set(b,{t:String(doc.imported_at||''),m:new Map()});const m=bm.get(b).m;
    for(const r of rows)add(m,JSON.stringify([r[0],r[1],r[3]||'']),r[2]);
  }
  const per=[sm].concat(Array.from(bm.values()).sort((a,b)=>a.t.localeCompare(b.t)).map(x=>x.m));
  const best=new Map();
  for(const m of per)for(const [k,sts] of m){const o=best.get(k);best.set(k,{n:Math.max(o?o.n:0,sts.length),sts});}
  const out=[];
  for(const [k,{n,sts}] of best){
    const [code,at,raw]=JSON.parse(k);const u=byCode.get(code);
    const row={code:u?u.code:'',unit:u?u.unit:(raw||code||'ไม่ทราบหน่วย'),unit_type:u?u.unit_type:'ไม่ระบุ',tambon:u?u.tambon:'ไม่ระบุ',amphoe:u?u.amphoe:'ไม่ระบุ',
      upload_at:at,date:at.slice(0,10),month:at.slice(0,7),status:'ไม่ระบุ',same_minute:0};
    for(let i=0;i<n;i++)out.push(Object.assign({},row,{status:sts[Math.min(i,sts.length-1)]}));
  }
  const cnt=d3.rollup(out,v=>v.length,r=>r.unit+'|'+r.upload_at);
  out.forEach(r=>{r.same_minute=cnt.get(r.unit+'|'+r.upload_at);});
  return out.sort((a,b)=>a.upload_at<b.upload_at?1:a.upload_at>b.upload_at?-1:0);
 }});

dash.calc('latest',{inputs:['uploads','batches'],
 fn:(uploads,batches)=>{
  const ats=uploads.map(r=>r.upload_at).sort();
  return [{last_upload:ats[ats.length-1]||'',first_date:(ats[0]||'').slice(0,10),last_date:(ats[ats.length-1]||'').slice(0,10),
    rows:uploads.length,files:new Set(batches.map(b=>b.batch||b.id)).size+1}];
 }});

dash.calc('kpi',{inputs:['uploads','units'],
 fn:(uploads,units)=>{
  const p=dash.params();
  const up=nykScope(uploads,p);
  const all=nykScope(units,p);
  const listed=new Set(all.map(u=>u.unit));
  const sent=new Set(up.map(r=>r.unit).filter(u=>listed.has(u)));
  const days=new Set(up.filter(r=>listed.has(r.unit)).map(r=>r.unit+'|'+r.date));
  const ok=up.filter(r=>r.status==='นำเข้าสำเร็จ').length;
  return [{uploads:up.length,units_sent:sent.size,units_total:all.length,units_missing:all.length-sent.size,
    pct_sent:all.length?Math.round(sent.size/all.length*1000)/10:0,
    avg_days:sent.size?Math.round(days.size/sent.size*10)/10:0,
    success_pct:up.length?Math.round(ok/up.length*1000)/10:0,
    dup_rows:up.filter(r=>+r.same_minute>1).length}];
 }});

dash.calc('monthly',{inputs:['uploads','units'],
 fn:(uploads,units)=>{
  const p=dash.params();
  const up=nykScope(uploads,p,{month:true});
  const total=nykScope(units,p,{month:true}).length;
  const g=d3.group(up,r=>r.month);
  return Array.from(new Set(uploads.map(r=>r.month))).sort().map(m=>{
    const rs=g.get(m)||[];const ds=rs.map(r=>r.date).sort();const n=new Set(rs.map(r=>r.unit)).size;
    const [y,mm]=m.split('-').map(Number);const dim=new Date(Date.UTC(y,mm,0)).getUTCDate();
    const all=uploads.filter(r=>r.month===m).map(r=>r.date).sort();
    const full=all.length&&+all[0].slice(8)<=3&&+all[all.length-1].slice(8)>=dim-3;
    return {month:m,uploads:rs.length,units_sent:n,units_total:total,pct_sent:total?Math.round(n/total*1000)/10:0,
      unit_days:new Set(rs.map(r=>r.unit+'|'+r.date)).size,first_date:ds[0]||'',last_date:ds[ds.length-1]||'',
      data_from:all[0]||'',data_to:all[all.length-1]||'',full_month:!!full};
  });
 }});

dash.calc('daily',{inputs:['uploads'],
 fn:(uploads)=>{
  const up=nykScope(uploads,dash.params());
  return d3.rollups(up,v=>({uploads:v.length,units_sent:new Set(v.map(r=>r.unit)).size,month:v[0].month}),r=>r.date)
    .sort((a,b)=>a[0]<b[0]?-1:1).map(([date,o])=>({date,...o}));
 }});

dash.calc('amphoe_month',{inputs:['uploads','units'],
 fn:(uploads,units)=>{
  const p=dash.params();
  const up=nykScope(uploads,p,{amphoe:true,month:true});
  const months=Array.from(new Set(uploads.map(r=>r.month))).sort();
  const amps=Array.from(new Set(units.map(u=>u.amphoe))).sort();
  const out=[];
  for(const a of amps)for(const m of months)out.push({amphoe:a,month:m,uploads:up.filter(r=>r.amphoe===a&&r.month===m).length});
  return out;
 }});

dash.calc('unit_table',{inputs:['uploads','units'],
 fn:(uploads,units)=>{
  const p=dash.params();
  const months=Array.from(new Set(uploads.map(r=>r.month))).sort();
  const g=d3.group(uploads,r=>r.unit);
  return nykScope(units,p).map(u=>{
    const rs=g.get(u.unit)||[];
    const inScope=p.month?rs.filter(r=>r.month===p.month):rs;
    const row={code:u.code,unit:u.unit,tambon:u.tambon,amphoe:u.amphoe,unit_type:u.unit_type};
    for(const m of months)row['m_'+m.replace('-','_')]=rs.filter(r=>r.month===m).length;
    row.total=inScope.length;
    row.days=new Set(inScope.map(r=>r.date)).size;
    row.last_upload=inScope.map(r=>r.upload_at).sort().pop()||'';
    row.status=inScope.length?'ส่งแล้ว':'ไม่มีการนำเข้า';
    return row;
  }).sort((a,b)=>b.total-a.total||a.unit.localeCompare(b.unit,'th'));
 }});

dash.calc('missing',{inputs:['uploads','units'],
 fn:(uploads,units)=>{
  const p=dash.params();
  const sent=new Set(nykScope(uploads,p).map(r=>r.unit));
  return nykScope(units,p).filter(u=>!sent.has(u.unit)).map(u=>({code:u.code,unit:u.unit,tambon:u.tambon,amphoe:u.amphoe}));
 }});

// ===== ส่วนแสดงผลหลัก =====
(function(){
  const P=()=>dash.params();
  const setP=o=>dash.setParams(o);
  const months=()=>{const m=dash.data('monthly');return m.status==='ok'?m.data.map(r=>r.month):[];};
  document.querySelectorAll('#clear').forEach(b=>b.addEventListener('click',()=>dash.resetParams()));

  dash.draw('f-month',el=>{
    const ms=months();const cur=P().month||'';
    const mk=(v,t)=>{const b=document.createElement('button');b.type='button';b.textContent=t;b.className=(cur===v?'on':'');b.setAttribute('aria-pressed',String(cur===v));b.onclick=()=>setP({month:v});return b;};
    el.replaceChildren(mk('','ทุกเดือน'),...ms.map(m=>mk(m,nyk.mShort(m))));
  });
  dash.draw('legend',el=>{const ms=months();
    el.replaceChildren(...ms.map(m=>{const s=document.createElement('span');s.style.setProperty('--c',nyk.mColor(m,ms));s.textContent=nyk.mShort(m);return s;}));});

  function fillSel(sel,opts,allLabel,val,key){
    sel.replaceChildren(new Option(allLabel,''),...opts.map(o=>new Option(o,o)));
    sel.value=opts.includes(val)?val:'';
    sel.onchange=()=>{const o={};o[key]=sel.value;if(key!=='unit')o.unit='';setP(o);};
  }
  dash.draw('f-amphoe',sel=>{const u=dash.data('units');const rows=u.status==='ok'?u.data:[];
    fillSel(sel,Array.from(new Set(rows.map(r=>r.amphoe))).sort((a,b)=>a.localeCompare(b,'th')),'ทุกอำเภอ',P().amphoe||'','amphoe');});
  dash.draw('f-type',sel=>{fillSel(sel,['โรงพยาบาล','รพ.สต.'],'ทุกหน่วยบริการ',P().utype||'','utype');});
  dash.draw('f-unit',sel=>{const u=dash.data('units');const p=P();
    const rows=(u.status==='ok'?u.data:[]).filter(r=>(!p.amphoe||r.amphoe===p.amphoe)&&(!p.utype||r.unit_type===p.utype))
      .sort((a,b)=>a.unit.localeCompare(b.unit,'th'));
    sel.replaceChildren(new Option('ทุกหน่วยบริการในขอบเขต',''),...rows.map(r=>new Option(nyk.code(r.code)+' '+r.unit,r.unit)));
    sel.value=rows.some(r=>r.unit===p.unit)?p.unit:'';
    sel.onchange=()=>setP({unit:sel.value});});

  const one=id=>{const d=dash.data(id);return d.status==='ok'&&d.data&&d.data[0]?d.data[0]:null;};
  const k=()=>one('kpi');
  let counted=false;
  function num(el,v,dec){
    if(v==null){el.textContent='—';return;}
    const f=x=>dec?x.toLocaleString('th-TH',{minimumFractionDigits:dec,maximumFractionDigits:dec}):nyk.fmt.format(Math.round(x));
    if(nyk.reduce||counted){el.textContent=f(v);return;}
    const t0=performance.now();const step=t=>{const q=Math.min(1,(t-t0)/900);el.textContent=f(v*(1-Math.pow(1-q,3)));if(q<1)requestAnimationFrame(step);else el.textContent=f(v);};
    requestAnimationFrame(step);
  }
  dash.onData(()=>{if(k())setTimeout(()=>{counted=true;},950);});
  dash.draw('k-up',el=>{const r=k();num(el,r&&r.uploads);});
  dash.draw('k-sent',el=>{const r=k();num(el,r&&r.units_sent);});
  dash.draw('k-tot',el=>{const r=k();el.textContent=r?nyk.fmt.format(r.units_total):'—';});
  dash.draw('k-pct',el=>{const r=k();num(el,r&&r.pct_sent,1);});
  dash.draw('k-days',el=>{const r=k();num(el,r&&r.avg_days,1);});
  dash.draw('k-ok',el=>{const r=k();el.textContent=r?r.success_pct.toLocaleString('th-TH',{maximumFractionDigits:1}):'—';});
  dash.draw('dup',el=>{const r=k();el.textContent=r?nyk.fmt.format(r.dup_rows):'—';});
  dash.draw('miss-n',el=>{const r=k();el.textContent=r?nyk.fmt.format(r.units_missing):'—';});
  dash.draw('lastup',el=>{const r=one('latest');el.textContent=r&&r.last_upload?nyk.tLabel(r.last_upload):'—';});
  dash.draw('range',el=>{const r=one('latest');el.textContent=r&&r.first_date?(nyk.dLabel(r.first_date)+' – '+nyk.dLabel(r.last_date)+' (จาก '+r.files+' ไฟล์)'):'—';});
  dash.draw('info-units',el=>{const u=dash.data('units');el.textContent=u.status==='ok'?nyk.fmt.format(u.data.length):'—';});

  dash.draw('lead',el=>{
    const r=k();const m=dash.data('monthly');const p=P();
    if(!r||m.status!=='ok'){el.textContent='—';return;}
    const scope=[p.month?nyk.mLabel(p.month):'ทุกเดือน',p.amphoe?'อ.'+p.amphoe:'',p.utype||'',p.unit||''].filter(Boolean).join(' · ');
    const b=t=>{const x=document.createElement('b');x.textContent=t;return x;};
    const parts=[scope+' มีการนำเข้าข้อมูล ',b(nyk.fmt.format(r.uploads)),' ครั้ง จากหน่วยบริการ ',b(nyk.fmt.format(r.units_sent)+'/'+nyk.fmt.format(r.units_total)),' หน่วย (',b(r.pct_sent.toLocaleString('th-TH')+'%'),')'];
    if(r.units_missing>0)parts.push(' ยังไม่มีการนำเข้า ',b(nyk.fmt.format(r.units_missing)),' หน่วย');
    const sel=p.month?m.data.find(x=>x.month===p.month):null;
    const partial=(sel?[sel]:m.data).filter(x=>!x.full_month);
    if(partial.length)parts.push(' · ข้อมูลยังไม่ครบเดือน: '+partial.map(x=>nyk.mShort(x.month)+' ('+nyk.dLabel(x.data_from)+'–'+nyk.dLabel(x.data_to)+')').join(', '));
    el.replaceChildren(...parts.map(x=>typeof x==='string'?document.createTextNode(x):x));
  });

  function state(el,d){if(d.status==='ok')return false;el.replaceChildren();const p=document.createElement('div');p.className='nyk-empty';p.textContent=d.status==='error'?'โหลดข้อมูลไม่สำเร็จ':'—';el.appendChild(p);return true;}
  function empty(el,t){const e=document.createElement('div');e.className='nyk-empty';e.textContent=t;el.appendChild(e);}

  dash.draw('c-month',{mount:()=>({}),update(el){
    const d=dash.data('monthly');if(state(el,d))return;const rows=d.data;const p=P();const ms=rows.map(r=>r.month);
    el.replaceChildren();if(!rows.length)return empty(el,'ยังไม่มีข้อมูล');
    const W=el.clientWidth||600,H=270,m={t:28,r:10,b:66,l:46};
    const svg=d3.select(el).append('svg').attr('viewBox',`0 0 ${W} ${H}`).attr('height',H).attr('role','img').attr('aria-label','กราฟแท่งจำนวนการนำเข้าข้อมูลรายเดือน');
    const x=d3.scaleBand().domain(ms).range([m.l,W-m.r]).padding(.3);
    const y=d3.scaleLinear().domain([0,d3.max(rows,r=>r.uploads)||1]).nice().range([H-m.b,m.t]);
    svg.append('g').attr('class','grid').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickSize(-(W-m.l-m.r)).tickFormat(d3.format(',')));
    const tip=nyk.tip(el);
    const bars=svg.selectAll('rect.b').data(rows).join('rect').attr('class','b').attr('x',r=>x(r.month)).attr('width',x.bandwidth()).attr('rx',6)
      .style('fill',r=>nyk.mColor(r.month,ms)).style('opacity',r=>!p.month||p.month===r.month?1:.38).style('cursor','pointer')
      .on('mousemove',(ev,r)=>tip.show(ev,`${nyk.mLabel(r.month)} · ${nyk.fmt.format(r.uploads)} ครั้ง · ${r.units_sent}/${r.units_total} หน่วย · ข้อมูล ${nyk.dLabel(r.data_from)}–${nyk.dLabel(r.data_to)}`))
      .on('mouseleave',()=>tip.hide()).on('click',(ev,r)=>setP({month:p.month===r.month?'':r.month}));
    if(!nyk.reduce)bars.attr('y',H-m.b).attr('height',0).transition().duration(600).attr('y',r=>y(r.uploads)).attr('height',r=>H-m.b-y(r.uploads));
    else bars.attr('y',r=>y(r.uploads)).attr('height',r=>H-m.b-y(r.uploads));
    svg.selectAll('text.val').data(rows).join('text').attr('class','val').attr('text-anchor','middle').attr('x',r=>x(r.month)+x.bandwidth()/2).attr('y',r=>y(r.uploads)-6).text(r=>nyk.fmt.format(r.uploads));
    const narrow=x.bandwidth()<110;
    const lab=svg.selectAll('g.lab').data(rows).join('g').attr('class','lab').attr('transform',r=>`translate(${x(r.month)+x.bandwidth()/2},${H-m.b+18})`);
    lab.append('text').attr('text-anchor','middle').style('font-weight',700).style('fill','var(--ink)').text(r=>narrow?nyk.mShort(r.month):nyk.mLabel(r.month));
    lab.append('text').attr('text-anchor','middle').attr('y',19).text(r=>narrow?`${r.units_sent}/${r.units_total}`:`${r.units_sent}/${r.units_total} หน่วย (${r.pct_sent}%)`);
    lab.append('text').attr('text-anchor','middle').attr('y',37).style('font-size','13px').style('fill','#b45309').text(r=>r.full_month?'':`(${+r.data_from.slice(8)}–${+r.data_to.slice(8)})`);
  }});

  dash.draw('c-amphoe',{mount:()=>({}),update(el){
    const d=dash.data('amphoe_month');if(state(el,d))return;const rows=d.data;const p=P();
    el.replaceChildren();if(!rows.length)return empty(el,'ยังไม่มีข้อมูล');
    const amps=Array.from(new Set(rows.map(r=>r.amphoe)));const ms=Array.from(new Set(rows.map(r=>r.month)));
    const W=el.clientWidth||600,narrow=W<460,m={t:6,r:46,b:8,l:narrow?8:118},gh=(narrow?30:12)+ms.length*18,H=m.t+m.b+amps.length*gh;
    const svg=d3.select(el).append('svg').attr('viewBox',`0 0 ${W} ${H}`).attr('height',H).attr('role','img').attr('aria-label','กราฟแท่งจำนวนการนำเข้ารายอำเภอแยกเดือน');
    const y0=d3.scaleBand().domain(amps).range([m.t,H-m.b]).paddingInner(.16);
    const y1=d3.scaleBand().domain(ms).range([narrow?22:0,y0.bandwidth()]).padding(.12);
    const x=d3.scaleLinear().domain([0,d3.max(rows,r=>r.uploads)||1]).range([m.l,W-m.r]);
    const tip=nyk.tip(el);
    const g=svg.selectAll('g.a').data(amps).join('g').attr('class','a').attr('transform',a=>`translate(0,${y0(a)})`).style('cursor','pointer')
      .style('opacity',a=>!p.amphoe||p.amphoe===a?1:.38).on('click',(ev,a)=>setP({amphoe:p.amphoe===a?'':a,unit:''}));
    g.append('text').attr('x',narrow?m.l:m.l-8).attr('y',narrow?16:y0.bandwidth()/2).attr('dy',narrow?0:'.35em').attr('text-anchor',narrow?'start':'end').style('font-weight',700).style('fill','var(--ink)').text(a=>'อ.'+a);
    const bars=g.selectAll('rect').data(a=>rows.filter(r=>r.amphoe===a)).join('rect').attr('x',m.l).attr('y',r=>y1(r.month)).attr('height',y1.bandwidth()).attr('rx',4)
      .style('fill',r=>nyk.mColor(r.month,ms)).style('opacity',r=>!p.month||p.month===r.month?1:.38)
      .on('mousemove',(ev,r)=>tip.show(ev,`อ.${r.amphoe} · ${nyk.mLabel(r.month)} · ${nyk.fmt.format(r.uploads)} ครั้ง`)).on('mouseleave',()=>tip.hide());
    if(!nyk.reduce)bars.attr('width',0).transition().duration(600).attr('width',r=>x(r.uploads)-m.l);else bars.attr('width',r=>x(r.uploads)-m.l);
    g.selectAll('text.val').data(a=>rows.filter(r=>r.amphoe===a)).join('text').attr('class','val').attr('x',r=>x(r.uploads)+4).attr('y',r=>y1(r.month)+y1.bandwidth()/2).attr('dy','.35em').style('font-size','14px').text(r=>nyk.fmt.format(r.uploads));
  }});

  dash.draw('c-daily',{mount:()=>({}),update(el){
    const d=dash.data('daily');if(state(el,d))return;const rows=d.data;const ms=months();
    el.replaceChildren();if(!rows.length)return empty(el,'ไม่มีการนำเข้าในขอบเขตที่เลือก');
    const W=el.clientWidth||800,H=230,m={t:20,r:10,b:34,l:40};
    const svg=d3.select(el).append('svg').attr('viewBox',`0 0 ${W} ${H}`).attr('height',H).attr('role','img').attr('aria-label','กราฟแท่งจำนวนการนำเข้ารายวัน');
    const x=d3.scaleBand().domain(rows.map(r=>r.date)).range([m.l,W-m.r]).padding(.18);
    const y=d3.scaleLinear().domain([0,d3.max(rows,r=>r.uploads)||1]).nice().range([H-m.b,m.t]);
    svg.append('g').attr('class','grid').attr('transform',`translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4).tickSize(-(W-m.l-m.r)).tickFormat(d3.format(',')));
    const every=Math.max(1,Math.ceil(rows.length/(W/70)));
    svg.append('g').selectAll('text').data(rows.filter((r,i)=>i%every===0)).join('text').attr('text-anchor','middle').attr('x',r=>x(r.date)+x.bandwidth()/2).attr('y',H-m.b+20).text(r=>nyk.dLabel(r.date).replace(/ \d\d$/,''));
    const tip=nyk.tip(el);
    const bars=svg.selectAll('rect.b').data(rows).join('rect').attr('class','b').attr('x',r=>x(r.date)).attr('width',x.bandwidth()).attr('rx',3).style('fill',r=>nyk.mColor(r.month,ms))
      .on('mousemove',(ev,r)=>tip.show(ev,`${nyk.dLabel(r.date)} · ${nyk.fmt.format(r.uploads)} ครั้ง · ${r.units_sent} หน่วย`)).on('mouseleave',()=>tip.hide());
    if(!nyk.reduce)bars.attr('y',H-m.b).attr('height',0).transition().duration(600).attr('y',r=>y(r.uploads)).attr('height',r=>H-m.b-y(r.uploads));
    else bars.attr('y',r=>y(r.uploads)).attr('height',r=>H-m.b-y(r.uploads));
    if(x.bandwidth()>16)svg.selectAll('text.val').data(rows).join('text').attr('class','val').attr('text-anchor','middle').style('font-size','13px').attr('x',r=>x(r.date)+x.bandwidth()/2).attr('y',r=>y(r.uploads)-4).text(r=>r.uploads);
  }});

  function msgRow(tb,cols,t){const tr=tb.insertRow();const td=tr.insertCell();td.colSpan=cols;td.className='nyk-empty';td.textContent=t;}
  dash.draw('t-miss',tb=>{
    const d=dash.data('missing');tb.replaceChildren();
    if(d.status!=='ok')return msgRow(tb,4,d.status==='error'?'โหลดข้อมูลไม่สำเร็จ':'—');
    if(!d.data.length)return msgRow(tb,4,'ทุกหน่วยในขอบเขตมีการนำเข้าข้อมูล');
    d.data.forEach(r=>{const tr=tb.insertRow();tr.className='zero';
      [nyk.code(r.code),r.unit,r.tambon,r.amphoe].forEach(t=>{tr.insertCell().textContent=t;});
      tr.onclick=()=>setP({unit:r.unit});});
  });

  dash.draw('th-units',th=>{
    const ms=months();th.replaceChildren();const tr=th.insertRow();
    const h=(t,n)=>{const c=document.createElement('th');c.textContent=t;if(n)c.className='n';tr.appendChild(c);};
    h('รหัสหน่วย');h('หน่วยบริการ');h('ตำบล');h('อำเภอ');
    ms.forEach(m=>h(nyk.mShort(m),1));
    h('รวม',1);h('วันที่ส่ง',1);h('% วันทำการที่ส่ง',1);h('ความสม่ำเสมอ');h('ส่งล่าสุด');
  });
  dash.draw('t-units',tb=>{
    const d=dash.data('unit_table');tb.replaceChildren();const p=P();const ms=months();const cols=9+ms.length;
    const cm=new Map(((dash.data('compliance').data)||[]).map(r=>[r.unit,r]));
    if(d.status!=='ok')return msgRow(tb,cols,d.status==='error'?'โหลดข้อมูลไม่สำเร็จ':'—');
    d.data.forEach(r=>{
      const tr=tb.insertRow();if(!r.total)tr.className='zero';if(p.unit===r.unit)tr.classList.add('sel');
      const c=(t,n)=>{const td=tr.insertCell();td.textContent=t;if(n)td.className='n';};
      c(nyk.code(r.code));c(r.unit);c(r.tambon);c(r.amphoe);
      ms.forEach(m=>c(nyk.fmt.format(r['m_'+m.replace('-','_')]||0),1));
      c(nyk.fmt.format(r.total),1);c(nyk.fmt.format(r.days),1);const cr=cm.get(r.unit);
      c(cr?cr.pct_days.toLocaleString('th-TH')+'%':'—',1);
      const s=tr.insertCell();const sp=document.createElement('span');sp.className='nyk-lv';sp.style.background=cr&&window.nykMon?nykMon.COLOR[cr.level]:'#94a3b8';sp.textContent=cr?cr.status:'—';s.appendChild(sp);
      c(nyk.tLabel(r.last_upload));
      tr.onclick=()=>setP({unit:p.unit===r.unit?'':r.unit});
    });
  });
})();
