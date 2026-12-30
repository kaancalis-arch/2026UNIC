
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = path.resolve('supabase/functions');
const studentId = 'b1000000-0000-4000-8000-000000000001';
const branchId = 'b2000000-0000-4000-8000-000000000002';
const actorId = 'b3000000-0000-4000-8000-000000000003';
const reportId = 'b4000000-0000-4000-8000-000000000004';
const content = {title:'Örnek',summary:'Konuşma becerini geliştirebilirsin.',observations:[],questions:[],actions:['IELTS desteği al.'],warning:'Taslak'};
function makeRuntime({ role='Admin', authorized=true, allowed=true, crossBranch=false, providerFailure=false } = {}) {
  let handler;
  const calls = [];
  const actor = {id:actorId,role,full_name:'Kurgusal Danışman',branch_id:crossBranch?'another-branch':branchId,status:'active'};
  const student = {id:studentId,branch_id:branchId,counselor_id:actorId, education_status:'High School', interests:['math@example.test'], analysis:{language:{examType:'IELTS',examScore:'6.0'}, privateNote:'do not send'}, first_name:'Do not send', email:'do-not-send@example.test'};
  const report={id:reportId,student_id:studentId,branch_id:branchId,report_type:'post_meeting_report',status:'draft',deterministic_result:{},generated_content:content,counselor_content:content,provider:'openai',model:'test-model',prompt_version:'unic-ai-advisor-v2',generated_by:actorId,approved_by:null,approved_at:null,created_at:'2026-01-01',updated_at:'2026-01-01'};
  const admin={
    auth:{getUser:async token => token==='test-token'&&authorized?{data:{user:{id:actorId}},error:null}:{data:{user:null},error:{}}},
    from(table){
      calls.push(['from',table]);
      let mutation=null;
      const q={
        select(){return q;},eq(){return q;},order(){return q;},limit(){return q;},is(){return q;},
        insert(value){mutation=['insert',value];calls.push(['insert',table,value]);return q;},
        update(value){mutation=['update',value];calls.push(['update',table,value]);return q;},
        delete(){calls.push(['delete',table]);return q;},
        single(){return q.maybeSingle();},
        async maybeSingle(){
          if(table==='system_users')return {data:actor,error:null};
          if(table==='branches')return {data:{id:branchId,status:'active'},error:null};
          if(table==='student_profiles')return {data:student,error:null};
          if(table==='ai_advisor_reports'){
            if(mutation?.[0]==='update') Object.assign(report,mutation[1]);
            return {data:{...report},error:null};
          }
          throw Error('unexpected maybeSingle '+table);
        },
        then(resolve,reject){return Promise.resolve({data:table==='ai_advisor_rules'?[]:null,error:null}).then(resolve,reject);}
      };
      return q;
    },
    async rpc(name,args){calls.push(['rpc',name,args]);return {data:name==='begin_ai_request'?[{allowed}]:null,error:null};}
  };
  const provider={name:'openai',model:'test-model',generateReport:async input=>{calls.push(['provider',input]);if(providerFailure)throw new Error('mock provider failure');return content;}};
  const deno={env:{get:key=>({SUPABASE_URL:'https://test.invalid',SUPABASE_SERVICE_ROLE_KEY:'not-a-key',ALLOWED_ORIGINS:'https://test.invalid'})[key]},serve:cb=>{handler=cb;}};
  const cache=new Map();
  function getModule(file){
    if(cache.has(file))return cache.get(file).exports;
    const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
    const module={exports:{}};cache.set(file,module);
    const requireMock=id=>{
      if(id.startsWith('https://esm.sh/'))return {createClient:()=>admin};
      if(id==='./provider.ts')return {getAdvisorProvider:()=>provider};
      if(id==='./providers/openai.ts')return {sanitizeContent:v=>v};
      if(id.startsWith('.'))return getModule(path.resolve(path.dirname(file),id));
      throw new Error('Unexpected import '+id);
    };
    new Function('exports','module','require','Deno',code)(module.exports,module,requireMock,deno);
    return module.exports;
  }
  getModule(path.join(root,'ai-advisor/index.ts'));
  const send=async (operation, extra={}, bearer=true)=> {
    const res=await handler(new Request('https://test.invalid',{method:'POST',headers:{'Content-Type':'application/json',...(bearer?{Authorization:'Bearer test-token'}:{})},body:JSON.stringify({operation,...extra})}));
    return {status:res.status,body:await res.json()};
  };
  return {calls,send,report};
}

test('anonymous, student, and non-admin provider diagnostic rejected', async () => {
  assert.equal((await makeRuntime({authorized:false}).send('test_provider')).status,401);
  assert.equal((await makeRuntime({role:'Öğrenci'}).send('test_provider')).status,403);
  assert.equal((await makeRuntime({role:'Danışman'}).send('test_provider')).status,403);
});

