// ===== โมดูลติดตามความสม่ำเสมอการส่งข้อมูล (Compliance monitoring) =====
window.nykMon={
  cfg(settings){
    const r=(settings&&settings.find(x=>x.id==='main'))||(settings&&settings[0])||{};
    let hol=r.holidays;if(typeof hol==='string'){try{hol=JSON.parse(hol);}catch(e){hol=hol.split(/[\s,]+/);}}
    return {target:+r.target_pct>0?+r.target_pct:80,alert:+r.alert_days>0?+r.alert_days:7,holidays:Array.isArray(hol)?hol.filter(Boolean):[],
      deadline:+r.deadline_days>0?+r.deadline_days:7,owner:String(r.owner||'กลุ่มงานสุขภาพดิจิทัล สำนักงานสาธารณสุขจังหวัดนครนายก').slice(0,120)};
  },
  ymd(t){const d=new Date(t);return d.toISOString().slice(0,10);},
  dt(s){const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d);},
  range(from,to){const out=[];if(!from||!to)return out;for(let t=nykMon.dt(from);t<=nykMon.dt(to);t+=86400000)out.push(nykMon.ymd(t));return out;},
  isWork(s,hol){const w=new Date(nykMon.dt(s)).getUTCDay();return w!==0&&w!==6&&!hol.has(s);},
  diff(a,b){return Math.round((nykMon.dt(b)-nykMon.dt(a))/86400000);},
  period(uploads,p){
    const ds=uploads.map(r=>r.date).sort();const gf=ds[0]||'',gt=ds[ds.length-1]||'';
    if(!p.month)return {from:gf,to:gt};
    const [y,m]=p.month.split('-').map(Number);const ms=p.month+'-01';const me=nykMon.ymd(Date.UTC(y,m,0));
    return {from:ms>gf?ms:gf,to:me<gt?me:gt};
  },
  LV:{1:'ส่งสม่ำเสมอ',2:'ควรติดตาม',3:'ส่งน้อย',4:'ไม่ส่ง'},
  COLOR:{1:'#4f9a76',2:'#d2a54e',3:'#cf8a5e',4:'#c26466'}
};

dash.calc('compliance',{inputs:['uploads','units','settings'],
 fn:(uploads,units,settings)=>{
  const p=dash.params(),c=nykMon.cfg(settings),per=nykMon.period(uploads,p);
  const hol=new Set(c.holidays);const work=nykMon.range(per.from,per.to).filter(d=>nykMon.isWork(d,hol));const ws=new Set(work);
  const g=d3.group(uploads,r=>r.unit);
  return nykScope(units,p,{month:true}).map(u=>{
    const rs=g.get(u.unit)||[];const inP=rs.filter(r=>r.date>=per.from&&r.date<=per.to);
    const dates=new Set(inP.map(r=>r.date));const wsent=[...dates].filter(d=>ws.has(d)).length;
    const pct=work.length?Math.round(Math.min(100,wsent/work.length*100)*10)/10:0;
    const last=rs.filter(r=>r.date<=per.to).map(r=>r.upload_at).sort().pop()||'';
    const gap=last?nykMon.diff(last.slice(0,10),per.to):null;
    const level=!dates.size?4:pct>=c.target?1:pct>=Math.min(50,c.target)?2:3;
    return {code:u.code,unit:u.unit,tambon:u.tambon,amphoe:u.amphoe,unit_type:u.unit_type,workdays:work.length,work_sent:wsent,days_sent:dates.size,
      uploads:inP.length,pct_days:pct,last_upload:last,gap_days:gap,level,status:nykMon.LV[level]};
  }).sort((a,b)=>a.level-b.level||b.pct_days-a.pct_days||a.unit.localeCompare(b.unit,'th'));
 }});

dash.calc('comp_summary',{inputs:['compliance','uploads','settings'],
 fn:(compliance,uploads,settings)=>{
  const c=nykMon.cfg(settings),per=nykMon.period(uploads,dash.params());
  const n=l=>compliance.filter(r=>r.level===l).length;
  return [{good:n(1),watch:n(2),low:n(3),none:n(4),units:compliance.length,
    good_pct:compliance.length?Math.round(n(1)/compliance.length*1000)/10:0,
    avg_pct:compliance.length?Math.round(d3.mean(compliance,r=>r.pct_days)*10)/10:0,
    workdays:compliance.length?compliance[0].workdays:0,period_from:per.from,period_to:per.to,target:c.target,alert_days:c.alert,
    alerts:compliance.filter(r=>r.gap_days==null||r.gap_days>=c.alert).length,holidays:c.holidays.join(',')}];
 }});

