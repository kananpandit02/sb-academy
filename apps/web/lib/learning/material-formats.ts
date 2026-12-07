// Shared allowlist; size in bytes. Client checks are preliminary, not malware scanning.
export const materialFormats={
 pdf:{mime:'application/pdf',maxBytes:25*1024*1024},
 docx:{mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',maxBytes:10*1024*1024},
 pptx:{mime:'application/vnd.openxmlformats-officedocument.presentationml.presentation',maxBytes:25*1024*1024},
 jpg:{mime:'image/jpeg',maxBytes:5*1024*1024},
 png:{mime:'image/png',maxBytes:5*1024*1024},
 webp:{mime:'image/webp',maxBytes:5*1024*1024}
} as const;
export type MaterialFormat=keyof typeof materialFormats;
export function isMaterialFormat(value:unknown):value is MaterialFormat{
 return typeof value==='string'&&Object.prototype.hasOwnProperty.call(materialFormats,value);
}
export function detectMaterialFormat(name:string,mime:string,size:number):MaterialFormat|null{
 const ext=name.split('.').pop()?.toLowerCase();const kind=ext==='jpeg'?'jpg':ext;
 if(!isMaterialFormat(kind)||mime!==materialFormats[kind].mime||!Number.isSafeInteger(size)||size<12||size>materialFormats[kind].maxBytes)return null;
 return kind;
}
export function matchesMaterialHeader(kind:MaterialFormat,bytes:Uint8Array):boolean{
 const ascii=(start:number,end:number)=>String.fromCharCode(...bytes.slice(start,end));
 if(kind==='pdf')return ascii(0,5)==='%PDF-';
 if(kind==='docx'||kind==='pptx')return bytes[0]===80&&bytes[1]===75&&bytes[2]===3&&bytes[3]===4;
 if(kind==='jpg')return bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
 if(kind==='png')return [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 return ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP';
}
