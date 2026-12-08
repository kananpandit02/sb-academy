import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
const base=new URL('../apps/web/',import.meta.url);
const id='aaaaaaaa-0000-0000-0000-000000000001', question='bbbbbbbb-0000-0000-0000-000000000001', attachment='cccccccc-0000-0000-0000-000000000001';
const pdf=new TextEncoder().encode('%PDF-1.7\n%%EOF');
function load(path,names,globals){
 const source=readFileSync(new URL(path,base),'utf8').replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
 return vm.runInNewContext(stripTypeScriptTypes(source,{mode:'strip'})+'\n({'+names.join(',')+'})',globals);
}
const {detectExamFile}=load('lib/learning/exam-file-validation.ts',['detectExamFile'],{TextDecoder});
function fixture({clean=true,role='student',device=true,storageError=false,badPath=false}={}){
 const calls=[];
 const backend={rpc:async(name)=>{calls.push(name);return {data:name==='sb_validate_device'?device:name==='sb_reserve_exam_attachment'?{status:'reserved',id:attachment,path:badPath?'wrong':id+'/'+question+'/'+attachment+'.pdf'}:{status:'ready',revision:2},error:null};},storage:{from:()=>({upload:async()=>{calls.push('storage');return {error:storageError?{}:null};}})}};
 const env=Object.fromEntries(['ADVANCED_QUESTION_PILOT','TEST_SERIES_MANAGEMENT_PILOT','ADVANCED_EXAM_PILOT','ADVANCED_STUDENT_EXAM_PILOT','AUTH_DEVICE_MANAGEMENT_PILOT','ADVANCED_EXAM_ATTACHMENT_PILOT'].map(k=>[k,'true']));
 const {uploadAdvancedExamAttachment:upload}=load('app/[locale]/account/advanced-exam-attachment-actions.ts',['uploadAdvancedExamAttachment'],{process:{env},FormData,File,Uint8Array,detectExamFile,scanExamContent:async()=>{calls.push('scan');return clean;},currentAccount:async()=>({profile:{role,status:'active'},user:{id},client:{auth:{getClaims:async()=>({data:{claims:{sub:id,session_id:id}},error:null})}}}),readDeviceCredential:async()=> 'digest',trustedAuthBackend:()=>backend});
 return {calls,upload};
}
function form(bytes=pdf,mime='application/pdf'){const f=new FormData();f.set('file',new File([bytes],'answer.pdf',{type:mime}));return f;}
test('unscanned handwritten answers never reserve or upload storage',async()=>{
 const {upload,calls}=fixture({clean:false});
 assert.equal((await upload(id,question,1,null,form())).status,'scan_required');
 assert.deepEqual(calls,['sb_validate_device','scan']);
});
test('handwritten upload rejects wrong role, invalid device and MIME mismatch',async()=>{
 for(const options of [{role:'educator'},{device:false}]){
  const {upload,calls}=fixture(options);
  assert.equal((await upload(id,question,1,null,form())).status,'unavailable');
  assert.ok(!calls.includes('scan')&&!calls.includes('storage'));
 }
 const {upload,calls}=fixture();
 assert.equal((await upload(id,question,1,null,form(pdf,'image/png'))).status,'invalid');
 assert.ok(!calls.includes('scan'));
});
test('scanned attachment reserves then uploads then finalizes; storage failure never finalizes',async()=>{
 for(const storageError of [false,true]){
  const {upload,calls}=fixture({storageError});
  assert.equal((await upload(id,question,1,null,form())).status,storageError?'pending':'ready');
  assert.deepEqual(calls,['sb_validate_device','scan','sb_reserve_exam_attachment','storage',...storageError?[]:['sb_finish_exam_attachment']]);
 }
});
test('unexpected reservation path never writes to storage',async()=>{
 const {upload,calls}=fixture({badPath:true});
 assert.equal((await upload(id,question,1,null,form())).status,'unavailable');
 assert.ok(!calls.includes('storage'));
});
test('scanner fails closed without configuration and requires matching digest and decoded content',async()=>{
 const hash=createHash('sha256').update(pdf).digest('hex');
 for(const [env,response,expected] of [[{},null,false],[{EXAM_CONTENT_SCAN_URL:'https://scanner.example',EXAM_CONTENT_SCAN_TOKEN:'x'.repeat(32)},{clean:true,decoded:true,sha256:hash},true],[{EXAM_CONTENT_SCAN_URL:'https://scanner.example',EXAM_CONTENT_SCAN_TOKEN:'x'.repeat(32)},{clean:true,decoded:false,sha256:hash},false],[{EXAM_CONTENT_SCAN_URL:'https://scanner.example',EXAM_CONTENT_SCAN_TOKEN:'x'.repeat(32)},{clean:true,decoded:true,sha256:'wrong'},false]]){
  const {scanExamContent}=load('lib/learning/exam-content-scan.ts',['scanExamContent'],{process:{env},createHash,URL,Buffer,AbortSignal,fetch:async()=>({ok:true,text:async()=>JSON.stringify(response)})});
  assert.equal(await scanExamContent(pdf,'application/pdf'),expected);
 }
});
