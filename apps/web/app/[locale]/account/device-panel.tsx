import {listCurrentDevices} from '../../../lib/auth/device-session';
import {FormActionButton} from '../../../components/action-button';
import {removeDevice,registerPilotDevice} from './device-actions';
const copy={
 en:{title:'Registered devices',note:'Pilot only. Removing a device revokes its registry entry, not its provider login.',unavailable:'Device management is currently unavailable.',empty:'No registered devices.',current:'Current device',last:'Last seen',created:'Registered',sessions:'Active sessions',remove:'Remove device',removing:'Removing…',success:'Device registry entry removed.',error:'Device removal failed.'},
 bn:{title:'নিবন্ধিত ডিভাইস',note:'শুধু পরীক্ষা। ডিভাইস সরালে নিবন্ধন বাতিল হয়, লগইন নয়।',unavailable:'ডিভাইস পরিচালনা এখন উপলব্ধ নয়।',empty:'কোনো নিবন্ধিত ডিভাইস নেই।',current:'বর্তমান ডিভাইস',last:'শেষ সক্রিয়',created:'নিবন্ধিত',sessions:'সক্রিয় সেশন',remove:'ডিভাইস সরান',removing:'সরানো হচ্ছে…',success:'ডিভাইস নিবন্ধন সরানো হয়েছে।',error:'ডিভাইস সরানো যায়নি।'},
 hi:{title:'पंजीकृत डिवाइस',note:'केवल परीक्षण। डिवाइस हटाने से पंजीकरण रद्द होता है, लॉगिन नहीं।',unavailable:'डिवाइस प्रबंधन अभी उपलब्ध नहीं है।',empty:'कोई पंजीकृत डिवाइस नहीं।',current:'वर्तमान डिवाइस',last:'अंतिम सक्रियता',created:'पंजीकरण',sessions:'सक्रिय सत्र',remove:'डिवाइस हटाएँ',removing:'हटाया जा रहा है…',success:'डिवाइस पंजीकरण हटाया गया।',error:'डिवाइस हटाना विफल रहा।'}
};
export default async function DevicePanel({locale,status}:{locale:keyof typeof copy;status?:string}){
 if(process.env.NODE_ENV==='production'||process.env.AUTH_DEVICE_MANAGEMENT_PILOT!=='true')return null;
 const t=copy[locale],devices=await listCurrentDevices();
 const admission={en:{label:'Device name',register:'Register this browser (pilot)',pending:'Registering…',ok:'Device registered.',failed:'Device admission failed. Check your account limits or pilot setup.'},bn:{label:'ডিভাইসের নাম',register:'এই ব্রাউজার নিবন্ধন করুন (পরীক্ষা)',pending:'নিবন্ধন হচ্ছে…',ok:'ডিভাইস নিবন্ধিত।',failed:'ডিভাইস নিবন্ধন ব্যর্থ। সীমা বা পরীক্ষার সেটআপ যাচাই করুন।'},hi:{label:'डिवाइस का नाम',register:'यह ब्राउज़र पंजीकृत करें (परीक्षण)',pending:'पंजीकरण हो रहा है…',ok:'डिवाइस पंजीकृत।',failed:'डिवाइस पंजीकरण विफल। सीमा या परीक्षण सेटअप जाँचें।'}}[locale];
 const format=(value:string)=>{const date=new Date(value);return Number.isNaN(date.getTime())?'—':new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(date);};
 return <section id="registered-devices" className="info-panel" aria-labelledby="device-heading">
 <h2 id="device-heading">{t.title}</h2><p className="note">{t.note}</p>
 {status==='removed'&&<p role="status">{t.success}</p>}{status==='failed'&&<p role="alert">{t.error}</p>}
 {status==='registered'&&devices!==null&&<p role="status">{admission.ok}</p>}{status==='admission_failed'&&<p role="alert">{admission.failed}</p>}
 {devices===null?<><p>{t.unavailable}</p><form action={registerPilotDevice.bind(null,locale)}><label>{admission.label}<input name="label" maxLength={120} defaultValue="Browser" required/></label><FormActionButton type="submit" pendingLabel={admission.pending}>{admission.register}</FormActionButton></form></>:devices.length===0?<p>{t.empty}</p>:<ul style={{listStyle:'none',padding:0,display:'grid',gap:'1rem'}}>{devices.map(device=><li key={device.id} className="info-panel" style={{overflowWrap:'anywhere'}}>
 <h3>{device.label}</h3>{device.current&&<p>{t.current}</p>}
 <dl><dt>{t.created}</dt><dd>{format(device.createdAt)}</dd><dt>{t.last}</dt><dd>{format(device.lastSeenAt)}</dd><dt>{t.sessions}</dt><dd>{device.activeSessions}</dd></dl>
 {!device.current&&<form action={removeDevice.bind(null,locale)}><input type="hidden" name="deviceId" value={device.id}/><FormActionButton type="submit" pendingLabel={t.removing}>{t.remove}</FormActionButton></form>}
 </li>)}</ul>}
 </section>;
}
