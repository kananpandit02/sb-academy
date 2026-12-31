import {isLocale} from '@sb/i18n';
import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import Team from '../team';

export default async function Preview({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(!isLocale(locale)||process.env.SB_TEAM_PREVIEW!=='1'||!/^localhost:\d+$/.test((await headers()).get('host')||''))notFound();
 return <Team locale={locale} demo initial={[
  {id:'1',name:'Riya Sen',email:'riya@example.test',status:'active'},
  {id:'2',name:'Arun Das',email:'arun@example.test',status:'invited'}
 ]}/>;
}
