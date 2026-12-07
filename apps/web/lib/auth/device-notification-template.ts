import 'server-only';
type Language='en'|'bn'|'hi';
const messages={
 en:{subject:'SΣB Academy | New device registered',heading:'New device registered',body:'A new device has been registered to your SΣB Academy account.',device:'Device',time:'Time (IST)',action:'Review account security',warning:'If you did not register this device, change your password and contact academy support immediately.',footer:'This is an automated account security notification.'},
 bn:{subject:'SΣB Academy | নতুন ডিভাইস নিবন্ধিত',heading:'নতুন ডিভাইস নিবন্ধিত',body:'আপনার SΣB Academy অ্যাকাউন্টে একটি নতুন ডিভাইস নিবন্ধিত হয়েছে।',device:'ডিভাইস',time:'সময় (IST)',action:'অ্যাকাউন্ট নিরাপত্তা দেখুন',warning:'আপনি এই ডিভাইস নিবন্ধন না করলে পাসওয়ার্ড পরিবর্তন করুন এবং অবিলম্বে অ্যাকাডেমির সহায়তা বিভাগে যোগাযোগ করুন।',footer:'এটি একটি স্বয়ংক্রিয় অ্যাকাউন্ট নিরাপত্তা বিজ্ঞপ্তি।'},
 hi:{subject:'SΣB Academy | नया डिवाइस पंजीकृत',heading:'नया डिवाइस पंजीकृत',body:'आपके SΣB Academy खाते में एक नया डिवाइस पंजीकृत किया गया है।',device:'डिवाइस',time:'समय (IST)',action:'खाते की सुरक्षा देखें',warning:'यदि आपने यह डिवाइस पंजीकृत नहीं किया है, तो अपना पासवर्ड बदलें और तुरंत अकादमी सहायता से संपर्क करें।',footer:'यह एक स्वचालित खाता सुरक्षा सूचना है।'}
} as const;
function escapeHtml(value:string){return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));}
export function renderDeviceNotification(input:{locale:Language;deviceLabel:string;occurredAt:string;siteOrigin:string}){
 const t=messages[input.locale];
 const origin=new URL(input.siteOrigin);
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw new Error('Invalid trusted site origin');
 const account=new URL('/'+input.locale+'/account',origin).href;
 const date=new Date(input.occurredAt);
 if(Number.isNaN(date.getTime()))throw new Error('Invalid event timestamp');
 const time=new Intl.DateTimeFormat(input.locale,{dateStyle:'long',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(date);
 const label=input.deviceLabel.trim().slice(0,120)||'Browser';
 const text=[t.heading,t.body,t.device+': '+label,t.time+': '+time,t.warning,t.action+': '+account,t.footer].join('\n\n');
 const html='<html lang="'+input.locale+'"><body style="margin:0;background:#f4f5fa;color:#17213d;font-family:Arial,sans-serif"><div style="max-width:560px;margin:24px auto;padding:24px;background:#fff;border-radius:16px"><p style="font-weight:bold;color:#6242bd">SΣB ACADEMY</p><h1 style="font-size:24px">'+escapeHtml(t.heading)+'</h1><p>'+escapeHtml(t.body)+'</p><p><strong>'+escapeHtml(t.device)+':</strong> '+escapeHtml(label)+'</p><p><strong>'+escapeHtml(t.time)+':</strong> '+escapeHtml(time)+'</p><p>'+escapeHtml(t.warning)+'</p><p><a style="display:inline-block;padding:12px 20px;background:#6242bd;color:#fff;text-decoration:none;border-radius:8px" href="'+escapeHtml(account)+'">'+escapeHtml(t.action)+'</a></p><hr/><p style="font-size:12px">'+escapeHtml(t.footer)+'</p></div></body></html>';
 return {subject:t.subject,text,html};
}
