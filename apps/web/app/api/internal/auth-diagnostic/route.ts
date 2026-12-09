import {createHash,timingSafeEqual} from 'node:crypto';
import {validateTrustedRequest} from '../../../../lib/auth/trusted-request';

export const runtime='nodejs';
export const dynamic='force-dynamic';

function response(status:number,body:object){
 return Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}

// Read-only diagnostic: no provider, database, account or session operations.
// Independent of the public release gate; never grants authentication access.
export async function POST(request:Request){
 const env=process.env;
 if(env.NODE_ENV!=='production'||env.NETLIFY!=='true'||env.CONTEXT!=='production'||env.AUTH_HOSTED_DIAGNOSTIC_ENABLED!=='true'||env.AUTH_PRODUCTION_RELEASE_ENABLED==='true')return response(404,{ok:false});
 const expires=env.AUTH_HOSTED_DIAGNOSTIC_EXPIRES_AT;
 const deadline=expires?Date.parse(expires):NaN;
 const now=Date.now();
 if(!expires||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(expires)||!Number.isFinite(deadline)||new Date(deadline).toISOString()!==expires||deadline<=now||deadline-now>3600000)return response(404,{ok:false});
 const secret=env.AUTH_HOSTED_DIAGNOSTIC_SECRET;
 const supplied=request.headers.get('authorization');
 if(!secret||!(/^[a-f0-9]{64}$/).test(secret)||!supplied||!(/^Bearer [a-f0-9]{64}$/).test(supplied))return response(404,{ok:false});
 const digest=(value:string)=>createHash('sha256').update(value).digest();
 if(!timingSafeEqual(digest(supplied),digest('Bearer '+secret)))return response(404,{ok:false});
 const ingress=validateTrustedRequest(request.headers);
 if(!ingress)return response(403,{ok:false});
 return response(200,{ok:true,ingressAccepted:true,publicReleaseEnabled:false});
}