test('admin diagnostic uses synthetic data with rate limit and no student reads or report writes', async () => {
  const rt=makeRuntime();const result=await rt.send('test_provider');
  assert.equal(result.status,200);
  assert.equal(result.body.provider_test.model,'test-model');
  const input=rt.calls.find(x=>x[0]==='provider')[1];
  assert.deepEqual(input.dataBlock.student,{});
  assert.match(input.systemInstructions,/ikinci tekil/);
  assert.ok(!rt.calls.some(x=>x[0]==='from'&&x[1]==='student_profiles'));
  assert.ok(!rt.calls.some(x=>x[0]==='insert'&&x[1]==='ai_advisor_reports'));
  assert.deepEqual(rt.calls.filter(x=>x[0]==='rpc').map(x=>x[1]),['begin_ai_request','complete_ai_request']);
});

test('rate-limit denial prevents external provider calls', async () => {
  const rt=makeRuntime({allowed:false});assert.equal((await rt.send('test_provider')).status,429);
  assert.ok(!rt.calls.some(x=>x[0]==='provider'));
});

test('report generation minimizes profile data, redacts identifiers and stays a draft', async () => {
  const rt=makeRuntime();
  const result=await rt.send('generate_report',{student_id:studentId,report_type:'post_meeting_report',context:{counselor_notes:'IELTS desteği. test@example.test'}});
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.equal(result.body.report.status,'draft');
  const input=rt.calls.find(x=>x[0]==='provider')[1];
  const serialized=JSON.stringify(input.dataBlock);
  assert.ok(!serialized.includes(studentId));assert.ok(!serialized.includes('Do not send'));assert.ok(!serialized.includes('privateNote'));
  assert.ok(!serialized.includes('test@example.test'));assert.ok(!serialized.includes('math@example.test'));
  assert.match(input.systemInstructions,/ikinci tekil/);
  assert.ok(rt.calls.some(x=>x[0]==='insert'&&x[1]==='ai_advisor_reports'));
});

test('cross-branch counselor denied before provider call; unapproved report cannot share', async () => {
  const rt=makeRuntime({role:'Danışman',crossBranch:true});
  const denied=await rt.send('generate_report',{student_id:studentId,report_type:'post_meeting_report'});
  assert.equal(denied.status,403);assert.ok(!rt.calls.some(x=>x[0]==='provider'));
  const draft=makeRuntime();assert.equal((await draft.send('create_share_link',{report_id:reportId,expires_in_hours:72})).status,409);
});

test('hidden input from another report type never reaches provider and missing inputs cost nothing', async()=>{
  const rt=makeRuntime();
  const result=await rt.send('generate_report',{student_id:studentId,report_type:'pre_meeting_brief',context:{meeting_goal:'Academic planning',counselor_notes:'hidden note',current_score:'6.0'}});
  assert.equal(result.status,200);
  assert.deepEqual(rt.calls.find(x=>x[0]==='provider')[1].dataBlock.counselor_context,{meeting_goal:'Academic planning'});
  for (const type of ['post_meeting_report','language_assessment']) {
    const missing=makeRuntime();
    assert.equal((await missing.send('generate_report',{student_id:studentId,report_type:type,context:{meeting_goal:'unrelated'}})).status,400);
    assert.ok(!missing.calls.some(x=>x[0]==='provider'||x[0]==='rpc'));
  }
});

test('advisor edit is persisted and approved without a second provider call',async()=>{
  const rt=makeRuntime();
  const generated=await rt.send('generate_report',{student_id:studentId,report_type:'post_meeting_report',context:{counselor_notes:'Synthetic IELTS meeting'}});
  assert.equal(generated.status,200);
  const edited={...content,actions:['First follow-up','Second follow-up']};
  const saved=await rt.send('update_draft',{report_id:reportId,content:edited});
  assert.equal(saved.status,200);assert.deepEqual(saved.body.report.counselor_content,edited);
  const approved=await rt.send('approve_report',{report_id:reportId});
  assert.equal(approved.status,200);assert.equal(approved.body.report.status,'approved');assert.deepEqual(approved.body.report.counselor_content,edited);
  assert.equal(rt.calls.filter(x=>x[0]==='provider').length,1);
});

test('approval locks the draft, preventing subsequent edits',async()=>{
  const rt=makeRuntime();assert.equal((await rt.send('approve_report',{report_id:reportId})).status,200);
  assert.equal(rt.report.status,'approved');
  assert.equal((await rt.send('update_draft',{report_id:reportId,content})).status,409);
});

