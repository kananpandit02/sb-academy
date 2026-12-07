'use server';
import {saveHomepageDraft,publishHomepageVersion} from '../../../lib/cms/homepage-server';
import {revalidatePath} from 'next/cache';
export async function saveCmsDraft(locale:unknown,content:unknown){
 const id=await saveHomepageDraft(locale,content);
 if(id&&(locale==='en'||locale==='bn'||locale==='hi'))revalidatePath('/'+locale+'/account');
 return id;
}
export async function publishCmsVersion(locale:unknown,id:unknown,expected:unknown){
 const ok=await publishHomepageVersion(locale,id,expected);
 if(ok&&(locale==='en'||locale==='bn'||locale==='hi')){revalidatePath('/'+locale);revalidatePath('/'+locale+'/account');}
 return ok;
}
