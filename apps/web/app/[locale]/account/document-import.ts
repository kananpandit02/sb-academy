import {parseQuestionCsv,type Question} from './question-import';
const csvCell=(value:unknown)=>'"'+String(value??'').replace(/"/g,'""')+'"';
function fromRows(rows:unknown[][]):Question[]{
 if(rows.length>101||rows.some(r=>r.length>7))throw Error('Use the seven-column question template, maximum 100 questions.');
 return parseQuestionCsv(rows.map(r=>Array.from({length:7},(_,i)=>csvCell(r[i])).join(',')).join('\n'));
}
function fromText(raw:string):Question[]{
 if(raw.length>1000000)throw Error('Extracted text is too large.');
 // Structured text documents use one question per paragraph or line. Never infer answer keys.
 const lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!lines.length||lines.length>100||lines.some(x=>x.length>5000))throw Error('No usable questions or too many lines. Use a structured document or CSV.');
 return lines.map(prompt=>({prompt,options:[],correct:null,marks:1}));
}
export async function importDocument(file:File):Promise<Question[]>{
 if(file.size>2000000)throw Error('Maximum document size is 2 MB.');
 const ext=file.name.toLowerCase().split('.').pop();
 if(ext==='xlsx'){
  const {default:readXlsxFile}=await import('read-excel-file/browser');
  const rows=await readXlsxFile(file);
  return fromRows(rows);
 }
 if(ext==='docx'){
  const mammoth=await import('mammoth');
  const result=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});
  return fromText(result.value);
 }
 if(ext==='pdf'){
  const pdf=await import('pdfjs-dist');
  pdf.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
  const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,stopAtErrors:true});
  try{
   const doc=await task.promise;
   if(doc.numPages>20)throw Error('Maximum 20 PDF pages.');
   const lines:string[]=[];
   for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i);const content=await page.getTextContent();let line='';
    for(const item of content.items){if('str' in item){line+=item.str+' ';if(item.hasEOL){lines.push(line);line='';}}}
    if(line.trim())lines.push(line);page.cleanup();
   }
   return fromText(lines.join('\n'));
  }finally{await task.destroy();}
 }
 throw Error('Unsupported document format.');
}
