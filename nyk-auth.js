// ===== สมาชิกและการเข้าสู่ระบบหน้าผู้ดูแล (เชื่อม Google Apps Script + Google Sheets) =====
(function(){
  const TK='nyk-admin-token';
  const $=id=>document.getElementById(id);
  const ss={get(k){try{return sessionStorage.getItem(k);}catch(e){return null;}},set(k,v){try{sessionStorage.setItem(k,v);}catch(e){}},del(k){try{sessionStorage.removeItem(k);}catch(e){}}};
  const el=(tag,cls,txt,p)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;if(p)p.appendChild(e);return e;};
  const ROLE={admin:'ผู้ดูแลระบบ',editor:'ผู้นำเข้าข้อมูล'};
  const STATUS={pending:'รออนุมัติ',approved:'อนุมัติแล้ว',rejected:'ไม่อนุมัติ',disabled:'ระงับการใช้งาน'};
  const SCOLOR={pending:'#c9962e',approved:'#4f9a76',rejected:'#7b8794',disabled:'#c26466'};
  let API='',user=null;

  async function api(action,data){
    if(!API)throw new Error('ยังไม่ได้ตั้งค่าที่อยู่ระบบสมาชิก');
    const body=Object.assign({action},data||{});const t=ss.get(TK);if(t&&!body.token)body.token=t;
    let r;
    try{r=await fetch(API,{method:'POST',body:JSON.stringify(body),redirect:'follow',cache:'no-store'});}
    catch(e){throw new Error('เชื่อมต่อระบบสมาชิกไม่ได้ ตรวจสอบอินเทอร์เน็ต');}
    let j;try{j=await r.json();}catch(e){throw new Error('ระบบสมาชิกตอบกลับไม่ถูกต้อง');}
    if(!j.ok){if(j.code==='auth'&&action!=='login'&&action!=='me')leave(j.error);const e=new Error(j.error||'ไม่สำเร็จ');e.code=j.code;throw e;}
    return j;
  }
  window.nykLog=(what,detail)=>{if(user)api('log',{what,detail:String(detail||'').slice(0,300)}).catch(()=>{});};
  window.nykRole=()=>user&&user.role;
  window.nykApi=(a,d)=>api(a,d);

  const screens=['auth-loading','auth-noapi','auth-login'];
  function show(which){screens.forEach(id=>{const e=$(id);if(e)e.hidden=id!==which;});
    const app=$('admin-app');if(app)app.hidden=which!==null;document.querySelectorAll('[data-auth-only]').forEach(e=>{e.hidden=which!==null;});}
  function msg(id,text,good){const m=$(id);if(!m)return;m.textContent=text||'';m.className='nyk-adm '+(good?'good':'bad');m.hidden=!text;}

  function enter(u){
    user=u;show(null);
    $('who').textContent=`👤 ${u.fullname} · ${ROLE[u.role]||u.role}`;
    document.querySelectorAll('[data-role="admin"]').forEach(e=>{e.hidden=u.role!=='admin';});
    if(u.role==='admin'){loadUsers();loadAudit();}
    document.dispatchEvent(new Event('nyk-login'));dash.draw('admin-batches');
  }
  function leave(text){user=null;ss.del(TK);show('auth-login');tab('login');msg('login-msg',text||'');const p=$('login-pass');if(p)p.value='';}

  function tab(which){['login','register'].forEach(t=>{$('tab-'+t).classList.toggle('on',t===which);$('tab-'+t).setAttribute('aria-selected',String(t===which));$('pane-'+t).hidden=t!==which;});}
  async function busy(btn,fn){btn.disabled=true;try{await fn();}finally{btn.disabled=false;}}

  async function doLogin(ev){
    ev.preventDefault();msg('login-msg','');
    await busy($('login-btn'),async()=>{
      try{const j=await api('login',{username:$('login-user').value,password:$('login-pass').value});
        ss.set(TK,j.token);$('login-pass').value='';enter(j.user);}
      catch(e){msg('login-msg',e.message);$('login-pass').value='';}
    });
  }
  function policy(u,p){
    if(p.length<12)return 'รหัสผ่านอย่างน้อย 12 ตัวอักษร';
    if(!/[a-z]/.test(p)||!/[A-Z]/.test(p)||!/\d/.test(p)||!/[^A-Za-z0-9]/.test(p))return 'รหัสผ่านต้องมีตัวพิมพ์เล็ก ตัวพิมพ์ใหญ่ ตัวเลข และอักขระพิเศษ';
    if(u&&p.toLowerCase().includes(u.trim().toLowerCase()))return 'รหัสผ่านต้องไม่มีชื่อผู้ใช้อยู่ในนั้น';
    return '';
  }
  async function doRegister(ev){
    ev.preventDefault();msg('reg-msg','');
    const f=k=>$('reg-'+k).value;
    if(!/^[A-Za-z0-9._-]{4,32}$/.test(f('user').trim()))return msg('reg-msg','ชื่อผู้ใช้ 4–32 ตัว ใช้ a–z 0–9 . _ - ได้');
    const bad=policy(f('user'),f('pass'))||(f('pass')!==f('pass2')?'รหัสผ่านทั้งสองช่องไม่ตรงกัน':'');if(bad)return msg('reg-msg',bad);
    if(!$('reg-consent').checked)return msg('reg-msg','กรุณายินยอมให้เก็บข้อมูลเพื่อใช้ยืนยันตัวตน');
    await busy($('reg-btn'),async()=>{
      try{const j=await api('register',{username:f('user'),password:f('pass'),fullname:f('name'),position:f('pos'),unit:f('unit'),email:f('email'),phone:f('phone'),consent:true});
        $('reg-form').reset();msg('reg-msg',j.message,true);}
      catch(e){msg('reg-msg',e.message);}
    });
  }
  async function doChange(){
    msg('chg-msg','');const o=$('chg-old').value,n=$('chg-new').value,n2=$('chg-new2').value;
    const bad=policy(user&&user.username,n)||(n!==n2?'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน':'');if(bad)return msg('chg-msg',bad);
    await busy($('chg-btn'),async()=>{
      try{const j=await api('changePassword',{old:o,new:n});['chg-old','chg-new','chg-new2'].forEach(id=>{$(id).value='';});msg('chg-msg',j.message,true);}
      catch(e){msg('chg-msg',e.message);}
    });
  }

  // ---------- จัดการสมาชิก (ผู้ดูแลระบบ) ----------
  async function loadUsers(){
    const tb=$('users-body');tb.replaceChildren();const m=el('td','nyk-empty','กำลังโหลด…',tb.insertRow());m.colSpan=7;
    try{const j=await api('users');tb.replaceChildren();
      const order={pending:0,approved:1,disabled:2,rejected:3};
      j.users.sort((a,b)=>(order[a.status]-order[b.status])||String(b.created_at).localeCompare(String(a.created_at)));
      const pend=j.users.filter(u=>u.status==='pending').length;$('pend-n').textContent=pend?`รออนุมัติ ${pend} คน`:'';$('pend-n').hidden=!pend;
      if(!j.users.length){const td=el('td','nyk-empty','ยังไม่มีสมาชิก',tb.insertRow());td.colSpan=7;return;}
      j.users.forEach(u=>{const tr=tb.insertRow();
        const c=t=>el('td',null,t,tr);
        const who=c(null);el('b',null,u.fullname,who);el('div','nyk-note',`${u.username} · ${u.email}${u.phone?' · '+u.phone:''}`,who);
        c(u.position);c(u.unit);
        const st=c(null);const sp=el('span','nyk-lv',STATUS[u.status]||u.status,st);sp.style.background=SCOLOR[u.status]||'#7b8794';
        c(ROLE[u.role]||u.role);
        c(u.created_at?new Date(u.created_at).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'}):'—');
        const act=c(null);act.className='nyk-acts';
        const b=(t,cls,fn)=>{const x=el('button','nyk-btn '+(cls||''),t,act);x.type='button';x.onclick=()=>busy(x,async()=>{try{await fn();await loadUsers();loadAudit();}catch(e){alertMsg(e.message);}});return x;};
        const mine=user&&u.username===user.username;
        if(u.status!=='approved'){
          b('✓ อนุมัติ (ผู้นำเข้าข้อมูล)','',()=>api('setRole',{username:u.username,role:'editor'}).then(()=>api('setStatus',{username:u.username,status:'approved'})));
          b('✓ อนุมัติเป็นผู้ดูแลระบบ','ghost',()=>api('setRole',{username:u.username,role:'admin'}).then(()=>api('setStatus',{username:u.username,status:'approved'})));}
        if(u.status==='pending')b('✕ ไม่อนุมัติ','ghost',()=>api('setStatus',{username:u.username,status:'rejected'}));
        if(u.status==='approved'&&!mine){
          b(u.role==='admin'?'เปลี่ยนเป็นผู้นำเข้าข้อมูล':'เปลี่ยนเป็นผู้ดูแลระบบ','ghost',()=>api('setRole',{username:u.username,role:u.role==='admin'?'editor':'admin'}));
          b('ระงับการใช้งาน','ghost',()=>api('setStatus',{username:u.username,status:'disabled'}));}
        if(mine)el('span','nyk-note','(บัญชีของคุณ)',act);
      });
    }catch(e){tb.replaceChildren();const td=el('td','nyk-empty',e.message,tb.insertRow());td.colSpan=7;}
  }
  function alertMsg(t){msg('users-msg',t);setTimeout(()=>msg('users-msg',''),6000);}
  async function loadAudit(){
    const tb=$('audit-body');if(!tb)return;
    try{const j=await api('audit');tb.replaceChildren();
      if(!j.audit.length){const td=el('td','nyk-empty','ยังไม่มีรายการ',tb.insertRow());td.colSpan=5;return;}
      j.audit.forEach(a=>{const tr=tb.insertRow();const d=new Date(a.at);
        [isNaN(d)?a.at:d.toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'medium'}),a.username,a.action,a.detail,a.result].forEach(v=>el('td',null,String(v??''),tr));
        if(/fail|blocked|denied/.test(a.result))tr.className='zero';});
    }catch(e){}
  }

  window.addEventListener('DOMContentLoaded',async()=>{
    show('auth-loading');
    $('login-form').addEventListener('submit',doLogin);
    $('reg-form').addEventListener('submit',doRegister);
    $('tab-login').addEventListener('click',()=>tab('login'));$('tab-register').addEventListener('click',()=>tab('register'));
    $('chg-btn').addEventListener('click',doChange);
    $('logout-btn').addEventListener('click',async()=>{try{await api('logout');}catch(e){}leave('ออกจากระบบแล้ว');});
    $('users-reload').addEventListener('click',()=>{loadUsers();loadAudit();});
    try{const r=await fetch('api-config.json',{cache:'no-store'});const c=r.ok?await r.json():{};API=String(c.api_url||'').trim();}catch(e){}
    const okUrl=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(API)||(window.NYK_TEST_API&&API===window.NYK_TEST_API);
    if(!okUrl){API='';show('auth-noapi');return;}
    if(ss.get(TK)){try{const j=await api('me');enter(j.user);return;}catch(e){}}
    leave('');
  });
})();
