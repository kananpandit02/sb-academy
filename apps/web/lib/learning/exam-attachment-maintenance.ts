import 'server-only';
import {trustedAuthBackend} from '../auth/otp-server';
// Internal worker entry point only; no public route or automatic scheduling.
export async function maintainExamAttachments(){
 if(process.env.NODE_ENV==='production'||process.env.EXAM_ATTACHMENT_MAINTENANCE_PILOT!=='true')throw Error('Maintenance disabled');
 const c=trustedAuthBackend(),r=await c.rpc('sb_exam_attachment_cleanup_candidates');if(r.error||!Array.isArray(r.data)||r.data.length>50)throw Error('Cleanup unavailable');
 let purged=0,failed=0;
 for(const row of r.data){if(typeof row.id!=='string'||!/^[a-f0-9-]{36}$/.test(row.id)||typeof row.object_path!=='string'||!new RegExp('^[a-f0-9-]{36}/[a-f0-9-]{36}/'+row.id+'\\.(pdf|jpg|png)$').test(row.object_path)){failed++;continue;}
 const removed=await c.storage.from('advanced-exam-answers').remove([row.object_path]);if(removed.error){failed++;continue;}
 const done=await c.rpc('sb_exam_attachment_confirm_purge',{p_id:row.id});if(done.error||done.data!==true)failed++;else purged++;
 }
 const usage=await c.rpc('sb_exam_attachment_usage');return {purged,failed,usage:usage.error?null:usage.data};
}
