import 'server-only';
import {randomBytes,createHmac} from 'node:crypto';
import {cookies} from 'next/headers';

const cookieName=process.env.NODE_ENV==='production'?'__Host-sb-device':'sb-device';
const tokenPattern=/^[a-f0-9]{64}$/;
function digest(token:string):string {
 const secret=process.env.AUTH_DEVICE_HMAC_SECRET;
 if(!secret||Buffer.byteLength(secret,'utf8')<32)throw new Error('Device credential configuration unavailable');
 return createHmac('sha256',secret).update('sb-device-v1\0'+token).digest('hex');
}
// Read only: safe for server components. Missing credentials never authorize access.
export async function readDeviceCredential():Promise<string|null>{
 const store=await cookies();
 const token=store.get(cookieName)?.value;
 return token&&tokenPattern.test(token)?digest(token):null;
}
// Invoke only in a trusted server action or route after successful authentication.
// The digest is for internal admission checks; never return it to the browser.
export async function ensureDeviceCredential():Promise<string>{
 const store=await cookies();
 const existing=store.get(cookieName)?.value;
 if(existing&&tokenPattern.test(existing))return digest(existing);
 const token=randomBytes(32).toString('hex');
 const hashed=digest(token);
 store.set(cookieName,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:60*60*24*365});
 return hashed;
}
// Explicit removal only; normal sign-out should preserve device identity.
export async function clearDeviceCredential():Promise<void>{
 const store=await cookies();
 store.set(cookieName,'',{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'lax',path:'/',maxAge:0});
}
