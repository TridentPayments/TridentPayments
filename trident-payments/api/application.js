// Same-origin Vercel function. No Google URL or secret is exposed to browsers.
const required = {full_name:[2,120],email:[3,254],phone:[10,20],city_state:[1,120],current_role:[1,120],why_trident:[20,1500]};
const optional = {instagram:31,commitment:20,experience_level:20,relevant_experience:1500,utm_source:100,utm_medium:100,utm_campaign:100,utm_content:100,utm_term:100};
const emailRE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const uuidRE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function cleanUrl(raw) {
  try { const u = new URL(raw); return ['http:','https:'].includes(u.protocol) ? (u.origin+u.pathname).slice(0,500) : ''; } catch { return ''; }
}
export function sanitize(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.consent_to_contact !== 'yes' || !uuidRE.test(body.request_id || '') || body.website) return null;
  const out = {};
  for (const [k,[min,max]] of Object.entries(required)) {
    if (typeof body[k] !== 'string') return null;
    const v=body[k].trim(); if(v.length<min || v.length>max) return null; out[k]=v;
  }
  for (const [k,max] of Object.entries(optional)) {
    const v=body[k]??''; if(typeof v!=='string'||v.length>max) return null; out[k]=v.trim();
  }
  const phone=out.phone.replace(/\D/g,'').replace(/^1(?=\d{10}$)/,'');
  if(!emailRE.test(out.email)||!/^[2-9]\d{2}[2-9]\d{6}$/.test(phone)) return null;
  if(out.instagram&&!/^@?(?!.*\.\.)(?!.*\.$)[A-Za-z0-9._]{1,30}$/.test(out.instagram)) return null;
  if(!['','not specified','full-time','part-time','unsure'].includes(out.commitment)||!['','not specified','none','under-1','1-3','3-plus'].includes(out.experience_level)) return null;
  return {...out,email:out.email.toLowerCase(),phone,request_id:body.request_id,consent_to_contact:'yes',landing_page:cleanUrl(body.landing_page),referrer:cleanUrl(body.referrer)};
}
export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({ok:false});}
  const origin=req.headers.origin;
  // Allow the live custom domain and the exact Vercel preview host for testing.
  const host=String(req.headers.host||'');
  const allowed=['https://www.tridentpayments.info','https://tridentpayments.info','https://tridentpayments.vercel.app'];
  if(!allowed.includes(origin)&&!(host.endsWith('.vercel.app')&&origin==='https://'+host)) return res.status(403).json({ok:false});
  if(!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return res.status(415).json({ok:false});
  let body;
  try {const raw=typeof req.body==='string'?req.body:JSON.stringify(req.body);if(!raw||raw.length>12000)return res.status(413).json({ok:false});body=JSON.parse(raw);}catch{return res.status(400).json({ok:false});}
  const application=sanitize(body);
  if(!application)return res.status(400).json({ok:false});
  const url=process.env.RECRUITING_SCRIPT_URL, token=process.env.RECRUITING_SCRIPT_SECRET;
  if(!url||!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)||!token||token.length<32)return res.status(503).json({ok:false});
  try {
    const upstream=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,application}),redirect:'follow',signal:AbortSignal.timeout(15000)});
    const result=await upstream.json();
    if(!upstream.ok||result.ok!==true||result.request_id!==application.request_id)return res.status(result.code==='rate_limit'?429:502).json({ok:false});
    return res.status(200).json({ok:true,request_id:application.request_id});
  } catch {return res.status(502).json({ok:false});}
}
