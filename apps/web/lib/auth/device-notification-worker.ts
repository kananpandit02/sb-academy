import 'server-only';
import {trustedAuthBackend} from './otp-server';
import {renderDeviceNotification} from './device-notification-template';

type Message={to:string;subject:string;text:string;html:string;idempotencyKey:string};
export type SecurityEmailTransport={send(message:Message):Promise<void>};
type DeliverySummary={claimed:number;delivered:number;failed:number;unacknowledged:number};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Internal pilot only. Transport must enforce idempotency for the complete retry
// horizon and a request timeout shorter than the database lease.
// Do not expose as a public route or schedule until the queue is tested.
export async function deliverDeviceNotifications(transport:SecurityEmailTransport):Promise<DeliverySummary>{
 if(process.env.NODE_ENV==='production'||process.env.AUTH_DEVICE_NOTIFICATION_PILOT!=='true')throw new Error('Notification delivery disabled');
 const origin=process.env.AUTH_NOTIFICATION_SITE_ORIGIN;
 if(!origin)throw new Error('Notification origin unavailable');
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw new Error('Invalid notification origin');
 const backend=trustedAuthBackend();
 // One claim per iteration avoids lease expiry while processing a large batch.
 const summary:DeliverySummary={claimed:0,delivered:0,failed:0,unacknowledged:0};
 for(let i=0;i<10;i++){
  const {data,error}=await backend.rpc('sb_claim_device_notifications',{p_limit:1});
  if(error||!Array.isArray(data))throw new Error('Notification claim unavailable');
  if(data.length===0)break;
  if(data.length!==1)throw new Error('Unexpected notification claim');
  const row=data[0];
  if(typeof row.event_key!=='string'||!/^sb-device-[0-9]{1,19}$/.test(row.event_key)||typeof row.claim_id!=='string'||!uuid.test(row.claim_id))throw new Error('Invalid notification claim');
  summary.claimed++;
  let delivered=false;
  try{
   if(typeof row.email!=='string'||row.email.length>254||!/^\S+@\S+\.\S+$/.test(row.email)||/[\r\n]/.test(row.email))throw new Error('Invalid recipient');
   if(typeof row.device_label!=='string'||typeof row.occurred_at!=='string')throw new Error('Invalid event');
   const locale=row.locale==='bn'||row.locale==='hi'?row.locale:'en';
   const rendered=renderDeviceNotification({locale,deviceLabel:row.device_label,occurredAt:row.occurred_at,siteOrigin:origin});
   await transport.send({to:row.email,...rendered,idempotencyKey:row.event_key});
   delivered=true;
  }catch{/* Never log recipients, provider responses or credentials. */}
  if(delivered)summary.delivered++;else summary.failed++;
  try{
   const result=await backend.rpc('sb_finish_device_notification',{p_event_key:row.event_key,p_claim:row.claim_id,p_delivered:delivered});
   if(result.error||result.data!==true)summary.unacknowledged++;
  }catch{summary.unacknowledged++;}
  // Stop when acknowledgement is uncertain. Lease recovery plus provider
  // idempotency must handle any successful but unacknowledged send.
  if(summary.unacknowledged>0)break;
 }
 return summary;
}
