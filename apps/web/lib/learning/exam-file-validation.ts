export const MAX_EXAM_FILE=2097152;
export function detectExamFile(b:Uint8Array){
 if(b.length<12||b.length>MAX_EXAM_FILE)return null;
 if(b[0]===255&&b[1]===216&&b[2]===255&&b.at(-2)===255&&b.at(-1)===217)return {format:'jpg',mime:'image/jpeg'};
 if(b.length>=33&&[137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82].every((v,i)=>b[i]===v)){
 const d=new DataView(b.buffer,b.byteOffset,b.byteLength),w=d.getUint32(16),h=d.getUint32(20);
 if(w<1||h<1||w>5000||h>5000||w*h>16000000)return null;
 return {format:'png',mime:'image/png'};
 }
 if([37,80,68,70,45].every((v,i)=>b[i]===v)&&new TextDecoder().decode(b.slice(-1024)).trimEnd().endsWith('%%EOF'))return {format:'pdf',mime:'application/pdf'};
 return null;
}
// Header checks are not a malware scanner or a complete decoder.
