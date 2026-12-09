'use server';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';
import {privilegedAccount} from '../../../lib/auth/privileged-access';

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
 return {status:'found',student:row} as const;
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
