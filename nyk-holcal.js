// ===== ผู้ดูแล: ปฏิทินวันหยุดราชการ (คลิกเลือกวัน ดู แก้ไข ใส่วันหยุดราชการไทยทั้งปีงบประมาณ) =====
(function(){
  // วันหยุดราชการไทย ปีงบประมาณ พ.ศ. 2570 (1 ต.ค. 2569 – 30 ก.ย. 2570) ตามปฏิทินวันหยุดที่ประกาศ
  const THAI={
    '2026-10-13':'วันคล้ายวันสวรรคต ร.9',
    '2026-10-23':'วันปิยมหาราช',
    '2026-12-05':'วันคล้ายวันพระบรมราชสมภพ ร.9 วันชาติ และวันพ่อแห่งชาติ',
    '2026-12-07':'ชดเชยวันพ่อแห่งชาติ (5 ธ.ค. ตรงวันเสาร์)',
    '2026-12-10':'วันรัฐธรรมนูญ',
    '2026-12-31':'วันสิ้นปี',
    '2027-01-01':'วันขึ้นปีใหม่',
    '2027-02-21':'วันมาฆบูชา',
    '2027-02-22':'ชดเชยวันมาฆบูชา (21 ก.พ. ตรงวันอาทิตย์)',
    '2027-04-06':'วันจักรี',
    '2027-04-13':'วันสงกรานต์','2027-04-14':'วันสงกรานต์','2027-04-15':'วันสงกรานต์',
    '2027-05-04':'วันฉัตรมงคล',
    '2027-05-20':'วันวิสาขบูชา',
    '2027-06-03':'วันเฉลิมพระชนมพรรษา สมเด็จพระราชินี',
    '2027-07-18':'วันอาสาฬหบูชา',
    '2027-07-19':'วันเข้าพรรษา และชดเชยวันอาสาฬหบูชา',
    '2027-07-28':'วันเฉลิมพระชนมพรรษา ร.10',
    '2027-08-12':'วันแม่แห่งชาติ'
  };
  const TM=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
  const WD=['อา','จ','อ','พ','พฤ','ศ','ส'];
  const pad=n=>String(n).padStart(2,'0');
  const ymd=(y,m,d)=>`${y}-${pad(m)}-${pad(d)}`;
  const today=(()=>{const d=new Date();return ymd(d.getFullYear(),d.getMonth()+1,d.getDate());})();
  const thai=s=>{const [y,m,d]=s.split('-').map(Number);return `${d} ${TM[m-1]} ${y+543}`;};
  const wday=s=>{const [y,m,d]=s.split('-').map(Number);return new Date(Date.UTC(y,m-1,d)).getUTCDay();};

  const st={hol:new Map(),dirty:false,y:2026,m:10};
  {const d=new Date();if(d>=new Date(2026,9,1)&&d<new Date(2027,9,1)){st.y=d.getFullYear();st.m=d.getMonth()+1;}}
  const toThaiNum=s=>{const [y,m,d]=s.split('-');return `${+d}/${+m}/${+y+543}`;};
  function syncText(){
    const v=Array.from(st.hol.keys()).sort().map(toThaiNum).join(', ');
    document.querySelectorAll('#set-hol').forEach(t=>{t.value=v;});
  }
  window.nykHolNames=list=>{const o={};(list||[]).forEach(d=>{const n=st.hol.get(d);if(n)o[d]=String(n).slice(0,120);});return o;};
  function load(){
    const s=dash.data('settings');if(s.status!=='ok')return false;
    const r=(s.data.find(x=>x.id==='main'))||s.data[0]||{};
    let hol=r.holidays;if(typeof hol==='string'){try{hol=JSON.parse(hol);}catch(e){hol=hol.split(/[\s,]+/);}}
    let names=r.holiday_names;if(typeof names==='string'){try{names=JSON.parse(names);}catch(e){names={};}}
    st.hol=new Map((Array.isArray(hol)?hol:[]).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).map(d=>[d,(names&&names[d])||THAI[d]||'วันหยุดราชการ']));
    return true;
  }
  const mark=()=>{st.dirty=true;syncText();dash.draw('hol-cal');};
  document.addEventListener('click',ev=>{if(ev.target&&ev.target.closest&&ev.target.closest('#set-save')){syncText();setTimeout(()=>{const bad=document.getElementById('set-bad');if(!bad||bad.hidden){st.dirty=false;dash.draw('hol-cal');}},2000);}},true);

  dash.draw('hol-cal',root=>{
    if(!st.dirty)load();
    root.replaceChildren();
    const el=(tag,cls,txt,p)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;if(p)p.appendChild(e);return e;};
    // แถบเครื่องมือ
    const bar=el('div','hc-bar',null,root);
    const nav=(t,dm,title)=>{const b=el('button','nyk-btn ghost hc-nav',t,bar);b.type='button';b.title=title;b.onclick=()=>{let m=st.m+dm,y=st.y;while(m<1){m+=12;y--;}while(m>12){m-=12;y++;}st.m=m;st.y=y;dash.draw('hol-cal');};};
    nav('◀','-3','ย้อนกลับ 3 เดือน');
    el('b','hc-range',`${TM[st.m-1]} ${st.y+543} – ${TM[(st.m+1)%12]} ${st.m+2>12?st.y+544:st.y+543}`,bar);
    nav('▶','3','ถัดไป 3 เดือน');
    const fy=el('button','nyk-btn ghost',"ไปต้นปีงบ (ต.ค.)",bar);fy.type='button';fy.onclick=()=>{st.y=2026;st.m=10;dash.draw('hol-cal');};
    const nameWrap=el('label','hc-name',null,bar);el('span',null,'ชื่อวันหยุดที่จะเพิ่ม',nameWrap);
    const inp=el('input',null,null,nameWrap);inp.id='hol-name';inp.maxLength=120;inp.placeholder='เช่น วันหยุดราชการเพิ่มเป็นกรณีพิเศษ';
    // 3 เดือน
    const grid=el('div','hc-months',null,root);
    for(let k=0;k<3;k++){
      let m=st.m+k,y=st.y;if(m>12){m-=12;y++;}
      const box=el('div','hc-month',null,grid);
      el('div','hc-mh',`${TM[m-1]} ${y+543}`,box);
      const g=el('div','hc-grid',null,box);
      WD.forEach((w,i)=>el('div','hc-wd'+(i===0||i===6?' we':''),w,g));
      const first=new Date(Date.UTC(y,m-1,1)).getUTCDay(),days=new Date(Date.UTC(y,m,0)).getUTCDate();
      for(let i=0;i<first;i++)el('div','hc-blank',null,g);
      for(let d=1;d<=days;d++){
        const s=ymd(y,m,d),w=(first+d-1)%7,h=st.hol.get(s);
        const b=el('button','hc-day'+(w===0||w===6?' we':'')+(h?' hol':'')+(s===today?' today':''),String(d),g);b.type='button';
        b.title=h?`${thai(s)} · ${h} (คลิกเพื่อยกเลิกวันหยุด)`:(w===0||w===6?`${thai(s)} · เสาร์–อาทิตย์ (ไม่นับเป็นวันทำการอยู่แล้ว)`:`${thai(s)} · คลิกเพื่อกำหนดเป็นวันหยุดราชการ`);
        b.setAttribute('aria-pressed',String(!!h));
        b.onclick=()=>{if(st.hol.has(s))st.hol.delete(s);else{const n=(document.getElementById('hol-name')||{}).value;st.hol.set(s,(n&&n.trim())||THAI[s]||'วันหยุดราชการ (กำหนดเอง)');}mark();};
      }
    }
    // คำอธิบายสี
    const lg=el('div','hc-legend',null,root);
    [['hol','วันหยุดราชการ (ไม่นับเป็นวันทำการ)'],['we','เสาร์–อาทิตย์'],['today','วันนี้']].forEach(([c,t])=>{const s=el('span',null,null,lg);el('i','hc-sw '+c,null,s);s.appendChild(document.createTextNode(t));});
    // รายการวันหยุด
    const list=Array.from(st.hol.entries()).sort((a,b)=>a[0].localeCompare(b[0]));
    const work=list.filter(([d])=>{const w=wday(d);return w!==0&&w!==6;}).length;
    const head=el('div','hc-lh',null,root);
    el('b',null,`วันหยุดที่กำหนด ${list.length} วัน (ตรงวันทำการ ${work} วัน)`,head);
    const acts=el('div','nyk-exp',null,head);
    const b1=el('button','nyk-btn','ใส่วันหยุดราชการไทยทั้งหมด (ปีงบ 2570)',acts);b1.type='button';
    b1.title='เพิ่มวันหยุดราชการไทยปีงบประมาณ 2570 ทั้งหมด (วันที่ที่มีอยู่แล้วคงไว้)';
    b1.onclick=()=>{Object.entries(THAI).forEach(([d,n])=>{if(!st.hol.has(d))st.hol.set(d,n);});mark();};
    const b2=el('button','nyk-btn ghost','ล้างทั้งหมด',acts);b2.type='button';
    let armed=false;b2.onclick=()=>{if(!armed){armed=true;b2.textContent='ยืนยันล้างทั้งหมด';return;}st.hol.clear();mark();};
    if(st.dirty)el('p','nyk-adm bad','มีการเปลี่ยนแปลงที่ยังไม่บันทึก · กด "บันทึกการตั้งค่า" ด้านล่างเพื่อให้มีผลกับการคำนวณ',root);
    const tw=el('div','nyk-tablebox hc-list',null,root);const tb=el('table',null,null,tw);
    const hr=tb.createTHead().insertRow();['วันที่','วัน','ชื่อวันหยุด',''].forEach(h=>el('th',null,h,hr));
    const body=tb.createTBody();
    if(!list.length){const td=body.insertRow().insertCell();td.colSpan=4;td.className='nyk-empty';td.textContent='ยังไม่ได้กำหนดวันหยุด · คลิกวันที่ในปฏิทิน หรือกด "ใส่วันหยุดราชการไทยทั้งหมด"';}
    list.forEach(([d,n])=>{const tr=body.insertRow();const w=wday(d);if(w===0||w===6)tr.className='hc-weekend';
      tr.insertCell().textContent=thai(d);tr.insertCell().textContent=['อาทิตย์','จันทร์','อังคาร','พุธ','พฤหัสบดี','ศุกร์','เสาร์'][w];
      const nc=tr.insertCell();const ni=document.createElement('input');ni.className='hc-ni';ni.value=n;ni.maxLength=120;ni.setAttribute('aria-label','ชื่อวันหยุด '+thai(d));
      ni.onchange=()=>{st.hol.set(d,ni.value.trim()||'วันหยุดราชการ');st.dirty=true;};nc.appendChild(ni);
      const xc=tr.insertCell();const x=document.createElement('button');x.type='button';x.className='nyk-btn ghost hc-x';x.textContent='ลบ';x.title='ยกเลิกวันหยุดนี้';
      x.onclick=()=>{st.hol.delete(d);mark();};xc.appendChild(x);
      tr.onclick=ev=>{if(ev.target.tagName==='INPUT'||ev.target.tagName==='BUTTON')return;const [yy,mm]=d.split('-').map(Number);st.y=yy;st.m=mm;dash.draw('hol-cal');};});
    el('p','nyk-note','หมายเหตุ: วันพืชมงคล (หยุดเฉพาะราชการ) ยังไม่ประกาศวันที่ และวันหยุดเพิ่มเป็นกรณีพิเศษที่ ครม. อาจประกาศภายหลัง ให้ผู้ดูแลคลิกเพิ่มในปฏิทินเมื่อมีประกาศ · วันเสาร์–อาทิตย์ไม่นับเป็นวันทำการอยู่แล้ว',root);
  });
})();
