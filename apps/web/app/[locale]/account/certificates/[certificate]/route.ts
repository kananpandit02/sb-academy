import {certificatesEnabled} from '../../../../../lib/learning/certificate-release-gate';
import {createCourseCertificatePdf} from '../../../../../lib/learning/course-certificate-pdf';
import {currentAccount} from '../../../../../lib/auth/server';
import {validateCurrentDevice} from '../../../../../lib/auth/device-session';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const unavailable=()=>new Response(null,{status:404,headers});

export async function GET(_request:Request,{params}:{params:Promise<{certificate:string}>}){
 const {certificate}=await params;
 if(!certificatesEnabled()||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(certificate))return unavailable();
 const a=await currentAccount();
 if(!a||a.profile.role!=='student'||a.profile.status!=='active'||!await validateCurrentDevice())return unavailable();
 const {data,error}=await a.client.from('learning_certificates')
  .select('id,recipient_name,resource_title,completion_date,issuer_name,issuer_role')
  .eq('id',certificate).eq('student_id',a.user.id).is('revoked_at',null).not('course_id','is',null).maybeSingle();
 if(error||!data||!data.completion_date||!data.issuer_name||(data.issuer_role!=='educator'&&data.issuer_role!=='super_admin'))
  return unavailable();
 const pdf=await createCourseCertificatePdf({
  id:data.id,student:data.recipient_name,course:data.resource_title,
  completed:data.completion_date,issuer:data.issuer_name,issuerRole:data.issuer_role,
 });
 return new Response(new Uint8Array(pdf),{headers:{...headers,'Content-Type':'application/pdf',
  'Content-Disposition':'attachment; filename="sb-academy-certificate-'+certificate+'.pdf"'}});
}
