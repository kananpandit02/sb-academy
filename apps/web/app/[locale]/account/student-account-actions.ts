'use server';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';
import {advancedRankingsEnabled} from '../../../lib/learning/advanced-results-release-gate';

export async function lookupStudentAccount(email: unknown) {
 if (!deviceManagementEnabled() || typeof email !== 'string') return {status:'unavailable'} as const;
 const address = email.trim();
 if (address.length > 254 || !/^[^@\s]+@[^@\s]+$/.test(address)) return {status:'unavailable'} as const;
 const account = await privilegedAccount(['admin','super_admin']);
 if (!account) return {status:'unavailable'} as const;
 const {data,error} = await account.client.rpc('lookup_student_account',{p_email:address}).maybeSingle();
 if (error) return {status:'unavailable'} as const;
 if (!data) return {status:'missing'} as const;
 const row = data as {id:string;display_name:string;status:'active'|'suspended'|'pending'|'rejected'};
 let rankEligible:boolean|null=null;
 if(account.profile.role==='super_admin'&&advancedRankingsEnabled()){
  const rank=await account.client.rpc('student_ranking_eligibility',{p_student:row.id});
  if(!rank.error&&typeof rank.data==='boolean')rankEligible=rank.data;
 }
 return {status:'found',student:{...row,rankEligible}} as const;
}

export async function changeStudentAccountStatus(id: unknown, expected: unknown) {
 if (!deviceManagementEnabled() || typeof id !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)
  || (expected !== 'active' && expected !== 'suspended')) return 'unavailable';
 const account = await privilegedAccount(['admin','super_admin']);
 if (!account) return 'unavailable';
 const {data,error} = await account.client.rpc('change_student_account_status',{
  p_student:id,p_expected:expected,p_status:expected==='active'?'suspended':'active',
 });
 return !error&&(data==='updated'||data==='conflict') ? data : 'unavailable';
}

export async function changeStudentRankingEligibility(id:unknown,expected:unknown){
 if(!advancedRankingsEnabled()||typeof id!=='string'||!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)
  ||typeof expected!=='boolean')return 'unavailable';
 const account=await privilegedAccount(['super_admin']);
 if(!account)return 'unavailable';
 const {data,error}=await account.client.rpc('review_student_ranking_eligibility',{
  p_student:id,p_expected:expected,p_approved:!expected,
 });
 return !error&&(data==='updated'||data==='conflict')?data:'unavailable';
}
