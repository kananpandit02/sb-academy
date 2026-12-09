'use server';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {batchManagementEnabled} from '../../../lib/learning/batch-release-gate';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type StudentRow={student_id:string;display_name:string|null;enrolled_at:string;released_results:number;earned_marks:number|null;possible_marks:number|null};
export async function loadBatchStudents(batch:unknown,after:unknown=null):Promise<{rows:StudentRow[];next:string|null}|null>{
 if(!batchManagementEnabled()||typeof batch!=='string'||!uuid.test(batch)||(after!==null&&(typeof after!=='string'||!uuid.test(after))))return null;
 try{
 const a=await privilegedAccount(['educator']);if(!a)return null;
 const {data,error}=await a.client.rpc('educator_batch_students',{p_batch:batch,p_after:after});
 if(error||!Array.isArray(data))return null;
 const rows=data.slice(0,50) as StudentRow[];
 return {rows,next:data.length>50?rows[49].student_id:null};
 }catch{return null;}
}
