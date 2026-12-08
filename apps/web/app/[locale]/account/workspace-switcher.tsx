import {FormActionButton} from '../../../components/action-button';
import {type WorkspaceRole} from '../../../lib/auth/workspace-cookie';
import {switchWorkspace} from './workspace-actions';

const copy = {
 en: {title:'Switch Workspace', go:'Switch workspace', pending:'Opening workspace…', denied:'That workspace is unavailable for this session.', reset:'Return to default workspace', roles:{super_admin:'Super Admin', developer:'Developer', admin:'Admin', educator:'Educator', student:'Student'}},
 bn: {title:'ওয়ার্কস্পেস বদলান', go:'ওয়ার্কস্পেস বদলান', pending:'ওয়ার্কস্পেস খোলা হচ্ছে…', denied:'এই সেশনে ওয়ার্কস্পেসটি উপলব্ধ নয়।', reset:'ডিফল্ট ওয়ার্কস্পেসে ফিরুন', roles:{super_admin:'সুপার অ্যাডমিন', developer:'ডেভেলপার', admin:'অ্যাডমিন', educator:'শিক্ষক', student:'শিক্ষার্থী'}},
 hi: {title:'कार्यक्षेत्र बदलें', go:'कार्यक्षेत्र बदलें', pending:'कार्यक्षेत्र खुल रहा है…', denied:'इस सत्र में यह कार्यक्षेत्र उपलब्ध नहीं है।', reset:'डिफ़ॉल्ट कार्यक्षेत्र पर लौटें', roles:{super_admin:'सुपर एडमिन', developer:'डेवलपर', admin:'एडमिन', educator:'शिक्षक', student:'विद्यार्थी'}},
};

export default function WorkspaceSwitcher({locale, current, available, denied, reset}: {
 locale: keyof typeof copy; current: WorkspaceRole; available: WorkspaceRole[]; denied?: boolean; reset?: boolean;
}) {
 const t = copy[locale];
 if (!reset && !denied && available.length < 2) return null;
 return <section className="workspace-switcher" aria-labelledby="workspace-switch-title">
  <h2 id="workspace-switch-title">{t.title}</h2>
  {denied && <p role="alert">{t.denied}</p>}
  {(reset || available.length > 1) && <form action={switchWorkspace.bind(null, locale)}>
   {reset ? <input type="hidden" name="workspace" value="primary"/> :
    <select name="workspace" aria-labelledby="workspace-switch-title" defaultValue={current}>
     {available.map(role => <option key={role} value={role}>{t.roles[role]}</option>)}
    </select>}
   <FormActionButton type="submit" pendingLabel={t.pending}>{reset ? t.reset : t.go}</FormActionButton>
  </form>}
 </section>;
}
