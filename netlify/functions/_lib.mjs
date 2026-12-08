import {createClient} from '@supabase/supabase-js';
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
export const json=(statusCode,data)=>({statusCode,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(data)});
export const env=n=>{const v=process.env[n];if(!v)throw new Error(`Missing environment variable: ${n}`);return v};
let client;
export function db(){if(!client)client=createClient(env('SUPABASE_URL'),env('SUPABASE_SERVICE_ROLE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}});return client}
export const sha256=s=>createHash('sha256').update(s).digest('hex');
export const token=()=>randomBytes(32).toString('hex');
export function adminOK(e){const a=Buffer.from(String(e.headers?.['x-admin-token']||'')),b=Buffer.from(String(process.env.ADMIN_API_TOKEN||''));return !!a.length&&a.length===b.length&&timingSafeEqual(a,b)}
export function cors(e){if(e.httpMethod==='OPTIONS')return{statusCode:204,headers:{'Access-Control-Allow-Origin':process.env.STORE_PUBLIC_URL||'*','Access-Control-Allow-Headers':'Content-Type,x-admin-token,x-qiospay-signature','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'},body:''};return null}
export async function sendEmail(to,subject,html){if(!process.env.RESEND_API_KEY||!process.env.STORE_FROM_EMAIL)throw new Error('Email belum dikonfigurasi');const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${env('RESEND_API_KEY')}`,'Content-Type':'application/json'},body:JSON.stringify({from:env('STORE_FROM_EMAIL'),to:[to],subject,html})});if(!r.ok)throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0,300)}`);return r.json()}
export async function sendWhatsApp(to,text){const phone=String(to).replace(/\D/g,'').replace(/^0/,'62');if(!process.env.WHATSAPP_TOKEN||!process.env.WHATSAPP_PHONE_NUMBER_ID)throw new Error('WhatsApp Cloud API belum dikonfigurasi');const version=process.env.WHATSAPP_GRAPH_VERSION||'v22.0';const r=await fetch(`https://graph.facebook.com/${version}/${env('WHATSAPP_PHONE_NUMBER_ID')}/messages`,{method:'POST',headers:{Authorization:`Bearer ${env('WHATSAPP_TOKEN')}`,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:phone,type:'text',text:{body:text}})});if(!r.ok)throw new Error(`WhatsApp ${r.status}: ${(await r.text()).slice(0,300)}`);return r.json()}
