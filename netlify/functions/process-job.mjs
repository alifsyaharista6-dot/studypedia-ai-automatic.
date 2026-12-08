import {json,db,env} from './_lib.mjs';
import {generateArtifact} from './_shared/generator.mjs';
import {sendEmail,sendWhatsApp} from './_lib.mjs';
export async function handler(e){if(e.httpMethod!=='POST')return json(405,{error:'Method not allowed'});const secret=String(e.headers?.['x-job-secret']||'');if(!process.env.JOB_SECRET||secret!==process.env.JOB_SECRET)return json(401,{error:'Unauthorized'});
 const {data:jobs,error}=await db().from('generation_jobs').select('*,orders(*)').eq('status','queued').order('created_at').limit(3);if(error) return json(500,{error:'Queue unavailable'});
 const results=[];for(const job of jobs||[]){const order=Array.isArray(job.orders)?job.orders[0]:job.orders;if(!order)continue;await db().from('generation_jobs').update({status:'processing',attempts:(job.attempts||0)+1,started_at:new Date().toISOString()}).eq('id',job.id);
 try{const artifact=await generateArtifact(order);const path=`${order.order_id}/${artifact.filename}`;const bytes=artifact.buffer;const {error:up}=await db().storage.from('deliverables').upload(path,bytes,{contentType:artifact.mimeType,upsert:true});if(up)throw up;const {data:signed,error:sg}=await db().storage.from('deliverables').createSignedUrl(path,60*60*24*14);if(sg)throw sg;
 await db().from('orders').update({status:'completed',result_path:path,completed_at:new Date().toISOString()}).eq('order_id',order.order_id);
 const message=`STUDYPEDIA: Pesanan ${order.order_id} selesai. File: ${signed.signedUrl} (tautan berlaku 14 hari).`;
 let email='sent',wa='sent';try{await sendEmail(order.customer_email,`File STUDYPEDIA siap — ${order.order_id}`,`<p>Pesanan Anda selesai.</p><p><a href="${signed.signedUrl}">Unduh ${artifact.filename}</a> (tautan berlaku 14 hari).</p>`)}catch(err){email='failed';console.error('email',err)}
 try{await sendWhatsApp(order.customer_phone,message)}catch(err){wa='failed';console.error('whatsapp',err)}
 await db().from('generation_jobs').update({status:'completed',finished_at:new Date().toISOString(),delivery_email:email,delivery_whatsapp:wa,last_error:null}).eq('id',job.id);results.push({order_id:order.order_id,status:'completed',email,whatsapp:wa});
 }catch(err){console.error('generation',order.order_id,err);const attempts=(job.attempts||0)+1;await db().from('generation_jobs').update({status:attempts>=3?'failed':'queued',last_error:String(err.message||err).slice(0,1000)}).eq('id',job.id);if(attempts>=3)await db().from('orders').update({status:'generation_failed'}).eq('order_id',order.order_id);results.push({order_id:order.order_id,status:'failed',message:'Generation failed; retry policy applied'})}}
 return json(200,{processed:results.length,results})}
