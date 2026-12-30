import JSZip from 'jszip';

export type Sheet = {title:string;rows:(string|number|null)[][]};
const xml = (v:string) => v.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'')
  .replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const office='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const spreadsheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationships=(items:string[])=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.join('')+'</Relationships>';

// All student-supplied text is a literal cell, including leading "=" and numeric-looking UTRs.
export async function workbook(sheets:Sheet[]) {
  const zip=new JSZip();
  zip.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')+'</Types>');
  zip.file('_rels/.rels',relationships([`<Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/>`]));
  zip.file('xl/workbook.xml',`<workbook xmlns="${spreadsheet}" xmlns:r="${office}"><sheets>`+
    sheets.map((s,i)=>`<sheet name="${xml(s.title)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')+'</sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels',relationships(sheets.map((_,i)=>
    `<Relationship Id="rId${i+1}" Type="${office}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`)));
  sheets.forEach(({rows},i)=>{
    const body=rows.map((row,r)=>`<row r="${r+1}">`+row.map((v,c)=>{
      const ref=String.fromCharCode(65+c)+(r+1);
      return typeof v==='number' ? `<c r="${ref}"><v>${v}</v></c>` :
        `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xml(v??'')}</t></is></c>`;
    }).join('')+'</row>').join('');
    zip.file(`xl/worksheets/sheet${i+1}.xml`,`<worksheet xmlns="${spreadsheet}"><cols><col min="1" max="26" width="24" customWidth="1"/></cols><sheetData>${body}</sheetData></worksheet>`);
  });
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}

export async function downloadExcel(sheets:Sheet[],name:string) {
  const bytes=await workbook(sheets);
  const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const a=document.createElement('a');
  a.href=url; a.download=name+'.xlsx'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
