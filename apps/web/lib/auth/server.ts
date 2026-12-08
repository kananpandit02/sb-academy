import {createServerClient} from '@supabase/ssr';
import {cache} from 'react';
import {workspaceSelection,type WorkspaceRole} from './workspace-cookie';
import {cookies} from 'next/headers';
export function authConfigured(){return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);}
export async function authClient(workspace?: WorkspaceRole){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw new Error('Authentication not configured');
 const store=await cookies();
 return createServerClient(url,key,{global:workspace ? {headers:{'x-sb-workspace':workspace}} : undefined,cookies:{getAll(){return store.getAll()},setAll(values){try{values.forEach(({name,value,options})=>store.set(name,value,options))}catch{/* Server components cannot write; proxy handles refresh. */}}}});
}
export const primaryAccount=cache(async function(){
 if(!authConfigured())return null;
 const client=await authClient();
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user||!user.email_confirmed_at)return null;
 const {data:profile,error:profileError}=await client.from('profiles').select('id,display_name,role,status').eq('id',user.id).single();
 if(profileError||!profile)return null;
 return {client,user,profile};
});

export const currentAccount=cache(async function(){
 const primary=await primaryAccount();
 if(!primary)return null;
 const selected=await workspaceSelection();
 if(!selected)return primary;
 const claims=await primary.client.auth.getClaims();
 if(claims.error||claims.data?.claims.session_id!==selected.session)return primary;
 const client=await authClient(selected.role);
 const {data,error}=await client.rpc('selected_account_workspace');
 if(error||data!==selected.role)return null;
 return {...primary,client,profile:{...primary.profile,role:selected.role}};
});
