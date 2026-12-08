import 'server-only';
import {createHash} from 'node:crypto';
// Optional institution-controlled scanner, not an external public file analysis service.
// No URL or token accepted from client. Missing configuration denies every upload.
export async function scanExamContent(bytes:Uint8Array,mime:string):Promise<boolean>{
 const endpoint=process.env.EXAM_CONTENT_SCAN_URL,token=process.env.EXAM_CONTENT_SCAN_TOKEN;
 if(!endpoint||!token||token.length<32||bytes.length>2097152)return false;
 try{const url=new URL(endpoint);if(url.protocol!=='https:'||url.username||url.password)return false;
 const hash=createHash('sha256').update(bytes).digest('hex');
 const response=await fetch(url,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':mime,'X-Content-SHA256':hash},body:Buffer.from(bytes),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
 if(!response.ok)return false;const raw=await response.text();if(raw.length>2048)return false;const result=JSON.parse(raw);
 return result.clean===true&&result.sha256===hash&&result.decoded===true;
 }catch{return false;}
}
