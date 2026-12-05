// ===== ปุ่ม "สรุปการส่งเข้า HDC (Spreadsheet)": ส่งออก Excel หลายแผ่นงานจากข้อมูลปัจจุบัน =====
(function(){
  const enc=new TextEncoder();
  const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
  const crc32=b=>{let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;};
  function zip(files){
    const parts=[],central=[];let off=0;
    for(const f of files){const nm=enc.encode(f.name),data=enc.encode(f.text),crc=crc32(data),n=data.length;
      const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint32(14,crc,true);h.setUint32(18,n,true);h.setUint32(22,n,true);h.setUint16(26,nm.length,true);
      parts.push(new Uint8Array(h.buffer),nm,data);
      const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint32(16,crc,true);c.setUint32(20,n,true);c.setUint32(24,n,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
      central.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+n;}
    const cs=central.reduce((a,b)=>a+b.length,0);
    const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
    return new Blob([...parts,...central,new Uint8Array(e.buffer)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
  const colL=i=>{let s='';i++;while(i){const r=(i-1)%26;s=String.fromCharCode(65+r)+s;i=Math.floor((i-1)/26);}return s;};
  // สไตล์: 0 ปกติ 1 หัวเรื่อง 2 หัวตาราง 3 ข้อความ 4 จำนวน 5 ร้อยละ 6 รวม(ข้อความ) 7 รวม(จำนวน) 8 ป้ายตัวหนา 9 สำเร็จ 10 รอนำเข้า 11 ไม่สำเร็จ 12 รวม(ร้อยละ) 13 หมายเหตุ
  const ST={'นำเข้าสำเร็จ':9,'รอนำเข้า':10,'นำเข้าไม่สำเร็จ':11};
  function sheetXml(rows,widths,freezeRow){
    let x='';
    rows.forEach((r,ri)=>{const rn=ri+1;let cells='';
      (r||[]).forEach((c,ci)=>{if(c==null||c==='')return;const o=typeof c==='object'?c:{v:c};const s=o.s??(typeof o.v==='number'?4:0);const ref=colL(ci)+rn;
        cells+=typeof o.v==='number'&&isFinite(o.v)?`<c r="${ref}" s="${s}"><v>${o.v}</v></c>`:`<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`;});
      x+=`<row r="${rn}"${ri===0?' ht="30" customHeight="1"':''}>${cells}</row>`;});
    const cols=widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
    const pane=freezeRow?`<pane ySplit="${freezeRow}" topLeftCell="A${freezeRow+1}" activePane="bottomLeft" state="frozen"/>`:'';
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><cols>${cols}</cols><sheetData>${x}</sheetData></worksheet>`;
  }
  function workbook(sheets){
    const F='TH SarabunPSK';
    const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>`+
      `<fonts count="5"><font><sz val="16"/><name val="${F}"/></font><font><b/><sz val="22"/><color rgb="FF17694F"/><name val="${F}"/></font><font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="${F}"/></font><font><b/><sz val="16"/><name val="${F}"/></font><font><sz val="14"/><color rgb="FF587068"/><name val="${F}"/></font></fonts>`+
      `<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>`+
      ['FF17694F','FFE3F2EC','FFD5EDE0','FFF6E7B8','FFF2D2D2'].map(c=>`<fill><patternFill patternType="solid"><fgColor rgb="${c}"/></patternFill></fill>`).join('')+`</fills>`+
      `<borders count="2"><border/><border><left style="thin"><color rgb="FFD6E7DF"/></left><right style="thin"><color rgb="FFD6E7DF"/></right><top style="thin"><color rgb="FFD6E7DF"/></top><bottom style="thin"><color rgb="FFD6E7DF"/></bottom></border></borders>`+
      `<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="14">`+
      `<xf fontId="0"/><xf fontId="1" applyFont="1"/>`+
      `<xf fontId="2" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>`+
      `<xf fontId="0" borderId="1" applyBorder="1"/><xf fontId="0" borderId="1" numFmtId="3" applyBorder="1" applyNumberFormat="1"/><xf fontId="0" borderId="1" numFmtId="164" applyBorder="1" applyNumberFormat="1"/>`+
      `<xf fontId="3" fillId="3" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/><xf fontId="3" fillId="3" borderId="1" numFmtId="3" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/>`+
      `<xf fontId="3" applyFont="1"/>`+
      `<xf fontId="0" fillId="4" borderId="1" applyFill="1" applyBorder="1"/><xf fontId="0" fillId="5" borderId="1" applyFill="1" applyBorder="1"/><xf fontId="0" fillId="6" borderId="1" applyFill="1" applyBorder="1"/>`+
      `<xf fontId="3" fillId="3" borderId="1" numFmtId="164" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/><xf fontId="4" applyFont="1"/>`+
      `</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const files=[
      {name:'[Content_Types].xml',text:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
        sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>'},
      {name:'_rels/.rels',text:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'},
      {name:'xl/workbook.xml',text:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+
        sheets.map((s,i)=>`<sheet name="${esc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>'},
      {name:'xl/_rels/workbook.xml.rels',text:'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
        sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')+
        `<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`},
      {name:'xl/styles.xml',text:styles}
    ].concat(sheets.map((s,i)=>({name:`xl/worksheets/sheet${i+1}.xml`,text:sheetXml(s.rows,s.widths,s.freeze)})));
    return zip(files);
  }

  const D=id=>{const d=dash.data(id);return d.status==='ok'&&Array.isArray(d.data)?d.data:[];};
  const H=a=>a.map(v=>({v,s:2}));
  const T=(v)=>({v,s:3});const N=(v)=>({v:+v||0,s:4});const PC=(v)=>({v:(+v||0)/100,s:5});
  const code=c=>nyk.code(c);

  function build(){
    const p=dash.params();
    const uploads=D('uploads'),units=D('units');
    if(!uploads.length||!units.length)throw new Error('nodata');
    const up=nykScope(uploads,p),upNoStatus=nykScope(uploads,p,{status:true});
    const lt=D('latest')[0];
    const scope=[p.month?nyk.mLabel(p.month):'ทุกเดือน',p.amphoe?'อ.'+p.amphoe:'ทุกอำเภอ',p.utype||'ทุกประเภท',p.unit||'',p.status?'สถานะ: '+p.status:''].filter(Boolean).join(' · ');
    const now=new Date();const made=now.toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short'});
    const info=`ที่มา: รายงานผลการนำเข้าข้อมูล HDC · Upload ล่าสุด ${lt?nyk.tLabel(lt.last_upload):'—'} · ตัวกรอง: ${scope} · จัดทำ ${made}`;
    const ss=D('status_sum'),amp=D('amp_summary'),mo=D('monthly'),miss=D('missing'),kpi=D('kpi')[0]||{};
    const by=Object.fromEntries(ss.map(r=>[r.status,r]));const tot=ss.length?ss[0].total:0;
    const rows=[];const push=r=>rows.push(r);
    push([{v:'สรุปข้อมูลการส่งเข้า HDC ของหน่วยบริการ จ.นครนายก',s:1}]);push([{v:info,s:13}]);push([]);
    const U=amp.reduce((s,r)=>s+r.units,0),US=amp.reduce((s,r)=>s+r.units_sent,0);
    [['จำนวนรายการทั้งหมด (ครั้ง)',tot],['นำเข้าสำเร็จ',(by['นำเข้าสำเร็จ']||{}).uploads||0],['รอนำเข้า',(by['รอนำเข้า']||{}).uploads||0],['นำเข้าไม่สำเร็จ',(by['นำเข้าไม่สำเร็จ']||{}).uploads||0],
     ['หน่วยบริการทั้งหมด',U],['หน่วยที่ส่งข้อมูลแล้ว',US],['หน่วยที่ยังไม่ส่งข้อมูล',U-US]].forEach(([l,v])=>push([{v:l,s:8},N(v)]));
    push([{v:'ความครอบคลุมการส่ง',s:8},PC(U?US/U*100:0)]);
    if(kpi.avg_days!=null)push([{v:'วันที่ส่งเฉลี่ยต่อหน่วย (วัน)',s:8},{v:kpi.avg_days,s:3}]);
    push([]);
    push([{v:'จำนวนรายการรายเดือน',s:8}]);push(H(['เดือน','จำนวนรายการ','หน่วยที่ส่ง','ความครอบคลุม','หมายเหตุ']));
    mo.forEach(m=>push([T(nyk.mLabel(m.month)),N(m.uploads),N(m.units_sent),PC(m.pct_sent),T(m.full_month?'ครบเดือน':`ข้อมูล ${nyk.dLabel(m.data_from)} – ${nyk.dLabel(m.data_to)} ยังไม่ครบเดือน`)]));
    push([{v:'รวม',s:6},{v:mo.reduce((s,m)=>s+m.uploads,0),s:7},{v:'',s:6},{v:'',s:6},{v:'',s:6}]);push([]);
    push([{v:'สถานะการนำเข้าข้อมูล',s:8}]);push(H(['สถานะ','จำนวนรายการ','ร้อยละ','จำนวนหน่วยบริการ']));
    ss.forEach(r=>push([{v:r.status,s:ST[r.status]??3},N(r.uploads),PC(r.pct),N(r.units)]));
    push([{v:'รวม',s:6},{v:tot,s:7},{v:tot?1:0,s:12},{v:'',s:6}]);push([]);
    push([{v:'สรุปรายอำเภอ',s:8}]);push(H(['อำเภอ','หน่วยบริการ','หน่วยที่ส่งแล้ว','ความครอบคลุม','จำนวนครั้ง','นำเข้าสำเร็จ','รอนำเข้า','นำเข้าไม่สำเร็จ','ส่งล่าสุด']));
    amp.forEach(r=>push([T('อ.'+r.amphoe),N(r.units),N(r.units_sent),PC(r.pct_sent),N(r.uploads),N(r.success),N(r.pending),N(r.fail),T(nyk.tLabel(r.last_upload))]));
    const s=k=>amp.reduce((a,r)=>a+r[k],0);
    push([{v:'รวมทั้งจังหวัด',s:6},{v:s('units'),s:7},{v:s('units_sent'),s:7},{v:U?US/U:0,s:12},{v:s('uploads'),s:7},{v:s('success'),s:7},{v:s('pending'),s:7},{v:s('fail'),s:7},{v:'',s:6}]);push([]);
    push([{v:`หน่วยบริการที่ไม่มีการนำเข้าในช่วงที่เลือก (${miss.length} หน่วย)`,s:8}]);push(H(['รหัสหน่วย','หน่วยบริการ','ตำบล','อำเภอ']));
    if(!miss.length)push([T('ทุกหน่วยมีการนำเข้าข้อมูล')]);
    miss.forEach(r=>push([T(code(r.code)),T(r.unit),T(r.tambon),T(r.amphoe)]));
    const sum={name:'สรุป',rows,widths:[34,16,16,15,40,14,12,15,22]};

    // รายหน่วยบริการ
    const months=mo.map(m=>m.month);const ut=D('unit_table');
    const cm=new Map(D('compliance').map(r=>[r.unit,r]));
    const pend=d3.rollup(upNoStatus.filter(r=>r.status==='รอนำเข้า'),v=>v.length,r=>r.unit);
    const urows=[[{v:'รายหน่วยบริการ แยกเดือน',s:1}],[{v:info,s:13}],H(['รหัสหน่วย','หน่วยบริการ','ประเภท','อำเภอ',...months.map(m=>nyk.mShort(m)),'รวม','วันที่ส่ง','% วันทำการที่ส่ง','ความสม่ำเสมอ','รอนำเข้า','ส่งล่าสุด'])];
    ut.forEach(r=>{const c=cm.get(r.unit);urows.push([T(code(r.code)),T(r.unit),T(r.unit_type),T(r.amphoe),...months.map(m=>N(r['m_'+m.replace('-','_')]||0)),N(r.total),N(r.days),PC(c?c.pct_days:0),T(c?c.status:'—'),N(pend.get(r.unit)||0),T(nyk.tLabel(r.last_upload))]);});
    const unitS={name:'รายหน่วยบริการ',rows:urows,widths:[11,44,12,15,...months.map(()=>10),9,10,14,15,10,22],freeze:3};

    // รายการนำเข้า และรอนำเข้า
    const list=(arr,title)=>{const r=[[{v:title,s:1}],[{v:info,s:13}],H(['ลำดับ','วันเวลาอัปโหลด','รหัสหน่วย','หน่วยบริการ','ตำบล','อำเภอ','สถานะการนำเข้า'])];
      arr.slice().sort((a,b)=>a.upload_at<b.upload_at?1:a.upload_at>b.upload_at?-1:0).forEach((x,i)=>r.push([N(i+1),T(nyk.tLabel(x.upload_at)),T(code(x.code)),T(x.unit),T(x.tambon),T(x.amphoe),{v:x.status,s:ST[x.status]??3}]));
      if(!arr.length)r.push([T('ไม่มีรายการ')]);return r;};
    const logS={name:'รายการนำเข้า',rows:list(up,`รายการนำเข้าข้อมูลทั้งหมด (${up.length} รายการ)`),widths:[8,22,11,44,15,15,17],freeze:3};
    const pe=upNoStatus.filter(r=>r.status==='รอนำเข้า');
    const peS={name:'รอนำเข้า',rows:list(pe,`รายการที่รอนำเข้า (${pe.length} รายการ) · ใช้ติดตามกับหน่วยบริการที่เกี่ยวข้อง`),widths:[8,22,11,44,15,15,17],freeze:3};
    return {blob:workbook([sum,logS,unitS,peS]),name:`สรุปการส่งเข้า_HDC_นครนายก_${p.month||'ทุกเดือน'}${p.amphoe?'_อ.'+p.amphoe:''}.xlsx`};
  }

  const show=(id,on)=>document.querySelectorAll('#'+id).forEach(e=>{e.hidden=!on;});
  document.querySelectorAll('[data-hdc-sheet]').forEach(btn=>btn.addEventListener('click',async()=>{
    show('sum-fail',false);show('sum-busy',true);btn.disabled=true;
    try{const {blob,name}=build();const dl=await claude.use('downloads');if(!dl)throw new Error('unavailable');await dl.save({filename:name,data:blob});}
    catch(e){if(!e||e.code!=='declined')show('sum-fail',true);}
    finally{show('sum-busy',false);btn.disabled=false;}
  }));
})();
