// ===== ตัวรันแดชบอร์ดแบบเว็บคงที่ (สำหรับ GitHub Pages) =====
// ทำหน้าที่แทนระบบแดชบอร์ดของ Claude: โหลดข้อมูลจากโฟลเดอร์ data/ คำนวณ และวาดส่วนต่าง ๆ ของหน้า
(function(){
  const calcs=new Map(), draws=new Map(), dataCbs=[], results=new Map(), datasets=new Map();
  const DEFAULT_PARAMS={amphoe:'',month:'',unit:'',utype:'',status:''};
  let params=Object.assign({},DEFAULT_PARAMS), ready=false, pending=false;

  // อ่านตัวกรองจาก URL (?month=2026-11&amphoe=...) เพื่อแชร์ลิงก์มุมมองเดียวกันได้
  try{const q=new URLSearchParams(location.search);for(const k of Object.keys(DEFAULT_PARAMS))if(q.has(k))params[k]=q.get(k);}catch(e){}
  const writeHash=()=>{try{const q=new URLSearchParams();for(const [k,v] of Object.entries(params))if(v)q.set(k,v);
    const h=q.toString();history.replaceState(null,'',location.pathname+(h?'?'+h:'')+location.hash);}catch(e){}};

  function order(){
    const seen=new Set(),out=[];
    const visit=n=>{if(seen.has(n)||!calcs.has(n))return;seen.add(n);calcs.get(n).inputs.forEach(visit);out.push(n);};
    calcs.forEach((_,n)=>visit(n));return out;
  }
  function compute(){
    results.clear();
    datasets.forEach((v,k)=>results.set(k,{status:'ok',data:v}));
    for(const n of order()){
      const c=calcs.get(n);const ins=c.inputs.map(i=>results.get(i));
      if(ins.some(x=>!x||x.status!=='ok')){results.set(n,{status:ins.some(x=>x&&x.status==='error')?'error':'loading',data:null});continue;}
      try{results.set(n,{status:'ok',data:c.fn(...ins.map(x=>x.data))});}
      catch(e){console.error('calc '+n,e);results.set(n,{status:'error',data:null,error:String(e)});}
    }
  }
  function drawOne(name){
    const d=draws.get(name);if(!d)return;
    document.querySelectorAll('[data-draw="'+name+'"]').forEach(el=>{
      try{if(typeof d==='function')d(el);else{if(!el.__mounted){el.__state=d.mount?d.mount(el):{};el.__mounted=true;}d.update(el,el.__state);}}
      catch(e){console.error('draw '+name,e);}
    });
  }
  function render(){pending=false;if(!ready)return;compute();draws.forEach((_,n)=>drawOne(n));dataCbs.forEach(cb=>{try{cb();}catch(e){console.error(e);}});}
  const schedule=()=>{if(!pending){pending=true;requestAnimationFrame(render);}};

  window.dash={
    calc(name,spec){calcs.set(name,{inputs:spec.inputs||[],fn:spec.fn});schedule();},
    draw(name,fn){if(fn===undefined){if(ready)drawOne(name);return;}draws.set(name,fn);if(ready)drawOne(name);},
    data(id){return results.get(id)||{status:ready?'error':'loading',data:null};},
    params(){return Object.assign({},params);},
    setParams(o){Object.assign(params,o||{});writeHash();schedule();},
    resetParams(){params=Object.assign({},DEFAULT_PARAMS);writeHash();schedule();},
    onData(cb){dataCbs.push(cb);},
    // ใช้ในหน้าผู้ดูแล: แทนชุดข้อมูลในหน่วยความจำ เพื่อดูผลก่อนดาวน์โหลดไฟล์
    setData(name,data){datasets.set(name,data);schedule();}
  };

  // ดาวน์โหลดไฟล์ในเครื่องผู้ใช้ (แทนบริการดาวน์โหลดของ Claude)
  const downloads={async save({filename,data}){const blob=data instanceof Blob?data:new Blob([data]);
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);}};
  window.claude={async use(name){return name==='downloads'?downloads:null;}};

  // CSV → แถว (ทุกค่าเป็นข้อความ เพื่อคงเลข 0 นำหน้ารหัสหน่วยบริการ)
  function csv(text){
    text=text.replace(/^﻿/,'');const rows=[];let row=[],f='',q=false;
    for(let i=0;i<text.length;i++){const c=text[i];
      if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
      else if(c==='"')q=true;else if(c===','){row.push(f);f='';}
      else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f='';}
      else f+=c;}
    if(f!==''||row.length){row.push(f);rows.push(row);}
    const [h,...body]=rows.filter(r=>r.some(v=>v!==''));
    return body.map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]??''])));
  }
  const get=async(p,kind)=>{const r=await fetch(p,{cache:'no-cache'});if(!r.ok)throw new Error(p+' '+r.status);return kind==='csv'?csv(await r.text()):r.json();};

  const API_RE=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;
  async function apiUrl(){try{const r=await fetch('api-config.json',{cache:'no-store'});if(!r.ok)return '';const c=await r.json();const u=String(c.api_url||'').trim();
    return API_RE.test(u)||window.NYK_TEST_API===u?u:'';}catch(e){return '';}}
  // โหลดจาก Google Sheets (ข้อมูลหลัก) · ถ้าไม่ได้ ใช้ไฟล์สำรองบน GitHub
  async function loadGoogle(u){
    const ctl=new AbortController();const to=setTimeout(()=>ctl.abort(),15000);
    try{const r=await fetch(u+'?action=data&t='+Date.now(),{cache:'no-store',redirect:'follow',signal:ctl.signal});const j=await r.json();
      if(!j.ok||!Array.isArray(j.units)||!j.units.length)throw new Error(j.error||'ยังไม่มีข้อมูลใน Google Sheets');return j;}
    finally{clearTimeout(to);}
  }
  async function load(){
    const u=await apiUrl();let src='github',err='';
    if(u){try{const j=await loadGoogle(u);
        datasets.set('seed',[]);datasets.set('units',j.units.map(x=>Object.assign({id:x.code},x)));
        datasets.set('batches',j.batches||[]);datasets.set('settings',[Object.assign({id:'main'},j.settings||{})]);datasets.set('audit',[]);
        src='google';}
      catch(e){err=String(e&&e.message||e);console.warn('Google Sheets',e);}}
    if(src==='github'){
      const [seed,units,batches,settings]=await Promise.all([get('seed.csv','csv'),get('units.csv','csv'),get('batches.json'),get('settings.json')]);
      datasets.set('seed',seed);datasets.set('units',units.map(x=>Object.assign({id:x.code},x)));
      datasets.set('batches',batches);datasets.set('settings',[Object.assign({id:'main'},settings)]);datasets.set('audit',[]);
    }
    window.nykSource={src,api:u,err};
    document.querySelectorAll('[data-source-note]').forEach(e=>{e.textContent=src==='google'?'Google Sheets (ข้อมูลล่าสุด)':(u?'ไฟล์สำรองบน GitHub (เชื่อม Google Sheets ไม่ได้)':'ไฟล์บน GitHub');});
    document.querySelectorAll('[data-fallback-warn]').forEach(e=>{e.hidden=!(u&&src!=='google');});
  }
  window.dash.reload=async()=>{try{await load();}catch(e){console.error(e);}schedule();};

  window.addEventListener('DOMContentLoaded',async()=>{
    try{await load();}
    catch(e){console.error('โหลดข้อมูลไม่สำเร็จ',e);['seed','units','batches','settings','audit'].forEach(k=>{if(!datasets.has(k))datasets.set(k,[]);});
      const b=document.getElementById('load-error');if(b)b.hidden=false;}
    ready=true;render();
  });
})();
