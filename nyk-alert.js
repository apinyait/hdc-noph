// ===== แจ้งเตือนเด่น: แถบเตือนบนสุด ป้ายจำนวนในเมนู ระดับความรุนแรง =====
window.nykSev=function(r,alertDays){
  if(r.gap_days==null)return {k:'crit',t:'ไม่ส่งเลย'};
  if(r.gap_days>=alertDays*2)return {k:'crit',t:'วิกฤต'};
  return {k:'warn',t:'เฝ้าระวัง'};
};
(function(){
  const fmt=v=>nyk.fmt.format(v);
  const one=id=>{const d=dash.data(id);return d.status==='ok'&&d.data&&d.data[0]?d.data[0]:null;};
  const rows=id=>{const d=dash.data(id);return d.status==='ok'&&Array.isArray(d.data)?d.data:null;};
  const el=(tag,cls,txt,p)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;if(p)p.appendChild(e);return e;};

  // แถบเตือนบนสุดของหน้า
  dash.draw('alert-banner',root=>{
    const al=rows('alerts'),sm=one('comp_summary'),ss=rows('status_sum');
    root.replaceChildren();
    if(!al||!sm){root.className='nyk-alertbar';el('div','ab-load','กำลังตรวจสอบการส่งข้อมูล…',root);return;}
    const A=sm.alert_days;const sev=al.map(r=>nykSev(r,A));
    const crit=sev.filter(s=>s.k==='crit').length,warn=al.length-crit;
    const none=al.filter(r=>r.gap_days==null).length;
    const pend=ss?((ss.find(r=>r.status==='รอนำเข้า')||{}).uploads||0):0;
    const fail=ss?((ss.find(r=>r.status==='นำเข้าไม่สำเร็จ')||{}).uploads||0):0;
    const bad=al.length>0||fail>0;
    root.className='nyk-alertbar '+(crit?'crit':bad?'warn':'ok');
    const ic=el('div','ab-ic',crit?'⚠':bad?'!':'✓',root);ic.setAttribute('aria-hidden','true');
    const body=el('div','ab-body',null,root);
    if(!bad){
      el('div','ab-title','ไม่มีหน่วยบริการที่ขาดส่งข้อมูลเกินเกณฑ์',body);
      el('div','ab-sub',`ทุกหน่วยในขอบเขตส่งข้อมูลภายใน ${A} วัน (ข้อมูลถึง ${nyk.dLabel(sm.period_to)})`+(pend?` · รอนำเข้า ${fmt(pend)} รายการ`:''),body);
      return;
    }
    const t=el('div','ab-title',null,body);
    t.append(document.createTextNode('ต้องติดตาม '));el('b',null,fmt(al.length),t);t.append(document.createTextNode(' หน่วยบริการ ไม่ได้ส่งข้อมูลเข้า HDC ตั้งแต่ '+A+' วันขึ้นไป'));
    el('div','ab-sub',`นับถึงวันที่มีข้อมูลล่าสุด ${nyk.dLabel(sm.period_to)} · ตามตัวกรองที่เลือก`,body);
    const chips=el('div','ab-chips',null,body);
    const chip=(cls,txt)=>el('span','ab-chip '+cls,txt,chips);
    if(crit)chip('crit',`🔴 วิกฤต ${fmt(crit)} หน่วย`+(none?` (ไม่ส่งเลย ${fmt(none)})`:''));
    if(warn)chip('warn',`🟠 เฝ้าระวัง ${fmt(warn)} หน่วย`);
    if(pend)chip('pend',`⏳ รอนำเข้า ${fmt(pend)} รายการ`);
    if(fail)chip('crit',`✕ นำเข้าไม่สำเร็จ ${fmt(fail)} รายการ`);
    const byA=d3.rollups(al,v=>v.length,r=>r.amphoe).sort((a,b)=>b[1]-a[1]);
    byA.forEach(([a,n])=>{const b=el('button','ab-chip amp',`อ.${a} ${n}`,chips);b.type='button';b.title='กรองเฉพาะ อ.'+a;b.onclick=()=>dash.setParams({amphoe:dash.params().amphoe===a?'':a,unit:''});});
    // รายชื่อ 5 อันดับแรก
    const top=el('div','ab-top',null,body);
    al.slice(0,5).forEach((r,i)=>{const s=sev[i];const b=el('button','ab-unit '+s.k,null,top);b.type='button';b.title='ดูรายหน่วย: '+r.unit;
      el('span','ab-u',r.unit.replace('โรงพยาบาลส่งเสริมสุขภาพตำบล','รพ.สต.'),b);el('span','ab-g',r.gap_days==null?'ไม่ส่งเลย':fmt(r.gap_days)+' วัน',b);
      b.onclick=()=>dash.setParams({unit:r.unit});});
    if(al.length>5)el('span','ab-more',`และอีก ${fmt(al.length-5)} หน่วย`,top);
  });

  // ป้ายจำนวนบนเมนูข้าง
  dash.draw('side-badge',b=>{const al=rows('alerts');const n=al?al.length:0;b.textContent=n?String(n):'';b.hidden=!n;});
})();
