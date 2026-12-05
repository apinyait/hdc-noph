// ===== เข้าสู่ระบบหน้าผู้ดูแล (ฉบับ GitHub Pages) =====
// เก็บเฉพาะค่าแฮช PBKDF2-SHA256 ของ "ชื่อผู้ใช้:รหัสผ่าน" ในไฟล์ admin-auth.json ไม่มีรหัสผ่านจริงในไฟล์ใด
(function(){
  const KEY='nyk-admin-session',IDLE_MIN=30,MAX_FAIL=5,LOCK_MIN=5,ITER=210000;
  const $=id=>document.getElementById(id);
  const enc=new TextEncoder();
  const b64=buf=>btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  async function derive(user,pass,salt,iter){
    const key=await crypto.subtle.importKey('raw',enc.encode(user.trim().toLowerCase()+':'+pass),'PBKDF2',false,['deriveBits']);
    return b64(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:iter},key,256));
  }
  const same=(a,b)=>{if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;};
  const ss={get(k){try{return sessionStorage.getItem(k);}catch(e){return null;}},set(k,v){try{sessionStorage.setItem(k,v);}catch(e){}},del(k){try{sessionStorage.removeItem(k);}catch(e){}}};

  let auth=null,timer=null;
  const show=which=>{['auth-login','auth-setup','auth-loading'].forEach(id=>{const e=$(id);if(e)e.hidden=id!==which;});
    const app=$('admin-app');if(app)app.hidden=which!==null;document.querySelectorAll('[data-auth-only]').forEach(e=>{e.hidden=which!==null;});};
  function enter(){ss.set(KEY,String(Date.now()));show(null);arm();}
  function leave(msg){ss.del(KEY);clearTimeout(timer);show('auth-login');const m=$('login-msg');if(m){m.textContent=msg||'';m.hidden=!msg;}const p=$('login-pass');if(p)p.value='';}
  function arm(){clearTimeout(timer);timer=setTimeout(()=>leave('ออกจากระบบอัตโนมัติ เนื่องจากไม่มีการใช้งานเกิน '+IDLE_MIN+' นาที'),IDLE_MIN*60000);}
  ['click','keydown','touchstart'].forEach(ev=>document.addEventListener(ev,()=>{if(ss.get(KEY)){ss.set(KEY,String(Date.now()));arm();}},{passive:true}));

  const locked=()=>{const u=+ss.get('nyk-lock')||0;return u>Date.now()?u:0;};
  async function login(ev){
    ev.preventDefault();const m=$('login-msg');m.hidden=true;
    const lk=locked();if(lk){m.textContent=`ใส่รหัสผิดเกิน ${MAX_FAIL} ครั้ง กรุณารอ ${Math.ceil((lk-Date.now())/60000)} นาที`;m.hidden=false;return;}
    const u=$('login-user').value,p=$('login-pass').value;if(!u||!p)return;
    $('login-btn').disabled=true;
    try{const h=await derive(u,p,unb64(auth.salt),auth.iterations||ITER);
      if(same(h,auth.hash)){ss.del('nyk-fail');enter();return;}
      const n=(+ss.get('nyk-fail')||0)+1;ss.set('nyk-fail',String(n));
      if(n>=MAX_FAIL){ss.set('nyk-lock',String(Date.now()+LOCK_MIN*60000));ss.del('nyk-fail');m.textContent=`ใส่รหัสผิดเกิน ${MAX_FAIL} ครั้ง ระงับการเข้าสู่ระบบ ${LOCK_MIN} นาที`;}
      else m.textContent=`ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง (เหลือ ${MAX_FAIL-n} ครั้ง)`;
      m.hidden=false;$('login-pass').value='';
    }catch(e){m.textContent='เบราว์เซอร์นี้ไม่รองรับการตรวจรหัสผ่าน กรุณาใช้ Chrome, Edge หรือ Safari รุ่นใหม่ ผ่าน https';m.hidden=false;}
    finally{$('login-btn').disabled=false;}
  }

  // สร้างไฟล์ admin-auth.json (ตั้งรหัสครั้งแรก หรือเปลี่ยนรหัส)
  function policy(u,p){
    if(!/^[A-Za-z0-9._-]{4,32}$/.test(u.trim()))return 'ชื่อผู้ใช้ 4–32 ตัว ใช้ a–z 0–9 . _ - ได้';
    if(p.length<12)return 'รหัสผ่านอย่างน้อย 12 ตัวอักษร';
    if(!/[a-z]/.test(p)||!/[A-Z]/.test(p)||!/\d/.test(p)||!/[^A-Za-z0-9]/.test(p))return 'รหัสผ่านต้องมีตัวพิมพ์เล็ก ตัวพิมพ์ใหญ่ ตัวเลข และอักขระพิเศษ';
    if(p.toLowerCase().includes(u.trim().toLowerCase()))return 'รหัสผ่านต้องไม่มีชื่อผู้ใช้อยู่ในนั้น';
    return '';
  }
  async function makeAuth(prefix){
    const m=$(prefix+'-msg');m.hidden=true;m.className='nyk-adm bad';
    const u=$(prefix+'-user').value,p=$(prefix+'-pass').value,p2=$(prefix+'-pass2').value;
    const bad=policy(u,p)||(p!==p2?'รหัสผ่านทั้งสองช่องไม่ตรงกัน':'');
    if(bad){m.textContent=bad;m.hidden=false;return;}
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const obj={configured:true,algorithm:'PBKDF2-SHA256',iterations:ITER,salt:b64(salt),hash:await derive(u,p,salt,ITER),updated_at:new Date().toISOString()};
    const dl=await claude.use('downloads');await dl.save({filename:'admin-auth.json',data:new Blob([JSON.stringify(obj,null,1)],{type:'application/json'})});
    [prefix+'-pass',prefix+'-pass2'].forEach(id=>{$(id).value='';});
    m.className='nyk-adm good';m.textContent='ดาวน์โหลด admin-auth.json แล้ว · อัปโหลดขึ้น GitHub แทนไฟล์เดิม รอ 1–2 นาทีแล้วเข้าสู่ระบบด้วยชื่อผู้ใช้และรหัสผ่านใหม่';m.hidden=false;
  }

  window.addEventListener('DOMContentLoaded',async()=>{
    show('auth-loading');
    $('login-form').addEventListener('submit',login);
    $('setup-btn').addEventListener('click',()=>makeAuth('setup'));
    $('chg-btn').addEventListener('click',()=>makeAuth('chg'));
    $('logout-btn').addEventListener('click',()=>leave('ออกจากระบบแล้ว'));
    if(!window.crypto||!crypto.subtle){show('auth-login');const m=$('login-msg');m.textContent='ต้องเปิดผ่าน https และใช้เบราว์เซอร์รุ่นใหม่';m.hidden=false;$('login-btn').disabled=true;return;}
    try{const r=await fetch('admin-auth.json',{cache:'no-store'});auth=r.ok?await r.json():{configured:false};}catch(e){auth={configured:false};}
    if(!auth||!auth.configured||!auth.hash||!auth.salt){show('auth-setup');return;}
    const t=+ss.get(KEY)||0;
    if(t&&Date.now()-t<IDLE_MIN*60000)enter();else leave('');
  });
})();
