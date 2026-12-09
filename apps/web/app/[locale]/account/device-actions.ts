'use server';
import {deviceManagementEnabled} from '../../../lib/auth/device-release-gate';
import {isLocale} from '@sb/i18n';
import {redirect} from 'next/navigation';
import {removeCurrentAccountDevice,admitCurrentDevice} from '../../../lib/auth/device-session';
export async function removeDevice(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/account');
 const ok=await removeCurrentAccountDevice(form.get('deviceId'));
 redirect('/'+locale+'/account?deviceStatus='+(ok?'removed':'failed')+'#registered-devices');
}

 // Explicit local pilot enrollment. Identity and MFA are rechecked server-side.
export async function registerPilotDevice(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/account');
 if(!deviceManagementEnabled())redirect('/'+locale+'/account');
 const raw=form.get('label');
 const ok=await admitCurrentDevice(typeof raw==='string'?raw.slice(0,120):'Browser');
 redirect('/'+locale+'/account?deviceStatus='+(ok?'registered':'admission_failed')+'#registered-devices');
}
