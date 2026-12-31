'use server';
import {currentAccount,primaryAccount} from '../../../../lib/auth/server';
import {isLocale} from '@sb/i18n';
import {redirect} from 'next/navigation';

export async function manageTeam(op:string,value=''){
 const a=await currentAccount();
 if(!a||a.profile.role!=='super_admin'||a.claims.aal!=='aal2'||a.profile.status!=='active')return null;
 if(!['list','invite','disable','enable','remove'].includes(op))return null;
 if(typeof value!=='string'||value.length>254)return null;
 if(op==='invite'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))return null;
 if(!['list','invite'].includes(op)&&!/^[0-9a-f-]{36}$/i.test(value))return null;
 if(op!=='list'){
  const args=op==='invite'?{op,address:value}:{op,target:value};
  const result=await a.client.rpc('sb_admin_team',args);
  if(result.error||result.data!==true)return null;
 }
 const {data,error}=await a.client.rpc('sb_admin_team',{op:'list'});
 return !error&&Array.isArray(data)?data:null;
}

export async function acceptInvitation(locale:string){
 if(!isLocale(locale))redirect('/en/account');
 const a=await primaryAccount();
 if(a?.claims.aal==='aal2'&&a.profile.status==='active'){
  const {data,error}=await a.client.rpc('sb_admin_team',{op:'accept'});
  if(!error&&data===true)redirect('/'+locale+'/account');
 }
 redirect('/'+locale+'/account?invite=failed');
}
