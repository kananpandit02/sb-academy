// Browser persistence preference only; never grants authorization or extends provider expiry.
export const SESSION_ONLY_COOKIE='sb-session-only';
export function sessionCookieOptions<T extends {maxAge?:number;expires?:Date}>(options:T,sessionOnly:boolean):T{
 if(!sessionOnly)return options;
 // Preserve explicit deletion (including chunk cleanup).
 if((options.maxAge!==undefined&&options.maxAge<=0)||(options.expires&&options.expires.getTime()<=Date.now()))return options;
 const result={...options};delete result.maxAge;delete result.expires;return result;
}
