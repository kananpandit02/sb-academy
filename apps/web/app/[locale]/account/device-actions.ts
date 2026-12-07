'use server';
import {isLocale} from '@sb/i18n';
import {redirect} from 'next/navigation';
import {removeCurrentAccountDevice} from '../../../lib/auth/device-session';
export async function removeDevice(locale:string,form:FormData){
 if(!isLocale(locale))redirect('/en/account');
 const ok=await removeCurrentAccountDevice(form.get('deviceId'));
 redirect('/'+locale+'/account?deviceStatus='+(ok?'removed':'failed')+'#registered-devices');
}
