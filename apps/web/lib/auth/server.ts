import {createServerClient} from '@supabase/ssr';
import {cache} from 'react';
import {workspaceSelection,type WorkspaceRole} from './workspace-cookie';
import {SESSION_ONLY_COOKIE,sessionCookieOptions} from './session-persistence';
import {cookies} from 'next/headers';
export function authConfigured(){return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);}
export async function authClient(workspace?: WorkspaceRole,sessionOnlyOverride?:boolean){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw new Error('Authentication not configured');
 const store=await cookies();
 const sessionOnly=sessionOnlyOverride??(store.get(SESSION_ONLY_COOKIE)?.value==='1');
 return createServerClient(url,key,{global:workspace ? {headers:{'x-sb-workspace':workspace}} : undefined,cookies:{getAll(){return store.getAll()},setAll(values){try{values.forEach(({name,value,options})=>store.set(name,value,sessionCookieOptions(options,sessionOnly)))}catch{/* Server components cannot write; proxy handles refresh. */}}}});
}
export const primaryAccount=cache(async function(){
 if(!authConfigured())return null;
 const client=await authClient();
 const {data:sessionData,error:sessionError}=await client.auth.getSession();
 const token=sessionData.session?.access_token;
 if(sessionError||!token)return null;
 // Validate this exact token with Auth before reading its assurance or session ID.
 const {data:{user},error}=await client.auth.getUser(token);
 if(error||!user||!user.email_confirmed_at)return null;
 const claims=readVerifiedClaims(token,user.id);
 if(!claims)return null;
 // Fetch the caller's memberships with its profile after MFA. The embedded
 // rows are for the switcher; selected-workspace authorization is still a
 // separate session-bound RPC.
 if(claims.aal==='aal2'){
  const {data,error}=await client.from('profiles')
   .select('id,display_name,role,status,memberships:account_role_memberships!account_role_memberships_user_id_fkey(role)')
   .eq('id',user.id).single();
  if(!error&&data){
   const {memberships,...profile}=data;
   if(Array.isArray(memberships))return {client,user,profile,claims,memberships};
  }
 }
 // A missing or unavailable membership relation must not lock out the primary
 // workspace. Explicit workspace selections still need database authorization.
 const {data:profile,error:profileError}=await client.from('profiles').select('id,display_name,role,status').eq('id',user.id).single();
 if(profileError||!profile)return null;
 return {client,user,profile,claims,memberships:null};
});

export const currentAccount=cache(async function(){
 const primary=await primaryAccount();
 if(!primary)return null;
 const selected=await workspaceSelection();
 if(!selected)return primary;
 if(primary.claims.sessionId!==selected.session)return primary;
 // An explicitly selected workspace must not be admitted using an AAL1 token.
 if(primary.profile.status!=='active'||primary.claims.aal!=='aal2')return null;
 const client=await authClient(selected.role);
 const {data,error}=await client.rpc('selected_account_workspace');
 if(error||data!==selected.role)return null;
 return {...primary,client,profile:{...primary.profile,role:selected.role}};
});


function readVerifiedClaims(token:string,userId:string){
 try{
  const payload:unknown=JSON.parse(Buffer.from(token.split('.')[1]??'','base64url').toString('utf8'));
  if(!payload||typeof payload!=='object'||!('sub' in payload)||payload.sub!==userId)return null;
  const aal='aal' in payload&&(payload.aal==='aal1'||payload.aal==='aal2')?payload.aal:null;
  const sessionId='session_id' in payload&&typeof payload.session_id==='string'?payload.session_id:null;
  return {aal,sessionId};
 }catch{return null;}
}
