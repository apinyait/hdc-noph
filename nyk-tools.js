// ===== ส่งออก Excel (.xlsx) และ PDF =====
(function(){
  const enc=new TextEncoder();
  const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
  function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
  function zip(files){ // [{name,data:Uint8Array}] แบบ store
    const parts=[],central=[];let off=0;
    for(const f of files){const nm=enc.encode(f.name),crc=crc32(f.data),n=f.data.length;
      const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint32(14,crc,true);h.setUint32(18,n,true);h.setUint32(22,n,true);h.setUint16(26,nm.length,true);
      parts.push(new Uint8Array(h.buffer),nm,f.data);
      const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint32(16,crc,true);c.setUint32(20,n,true);c.setUint32(24,n,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
      central.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+n;}
    const cs=central.reduce((a,b)=>a+b.length,0);
    const e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
    return new Blob([...parts,...central,new Uint8Array(e.buffer)]);
  }
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
  const colL=i=>{let s='';i++;while(i){const r=(i-1)%26;s=String.fromCharCode(65+r)+s;i=Math.floor((i-1)/26);}return s;};
  function xlsx(title,info,cols,rows){
    const nc=cols.length;let x='';
    const cell=(r,c,v,s,num)=>num&&v!==''&&v!=null?`<c r="${colL(c)}${r}" s="${s}"><v>${v}</v></c>`:`<c r="${colL(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v??'')}</t></is></c>`;
    x+=`<row r="1" ht="30" customHeight="1">${cell(1,0,title,1)}</row><row r="2">${cell(2,0,info,2)}</row>`;
    x+=`<row r="3">${cols.map((c,i)=>cell(3,i,c.label,3)).join('')}</row>`;
    rows.forEach((r,ri)=>{x+=`<row r="${ri+4}">${cols.map((c,i)=>cell(ri+4,i,c.get(r),c.num?(c.dec?6:5):4,c.num)).join('')}</row>`;});
    const widths=cols.map((c,i)=>`<col min="${i+1}" max="${i+1}" width="${c.w||12}" customWidth="1"/>`).join('');
    const sheet=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths}</cols><sheetData>${x}</sheetData><mergeCells count="2"><mergeCell ref="A1:${colL(nc-1)}1"/><mergeCell ref="A2:${colL(nc-1)}2"/></mergeCells></worksheet>`;
    const F='TH SarabunPSK';
    const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.0"/></numFmts><fonts count="4"><font><sz val="16"/><name val="${F}"/></font><font><b/><sz val="20"/><color rgb="FF17694F"/><name val="${F}"/></font><font><sz val="14"/><color rgb="FF587068"/><name val="${F}"/></font><font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="${F}"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF17694F"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FFD6E7DF"/></left><right style="thin"><color rgb="FFD6E7DF"/></right><top style="thin"><color rgb="FFD6E7DF"/></top><bottom style="thin"><color rgb="FFD6E7DF"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf fontId="0"/><xf fontId="1" applyFont="1"/><xf fontId="2" applyFont="1"/><xf fontId="3" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf fontId="0" borderId="1" applyBorder="1"/><xf fontId="0" borderId="1" numFmtId="3" applyBorder="1" applyNumberFormat="1"/><xf fontId="0" borderId="1" numFmtId="164" applyBorder="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
    const files=[
      ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="ข้อมูล" sheetId="1" r:id="rId1"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml',styles],['xl/worksheets/sheet1.xml',sheet]];
    return zip(files.map(([name,s])=>({name,data:enc.encode(s)})));
  }

  // PDF: วาดตารางลงภาพ (รองรับภาษาไทยด้วยฟอนต์ของเครื่อง) แล้วรวมเป็น PDF A4 แนวนอน
  async function pdf(title,info,cols,rows){
    const W=1754,H=1240,pad=70,FONT='"TH SarabunPSK","TH Sarabun New","Sarabun","Leelawadee UI","Tahoma",sans-serif';
    const rowH=38,headH=46,top=pad+110,perPage=Math.max(1,Math.floor((H-top-pad-headH-30)/rowH));
    const pages=[];const total=Math.max(1,Math.ceil(rows.length/perPage));
    const tw=cols.reduce((a,c)=>a+(c.w||12),0);const scale=(W-2*pad)/tw;
    for(let p=0;p<total;p++){
      const cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
      g.fillStyle='#fff';g.fillRect(0,0,W,H);
      g.fillStyle='#17694f';g.font=`bold 44px ${FONT}`;g.textBaseline='top';g.fillText(title,pad,pad);
      g.fillStyle='#587068';g.font=`28px ${FONT}`;g.fillText(info,pad,pad+56);
      let y=top;g.fillStyle='#17694f';g.fillRect(pad,y,W-2*pad,headH);
      const fit=(t,w)=>{t=String(t??'');if(g.measureText(t).width<=w)return t;while(t.length&&g.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…';};
      g.font=`bold 28px ${FONT}`;g.fillStyle='#fff';g.textBaseline='middle';
      let x=pad;cols.forEach(c=>{const w=(c.w||12)*scale;g.textAlign=c.num?'right':'left';g.fillText(fit(c.label,w-16),c.num?x+w-8:x+8,y+headH/2);x+=w;});
      y+=headH;g.font=`27px ${FONT}`;
      rows.slice(p*perPage,(p+1)*perPage).forEach((r,i)=>{
        if(i%2){g.fillStyle='#f1f7f4';g.fillRect(pad,y,W-2*pad,rowH);}
        g.strokeStyle='#d6e7df';g.beginPath();g.moveTo(pad,y+rowH);g.lineTo(W-pad,y+rowH);g.stroke();
        g.fillStyle='#1c2e28';x=pad;
        cols.forEach(c=>{const w=(c.w||12)*scale;let v=c.get(r);if(c.num)v=c.dec?(+v).toLocaleString('th-TH',{minimumFractionDigits:1,maximumFractionDigits:1}):nyk.fmt.format(+v||0);
          g.textAlign=c.num?'right':'left';g.fillText(fit(v,w-16),c.num?x+w-8:x+8,y+rowH/2);x+=w;});
        y+=rowH;});
      g.textAlign='right';g.fillStyle='#587068';g.font=`24px ${FONT}`;g.fillText(`NYK Health Analytics · สสจ.นครนายก · หน้า ${p+1}/${total}`,W-pad,H-pad/2);
      const blob=await new Promise(res=>cv.toBlob(res,'image/jpeg',0.92));
      pages.push(new Uint8Array(await blob.arrayBuffer()));
    }
    const chunks=[];let off=0;const offs=[];
    const add=b=>{const u=typeof b==='string'?enc.encode(b):b;chunks.push(u);off+=u.length;};
    const obj=(n,body)=>{offs[n]=off;add(`${n} 0 obj\n`);body();add('\nendobj\n');};
    add('%PDF-1.4\n');
    const n=pages.length,kids=[];for(let i=0;i<n;i++)kids.push(`${3+i*3} 0 R`);
    obj(1,()=>add('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2,()=>add(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${n} >>`));
    pages.forEach((img,i)=>{const pn=3+i*3;
      obj(pn,()=>add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /XObject << /Im0 ${pn+2} 0 R >> >> /Contents ${pn+1} 0 R >>`));
      const cs='q 842 0 0 595 0 0 cm /Im0 Do Q';
      obj(pn+1,()=>add(`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`));
      obj(pn+2,()=>{add(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`);add(img);add('\nendstream');});
    });
    const xref=off,count=3+n*3;
    let xr=`xref\n0 ${count}\n0000000000 65535 f \n`;for(let i=1;i<count;i++)xr+=String(offs[i]).padStart(10,'0')+' 00000 n \n';
    add(xr+`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(chunks);
  }

  function spec(which){
    const p=dash.params();const ms=(dash.data('monthly').data||[]).map(r=>r.month);
    const scope=[p.month?nyk.mLabel(p.month):'ทุกเดือน',p.amphoe?'อ.'+p.amphoe:'ทุกอำเภอ',p.utype||'ทุกประเภท',p.unit||''].filter(Boolean).join(' · ');
    const lt=(dash.data('latest').data||[])[0];
    const info=`ที่มา: รายงานการนำเข้าข้อมูล HDC · Upload ล่าสุด ${lt?nyk.tLabel(lt.last_upload):'—'} · ตัวกรอง: ${scope}`;
    const base=[{label:'รหัสหน่วย',w:10,get:r=>nyk.code(r.code)},{label:'หน่วยบริการ',w:38,get:r=>r.unit},{label:'ตำบล',w:14,get:r=>r.tambon},{label:'อำเภอ',w:14,get:r=>r.amphoe}];
    const cm=new Map((dash.data('compliance').data||[]).map(r=>[r.unit,r]));
    if(which==='alerts')return {title:'หน่วยบริการที่ไม่ได้ส่งข้อมูล HDC เกินเกณฑ์ จ.นครนายก',info,cols:base.concat([{label:'ส่งล่าสุด',w:20,get:r=>r.last_upload?nyk.tLabel(r.last_upload):'ไม่พบการส่ง'},{label:'ไม่ได้ส่ง (วัน)',w:11,get:r=>r.gap_days==null?'ไม่พบการส่ง':String(r.gap_days)},{label:'% วันทำการที่ส่ง',w:12,num:1,dec:1,get:r=>r.pct_days}]),rows:dash.data('alerts').data||[],name:'แจ้งเตือนหน่วยขาดส่ง',scope:p.month||'ทุกเดือน'};
    if(which==='missing')return {title:'หน่วยบริการที่ไม่มีการนำเข้าข้อมูล HDC จ.นครนายก',info,cols:base,rows:dash.data('missing').data||[],name:'หน่วยที่ไม่มีการนำเข้า',scope:p.month||'ทุกเดือน'};
    const cols=base.concat(ms.map(m=>({label:nyk.mShort(m),w:9,num:1,get:r=>r['m_'+m.replace('-','_')]||0})),
      [{label:'รวม',w:8,num:1,get:r=>r.total},{label:'วันที่ส่ง',w:9,num:1,get:r=>r.days},{label:'% วันทำการที่ส่ง',w:12,num:1,dec:1,get:r=>(cm.get(r.unit)||{pct_days:0}).pct_days},{label:'ความสม่ำเสมอ',w:14,get:r=>(cm.get(r.unit)||{}).status||'—'},{label:'ส่งล่าสุด',w:20,get:r=>nyk.tLabel(r.last_upload)}]);
    return {title:'การส่งข้อมูลเข้า HDC รายหน่วยบริการ แยกเดือน จ.นครนายก',info,cols,rows:dash.data('unit_table').data||[],name:'รายหน่วยบริการแยกเดือน',scope:p.month||'ทุกเดือน'};
  }
  const show=(id,on)=>document.querySelectorAll('#'+id).forEach(e=>{e.hidden=!on;});
  document.querySelectorAll('[data-export]').forEach(btn=>btn.addEventListener('click',async()=>{
    show('exp-fail',false);show('exp-busy',true);btn.disabled=true;
    try{
      const s=spec(btn.dataset.export);const fmt=btn.dataset.fmt;
      const data=fmt==='xlsx'?xlsx(s.title,s.info,s.cols,s.rows):await pdf(s.title,s.info,s.cols,s.rows);
      const dl=await claude.use('downloads');if(!dl)throw new Error('unavailable');
      await dl.save({filename:`NYK_HDC_${s.name}_${s.scope}.${fmt}`,data});
    }catch(e){show('exp-fail',true);}
    finally{show('exp-busy',false);btn.disabled=false;}
  }));
  window.nykExport={xlsx,pdf};
})();
