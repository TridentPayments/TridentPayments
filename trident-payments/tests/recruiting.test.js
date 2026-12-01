import { describe, it, expect, vi, afterEach } from 'vitest';
import handler, { sanitize } from '../api/application.js';
const id='12345678-1234-1234-1234-123456789abc';
const valid={request_id:id,full_name:'Synthetic Test',email:'TEST@example.com',phone:'(407) 555-0123',city_state:'Orlando, FL',current_role:'Sales',why_trident:'Synthetic recruiting integration test only.',consent_to_contact:'yes',commitment:'part-time',experience_level:'1-3',landing_page:'https://www.tridentpayments.info/?private=remove'};
function response(){return {code:0,body:null,setHeader:vi.fn(),status(n){this.code=n;return this},json(v){this.body=v;return this}}}
function req(body=valid){return {method:'POST',headers:{origin:'https://www.tridentpayments.info',host:'www.tridentpayments.info','content-type':'application/json'},body}}
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals()});
describe('recruiting submission',()=>{
  it('normalizes and limits collected information',()=>{
    expect(sanitize({...valid,unexpected:'discard'})).toMatchObject({email:'test@example.com',phone:'4075550123',landing_page:'https://www.tridentpayments.info/'});
    expect(sanitize(valid)).not.toHaveProperty('unexpected');
  });
  it('rejects missing consent, invalid phone, and injected option',()=>{
    expect(sanitize({...valid,consent_to_contact:'no'})).toBeNull();
    expect(sanitize({...valid,phone:'123'})).toBeNull();
    expect(sanitize({...valid,commitment:'other'})).toBeNull();
  });
  it('does not accept invalid application or foreign origin',async()=>{
    const a=response();await handler(req({...valid,email:'invalid'}),a);expect(a.code).toBe(400);
    const b=response();await handler({...req(),headers:{...req().headers,origin:'https://other.example'}},b);expect(b.code).toBe(403);
  });
  it('fails closed when not configured',async()=>{
    vi.stubEnv('RECRUITING_SCRIPT_URL','');vi.stubEnv('RECRUITING_SCRIPT_SECRET','');
    const r=response();await handler(req(),r);expect(r.code).toBe(503);
  });
  it('requires upstream acknowledgement before reporting success',async()=>{
    vi.stubEnv('RECRUITING_SCRIPT_URL','https://script.google.com/macros/s/test/exec');vi.stubEnv('RECRUITING_SCRIPT_SECRET','s'.repeat(40));
    const mock=vi.fn().mockResolvedValue({ok:true,json:async()=>({ok:false})});vi.stubGlobal('fetch',mock);
    const a=response();await handler(req(),a);expect(a.code).toBe(502);
    mock.mockResolvedValue({ok:true,json:async()=>({ok:true,request_id:id})});
    const b=response();await handler(req(),b);expect(b.code).toBe(200);expect(b.body).toEqual({ok:true,request_id:id});
    expect(JSON.parse(mock.mock.calls[1][1].body).token).toBe('s'.repeat(40));
  });
});
