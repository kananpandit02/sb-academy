import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
export function authConfigured(){return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);}
export async function authClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)throw new Error('Authentication not configured');
 const store=await cookies();
 return createServerClient(url,key,{cookies:{getAll(){return store.getAll()},setAll(values){try{values.forEach(({name,value,options})=>store.set(name,value,options))}catch{/* Server components cannot write; proxy handles refresh. */}}}});
}
export async function currentAccount(){
 if(!authConfigured())return null;
 const client=await authClient();
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user||!user.email_confirmed_at)return null;
 const {data:profile,error:profileError}=await client.from('profiles').select('id,display_name,role,status').eq('id',user.id).single();
 if(profileError||!profile)return null;
 return {client,user,profile};
}
