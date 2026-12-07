import 'server-only';
import type {SecurityEmailTransport} from './device-notification-worker';

type Message=Parameters<SecurityEmailTransport['send']>[0];
// In-memory test transport only. Never use this to acknowledge real mail.
export function createTestSecurityEmailTransport(options:{failFirst?:number}={}){
 if(process.env.NODE_ENV==='production'||process.env.AUTH_DEVICE_NOTIFICATION_PILOT!=='true')throw new Error('Test transport disabled');
 const accepted=new Map<string,Message>();
 let attempts=0;
 const transport:SecurityEmailTransport={
  async send(message){
   attempts++;
   if(accepted.has(message.idempotencyKey))return;
   if(attempts<=(options.failFirst??0))throw new Error('Simulated delivery failure');
   accepted.set(message.idempotencyKey,{...message});
  }
 };
 return {transport,getAttempts:()=>attempts,getAccepted:()=>Array.from(accepted.values(),m=>({...m}))};
}
