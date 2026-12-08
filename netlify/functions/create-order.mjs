import {json,db,env,cors} from './_lib.mjs';
const TYPES=['pptx','docx','pdf','xlsx','image','bundle'];
export async function handler(e){const pre=cors(e);if(pre)return pre;if(e.httpMethod!=='POST')return json(405,{error:'Method not allowed'});try{
 const x=JSON.parse(e.body||'{}');const name=String(x.name||'').trim(),email=String(x.email||'').trim().toLowerCase(),phone=String(x.phone||'').trim(),description=String(x.description||'').trim(),kind=String(x.kind||'').toLowerCase(),title=String(x.title||'').trim();
 if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone.replace(/\D/g,'').length<9||description.length<30||description.length>6000||!TYPES.includes(kind)||!title)return json(400,{error:'Lengkapi nama, email, WhatsApp, jenis file, judul, dan deskripsi (30–6000 karakter).'});
 const {data:service,error:se}=await db().from('services').select('id,name,price,is_active').eq('slug',String(x.service_slug||'')).eq('is_active',true).single();if(se||!service)return json(400,{error:'Layanan tidak ditemukan atau sedang nonaktif.'});
 const order_id=`SP-${Date.now()}-${crypto.randomUUID().slice(0,6).toUpperCase()}`;
 const {error:oe}=await db().from('orders').insert({order_id,customer_name:name,customer_email:email,customer_phone:phone,service_id:service.id,service_name:service.name,output_type:kind,title,description,amount:Number(service.price),status:'pending'});if(oe)throw oe;
 const root=env('STORE_PUBLIC_URL').replace(/\/$/,'');
 const r=await fetch('https://my.qiospay.com/v1/invoices',{method:'POST',headers:{'x-api-key':env('QIOSPAY_API_KEY'),'Content-Type':'application/json'},body:JSON.stringify({order_id,amount:Number(service.price),keterangan:`STUDYPEDIA ${order_id}`,callback_url:`${root}/api/qiospay-webhook`,redirect_url:`${root}/order.html?order_id=${encodeURIComponent(order_id)}`})});
 const raw=await r.text();let p={};try{p=JSON.parse(raw)}catch{}if(!r.ok)throw new Error(`QiosPay ${r.status}: ${raw.slice(0,250)}`);const inv=p.data||p;if(!inv.pay_url||!inv.id)throw new Error('QiosPay response missing invoice fields');
 const {error:up}=await db().from('orders').update({qiospay_invoice_id:String(inv.id),payment_url:inv.pay_url,payment_expires_at:inv.expires_at||null}).eq('order_id',order_id);if(up)throw up;
 return json(201,{order_id,amount:Number(service.price),payment_url:inv.pay_url,status:'pending'});
 }catch(err){console.error('create-order',err);return json(500,{error:'Pesanan belum dapat dibuat. Periksa konfigurasi pembayaran dan database.'})}}