test('OpenAI provider sends strict structured output without storage and validates the response',async()=>{
  const safeErrorFile=path.join(root,'_shared/safeErrors.ts');
  const safeModule={exports:{}};
  const safeCode=ts.transpileModule(fs.readFileSync(safeErrorFile,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  new Function('exports','module','require',safeCode)(safeModule.exports,safeModule,()=>{throw Error('unexpected import')});
  const providerFile=path.join(root,'ai-advisor/providers/openai.ts');
  const js=ts.transpileModule(fs.readFileSync(providerFile,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const mockModule={exports:{}};
  let request;
  let responseContent=content;
  const mockFetch=async (url,options)=>{
    request={url,body:JSON.parse(options.body)};
    return new Response(JSON.stringify({model:'gpt-test-model', usage:{input_tokens:321,input_tokens_details:{cached_tokens:100},output_tokens:123,output_tokens_details:{reasoning_tokens:12},total_tokens:444},output:[{content:[{type:'output_text',text:JSON.stringify(responseContent)}]}]}),{status:200,headers:{'x-request-id':'req_mock_usage'}});
  };
  let apiKey='synthetic-key';
  const deno={env:{get:key=>({OPENAI_API_KEY:apiKey,OPENAI_MODEL:'gpt-test-model'})[key]}};
  new Function('exports','module','require','Deno','fetch',js)(mockModule.exports,mockModule,id=>{assert.equal(id,'../../_shared/safeErrors.ts');return safeModule.exports},deno,mockFetch);
  const provider=mockModule.exports.createOpenAIProvider();
  let usage;
  const result=await provider.generateReport({systemInstructions:'Test',dataBlock:{synthetic:'only'},onUsage:value=>{usage=value;}});
  assert.deepEqual(usage,{model:'gpt-test-model',input_tokens:321,cached_input_tokens:100,output_tokens:123,reasoning_tokens:12,total_tokens:444,request_id:'req_mock_usage'});
  assert.equal(request.url,'https://api.openai.com/v1/responses');
  assert.equal(request.body.store,false);assert.equal(request.body.text.format.strict,true);assert.equal(request.body.model,'gpt-test-model');
  assert.equal(result.summary,content.summary);assert.notEqual(result.warning,content.warning);
  responseContent={invalid:true};
  await assert.rejects(provider.generateReport({systemInstructions:'Test',dataBlock:{}}),e=>e.status===502);
  apiKey='';assert.throws(()=>mockModule.exports.createOpenAIProvider(),e=>e.status===500);
});

test('meeting extraction requires reviewed text and same-student access before any paid call',async()=>{
  for (const extra of [{reviewed:false,transcript:'text'}, {reviewed:true,transcript:' '}, {reviewed:true,transcript:'a'.repeat(80001)}]) {
    const rt=makeRuntime();
    assert.equal((await rt.send('extract_meeting_notes',{student_id:studentId,...extra})).status,400);
    assert.ok(!rt.calls.some(x=>x[0]==='provider'||x[0]==='rpc'));
  }
  const other=makeRuntime({role:'Danışman',crossBranch:true});
  assert.equal((await other.send('extract_meeting_notes',{student_id:studentId,reviewed:true,transcript:'Test'})).status,403);
  assert.ok(!other.calls.some(x=>x[0]==='provider'));
  const limited=makeRuntime({allowed:false});
  assert.equal((await limited.send('extract_meeting_notes',{student_id:studentId,reviewed:true,transcript:'Test'})).status,429);
  assert.ok(!limited.calls.some(x=>x[0]==='provider'));
});
test('long reviewed transcript is not truncated; identifiers are redacted and no student report is saved',async()=>{
  const rt=makeRuntime();
  const transcript='IELTS '+ 'ö'.repeat(12000)+' tail-sentinel test@example.test';
  const result=await rt.send('extract_meeting_notes',{student_id:studentId,reviewed:true,transcript});
  assert.equal(result.status,200,JSON.stringify(result.body));
  assert.ok(result.body.meeting_notes);
  const input=rt.calls.find(x=>x[0]==='provider')[1];
  assert.match(input.dataBlock.reviewed_meeting_transcript,/tail-sentinel/);
  assert.ok(!JSON.stringify(input).includes('test@example.test'));
  assert.deepEqual(Object.keys(input.dataBlock),['reviewed_meeting_transcript']);
  assert.ok(!rt.calls.some(x=>x[0]==='insert'&&x[1]==='ai_advisor_reports'));
  const audit=rt.calls.find(x=>x[0]==='insert'&&x[1]==='ai_advisor_audit_log')[2];
  assert.equal(audit.metadata.operation,'extract_meeting_notes');
  assert.equal(audit.report_id,null);
  const old=makeRuntime();
  assert.equal((await old.send('generate_report',{student_id:studentId,report_type:'post_meeting_report',context:{counselor_notes:transcript}})).status,413);
  assert.ok(!old.calls.some(x=>x[0]==='provider'));
});