dash.calc('comp_amphoe',{inputs:['compliance'],
 fn:(compliance)=>{
  const out=[];for(const [a,rs] of d3.group(compliance,r=>r.amphoe))for(const l of [1,2,3,4])out.push({amphoe:a,level:l,status:nykMon.LV[l],n:rs.filter(r=>r.level===l).length,total:rs.length});
  return out.sort((x,y)=>x.amphoe.localeCompare(y.amphoe,'th')||x.level-y.level);
 }});

dash.calc('alerts',{inputs:['compliance','settings'],
 fn:(compliance,settings)=>{
  const c=nykMon.cfg(settings);
  return compliance.filter(r=>r.gap_days==null||r.gap_days>=c.alert)
    .map(r=>({code:r.code,unit:r.unit,tambon:r.tambon,amphoe:r.amphoe,last_upload:r.last_upload,gap_days:r.gap_days,pct_days:r.pct_days,status:r.status}))
    .sort((a,b)=>(b.gap_days??9999)-(a.gap_days??9999));
 }});

dash.calc('heat',{inputs:['uploads','compliance'],
 fn:(uploads,compliance)=>{
  const per=nykMon.period(uploads,dash.params());const keep=new Set(compliance.map(r=>r.unit));
  return d3.rollups(uploads.filter(r=>keep.has(r.unit)&&r.date>=per.from&&r.date<=per.to),v=>v.length,r=>r.unit,r=>r.date)
    .flatMap(([unit,ds])=>ds.map(([date,n])=>({unit,date,n})));
 }});

