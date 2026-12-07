// Policy foundation only: enforcement requires trusted server session records.
export const devicePolicyGroups = ['free_student','premium_student','educator','admin','developer','super_admin'] as const;
export type DevicePolicyGroup = typeof devicePolicyGroups[number];
export type DevicePolicy = Readonly<{registeredDevices:number; simultaneousSessions:number}>;
export const defaultDevicePolicies: Readonly<Record<DevicePolicyGroup,DevicePolicy>> = Object.freeze({
 free_student:Object.freeze({registeredDevices:2,simultaneousSessions:1}),
 premium_student:Object.freeze({registeredDevices:3,simultaneousSessions:1}),
 educator:Object.freeze({registeredDevices:3,simultaneousSessions:2}),
 admin:Object.freeze({registeredDevices:2,simultaneousSessions:1}),
 developer:Object.freeze({registeredDevices:3,simultaneousSessions:1}),
 super_admin:Object.freeze({registeredDevices:2,simultaneousSessions:1}),
});
export const maxActiveExamSessions=1;
export function validateDevicePolicy(value:unknown): value is DevicePolicy {
 if(typeof value!=='object'||value===null)return false;
 const {registeredDevices:d,simultaneousSessions:s}=value as Record<string,unknown>;
 return typeof d==='number'&&Number.isSafeInteger(d)&&d>=1&&d<=100
 &&typeof s==='number'&&Number.isSafeInteger(s)&&s>=1&&s<=d;
}
// Use the most restrictive applicable limit for a multi-role account.
// Inputs must be derived from server-verified memberships and entitlements.
export function effectiveDevicePolicy(groups:readonly DevicePolicyGroup[],policies:Readonly<Record<DevicePolicyGroup,DevicePolicy>>=defaultDevicePolicies):DevicePolicy {
 if(groups.length===0)throw new Error('No verified device policy group');
 const selected=groups.map(group=>{
  if(!devicePolicyGroups.includes(group)||!validateDevicePolicy(policies[group]))throw new Error('Invalid device policy');
  return policies[group];
 });
 return {registeredDevices:Math.min(...selected.map(p=>p.registeredDevices)),simultaneousSessions:Math.min(...selected.map(p=>p.simultaneousSessions))};
}