(function(){
  const P=()=>dash.params();const setP=o=>dash.setParams(o);
  const one=id=>{const d=dash.data(id);return d.status==='ok'&&d.data&&d.data[0]?d.data[0]:null;};
  const fmt=v=>nyk.fmt.format(v);
  const empty=(el,t)=>{const e=document.createElement('div');e.className='nyk-empty';e.textContent=t;el.replaceChildren(e);};
  const bad=(el,d)=>{if(d.status==='ok')return false;empty(el,d.status==='error'?'โหลดข้อมูลไม่สำเร็จ':'—');return true;};

  [['m-good','good'],['m-watch','watch'],['m-low','low'],['m-none','none'],['m-alerts','alerts'],['m-avg','avg_pct'],['m-target','target'],['m-alertdays','alert_days'],['m-work','workdays']]
    .forEach(([name,f])=>dash.draw(name,el=>{const r=one('comp_summary');el.textContent=r?(f==='avg_pct'?r[f].toLocaleString('th-TH',{maximumFractionDigits:1}):fmt(r[f])):'—';}));
  dash.draw('m-period',el=>{const r=one('comp_summary');el.textContent=r&&r.period_from?`${nyk.dLabel(r.period_from)} – ${nyk.dLabel(r.period_to)}`:'—';});
  dash.draw('m-sentence',el=>{
    const r=one('comp_summary');if(!r){el.textContent='—';return;}
    const b=t=>{const x=document.createElement('b');x.textContent=t;return x;};
    const parts=['ช่วงนี้มีวันทำการ ',b(fmt(r.workdays)),' วัน หน่วยบริการที่ส่งข้อมูลสม่ำเสมอ (≥ '+r.target+'% ของวันทำการ) มี ',b(fmt(r.good)+'/'+fmt(r.units)),' หน่วย (',b(r.good_pct.toLocaleString('th-TH')+'%'),')'];
    if(r.alerts)parts.push(' และมี ',b(fmt(r.alerts)),' หน่วยที่ไม่ได้ส่งข้อมูลตั้งแต่ '+r.alert_days+' วันขึ้นไป ควรประสานติดตาม');
    else parts.push(' ไม่มีหน่วยที่ขาดส่งเกิน '+r.alert_days+' วัน');
    el.replaceChildren(...parts.map(x=>typeof x==='string'?document.createTextNode(x):x));
  });

  dash.draw('c-status',{mount:()=>({}),update(el){
    const d=dash.data('comp_amphoe');if(bad(el,d))return;const rows=d.data;if(!rows.length)return empty(el,'ยังไม่มีข้อมูล');
    el.replaceChildren();const amps=Array.from(new Set(rows.map(r=>r.amphoe)));const p=P();
    const W=el.clientWidth||600,narrow=W<460,lw=narrow?0:120,bh=26,gap=narrow?30:14,H=amps.length*(bh+gap)+8;
    const svg=d3.select(el).append('svg').attr('viewBox',`0 0 ${W} ${H}`).attr('height',H).attr('role','img').attr('aria-label','แผนภูมิแท่งร้อยละหน่วยบริการตามระดับความสม่ำเสมอ แยกอำเภอ');
    const x=d3.scaleLinear().domain([0,1]).range([lw,W-50]);const tip=nyk.tip(el);
    amps.forEach((a,i)=>{
      const rs=rows.filter(r=>r.amphoe===a);const tot=rs[0].total||1;let acc=0;const y=i*(bh+gap)+(narrow?22:4);
      const g=svg.append('g').style('cursor','pointer').style('opacity',!p.amphoe||p.amphoe===a?1:.38).on('click',()=>setP({amphoe:p.amphoe===a?'':a,unit:''}));
      g.append('text').attr('x',narrow?0:lw-8).attr('y',narrow?y-6:y+bh/2).attr('dy',narrow?0:'.35em').attr('text-anchor',narrow?'start':'end').style('font-weight',700).style('fill','var(--ink)').text('อ.'+a);
      rs.forEach(r=>{if(!r.n)return;const x0=x(acc/tot),w=x((acc+r.n)/tot)-x0;acc+=r.n;
        g.append('rect').attr('x',x0).attr('y',y).attr('width',Math.max(0,w-1)).attr('height',bh).attr('rx',3).style('fill',nykMon.COLOR[r.level])
          .on('mousemove',ev=>tip.show(ev,`อ.${a} · ${r.status} ${r.n}/${tot} หน่วย (${Math.round(r.n/tot*100)}%)`)).on('mouseleave',()=>tip.hide());
        if(w>22)g.append('text').attr('x',x0+w/2).attr('y',y+bh/2).attr('dy','.35em').attr('text-anchor','middle').style('fill','#fff').style('font-weight',700).style('font-size','14px').text(r.n);});
      g.append('text').attr('x',W-46).attr('y',y+bh/2).attr('dy','.35em').style('font-size','14px').text(tot+' หน่วย');
    });
  }});

  dash.draw('t-alerts',tb=>{
    const d=dash.data('alerts');tb.replaceChildren();
    const msg=t=>{const td=tb.insertRow().insertCell();td.colSpan=7;td.className='nyk-empty';td.textContent=t;};
    if(d.status!=='ok')return msg(d.status==='error'?'โหลดข้อมูลไม่สำเร็จ':'—');
    if(!d.data.length)return msg('ไม่มีหน่วยที่ขาดส่งเกินเกณฑ์ในขอบเขตที่เลือก');
    const A=(one('comp_summary')||{}).alert_days||7;
    const sevOf=r=>window.nykSev?nykSev(r,A):{k:r.gap_days==null?'crit':'warn',t:r.gap_days==null?'ไม่ส่งเลย':'เฝ้าระวัง'};
    d.data.forEach(r=>{const tr=tb.insertRow();const s=sevOf(r);tr.className='al-row al-'+s.k;
      const c=(t,n)=>{const td=tr.insertCell();td.textContent=t;if(n)td.className='n';};
      c(nyk.code(r.code));c(r.unit);c(r.tambon);c(r.amphoe);c(r.last_upload?nyk.tLabel(r.last_upload):'ไม่พบการส่ง');
      {const td=tr.insertCell();td.className='n';const sp=document.createElement('span');sp.className='al-pill '+s.k;sp.title=s.t;
        sp.textContent=(s.k==='crit'?'🔴 ':'🟠 ')+(r.gap_days==null?'ไม่ส่งเลย':fmt(r.gap_days)+' วัน');td.appendChild(sp);}
      c(r.pct_days.toLocaleString('th-TH')+'%',1);
      tr.onclick=()=>setP({unit:r.unit});});
  });

  dash.draw('c-heat',{mount:()=>({}),update(el){
    const cs=dash.data('compliance'),hs=dash.data('heat');const sm=one('comp_summary');
    if(bad(el,cs)||bad(el,hs))return;if(!sm||!cs.data.length)return empty(el,'ยังไม่มีข้อมูล');
    const units=cs.data.slice().sort((a,b)=>a.amphoe.localeCompare(b.amphoe,'th')||b.pct_days-a.pct_days||a.unit.localeCompare(b.unit,'th'));
    const dates=nykMon.range(sm.period_from,sm.period_to);const hol=new Set((sm.holidays||'').split(',').filter(Boolean));
    if(!dates.length)return empty(el,'ยังไม่มีข้อมูล');
    const cnt=new Map(hs.data.map(r=>[r.unit+'|'+r.date,r.n]));const max=d3.max(hs.data,r=>r.n)||1;
    const avail=el.clientWidth||800;const lw=Math.min(250,Math.max(130,avail*.3));
    const cw=Math.max(14,Math.min(28,(avail-lw-60)/dates.length)),ch=20,top=44;
    const W=lw+cw*dates.length+56,H=top+units.length*ch+6;
    el.replaceChildren();
    const svg=d3.select(el).append('svg').attr('width',W).attr('height',H).style('width',W+'px').attr('role','img').attr('aria-label','ปฏิทินการนำเข้าข้อมูลรายหน่วยรายวัน สีเข้มคือส่งหลายครั้ง สีแดงอ่อนคือวันทำการที่ไม่ได้ส่ง');
    const col=d3.scaleSequential(t=>d3.interpolateBlues(.3+.7*t)).domain([1,Math.max(2,max)]).clamp(true);
    const tip=document.createElement('div');tip.className='nyk-tip';tip.hidden=true;el.appendChild(tip);
    const show=(ev,t)=>{tip.textContent=t;tip.hidden=false;const r=el.getBoundingClientRect();let x=ev.clientX-r.left+el.scrollLeft+12,y=ev.clientY-r.top+el.scrollTop-34;
      x=Math.min(x,el.scrollLeft+r.width-tip.offsetWidth-4);tip.style.left=Math.max(0,x)+'px';tip.style.top=Math.max(0,y)+'px';};
    dates.forEach((d,j)=>{const x=lw+j*cw;const work=nykMon.isWork(d,hol);
      if(!work)svg.append('rect').attr('x',x).attr('y',top-4).attr('width',cw).attr('height',H-top).style('fill','rgba(148,163,184,.18)');
      if(d.slice(8)==='01'||j===0)svg.append('text').attr('x',x).attr('y',12).style('font-weight',700).style('font-size','14px').style('fill','var(--ink)').text(nyk.mShort(d.slice(0,7)));
      svg.append('text').attr('x',x+cw/2).attr('y',top-10).attr('text-anchor','middle').style('font-size','12px').style('fill',work?'var(--ink2)':'#94a3b8').text(+d.slice(8));});
    units.forEach((u,i)=>{const y=top+i*ch;
      const lab=svg.append('text').attr('x',lw-6).attr('y',y+ch/2).attr('dy','.35em').attr('text-anchor','end').style('font-size','13px').style('cursor','pointer').style('fill','var(--ink)')
        .text(nyk.code(u.code)+' '+u.unit.replace('โรงพยาบาลส่งเสริมสุขภาพตำบล','รพ.สต.')).on('click',()=>setP({unit:P().unit===u.unit?'':u.unit}));
      const node=lab.node();let t=node.textContent;while(node.getComputedTextLength&&node.getComputedTextLength()>lw-12&&t.length>4){t=t.slice(0,-1);node.textContent=t+'…';}
      dates.forEach((d,j)=>{const n=cnt.get(u.unit+'|'+d)||0;const work=nykMon.isWork(d,hol);
        svg.append('rect').attr('x',lw+j*cw+1).attr('y',y+1).attr('width',cw-2).attr('height',ch-2).attr('rx',3)
          .style('fill',n?col(n):(work?'#fee2e2':'rgba(255,255,255,.5)'))
          .on('mousemove',ev=>show(ev,`${u.unit} · ${nyk.dLabel(d)} · ${n?n+' ครั้ง':(work?'ไม่ได้ส่ง (วันทำการ)':'ไม่ได้ส่ง (วันหยุด)')}`)).on('mouseleave',()=>{tip.hidden=true;});});
      svg.append('text').attr('x',lw+dates.length*cw+6).attr('y',y+ch/2).attr('dy','.35em').style('font-size','13px').style('font-weight',700).style('fill',nykMon.COLOR[u.level]).text(Math.round(u.pct_days)+'%');
    });
  }});
})();
