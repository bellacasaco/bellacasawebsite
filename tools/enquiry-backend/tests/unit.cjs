const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs'), {webcrypto}=require('node:crypto');
const root=__dirname+'/../../../';
const frontend=fs.readFileSync(root+'assets/js/lead-delivery.js','utf8').replace("var ENDPOINT = '';", "var ENDPOINT = 'https://script.google.com/macros/s/LOCAL_TEST/exec';");
const thanks=fs.readFileSync(root+'thank-you.html','utf8').match(/<script>\s*\(function \(\) \{\s*var receipt[\s\S]*?<\/script>/)[0].replace(/<\/?script>/g,'');
function store(){const m=new Map();return {getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
function element(){return {textContent:'',disabled:false,focus(){},classList:{add(){},remove(){}},setAttribute(){},removeAttribute(){}}}
const fields={renovating:'Main bathroom',owns_home:'Yes, I live in it',suburb:'Doreen',start_when:'Within 1 to 3 months',name:'Local QA Visitor',phone:'0412345678',email:'qa@example.invalid',best_time_to_call:'Morning',lead_grade:'HOT',source_page:'/contact.html',_honey:''};
(async()=>{
 let events=[], fb=[], requests=[], nav='', fail=true, els={}, ss=store(), ls=store();
 const ctx={window:{location:{assign:u=>nav=u}},location:{search:''},document:{getElementById:k=>els[k]||(els[k]=element())},crypto:webcrypto,FormData:function(f){this.get=k=>f.fields[k]??null},AbortController,setTimeout,clearTimeout,sessionStorage:ss,localStorage:ls,gtag:(...x)=>events.push(x),fbq:(...x)=>fb.push(x),URLSearchParams,fetch:async (u,o)=>{const p=JSON.parse(o.body);requests.push(p);return fail?{ok:false}:{ok:true,json:async()=>({ok:true,stored:true,receipt:p.receipt})}}};
 vm.createContext(ctx);vm.runInContext(frontend,ctx);
 const form={fields:{...fields},querySelector:()=>({files:[]}),setAttribute(){},removeAttribute(){}}, btn=element();
 btn.textContent='Get my free price range';
 await ctx.window.BellaCasaLead.send(form,btn,'HOT');
 assert.equal(requests.length,1);assert.equal(nav,'');assert.equal(btn.disabled,false);assert(!events.some(x=>x[1]==='generate_lead'));assert(els['quiz-delivery-error'].textContent.includes('could not confirm'));
 fail=false;await ctx.window.BellaCasaLead.send(form,btn,'HOT');
 assert.equal(requests.length,2);assert.equal(requests[1].receipt,requests[0].receipt);assert(ss.getItem('bc_lead_confirmed'));assert(!events.some(x=>x[1]==='generate_lead'));
 ctx.location.search=nav.slice(nav.indexOf('?'));vm.runInContext(thanks,ctx);
 assert.equal(events.filter(x=>x[1]==='generate_lead').length,1);
 assert.equal(fb.filter(x=>x[1]==='Lead').length,1);
 vm.runInContext(thanks,ctx);assert.equal(events.filter(x=>x[1]==='generate_lead').length,1);
 ctx.location.search='';vm.runInContext(thanks,ctx);assert.equal(events.filter(x=>x[1]==='generate_lead').length,1);
 assert.match(els['ty-confirmation'].textContent,/can't verify/);
 ctx.location.search='?receipt=qa';ss.setItem('bc_lead_confirmed',JSON.stringify({receipt:'qa',grade:'HOT',t:Date.now(),qa:true}));vm.runInContext(thanks,ctx);assert.equal(events.filter(x=>x[1]==='generate_lead').length,1);
 console.log('Client: failed delivery, retry deduplication, confirmed lead, refreshed/direct page, test lead exclusion — PASS');

 const headers=['Receipt','Received (Melbourne)','Notification','Name','Mobile','Email','Renovating','Owns home','Suburb','Start','Best time','Grade','Source page','Campaign','Ad','UTM source','UTM medium','Meta click','Referrer','Photo count'];
 let rows=[headers], emails=[], mailFail=false, writeFail=false, lock=false, counts=new Map();
 const sheet={getLastRow:()=>rows.length,appendRow:r=>{if(writeFail)throw Error('write failure');rows.push(r)},getRange:(r,c,num=1,nc=1)=>({
   getValues:()=>rows.slice(r-1,r-1+num).map(a=>a.slice(c-1,c-1+nc)),
   createTextFinder:v=>({matchEntireCell:()=>({findNext:()=>rows.slice(r-1,r-1+num).some(a=>a[c-1]===v)?{}:null})}),
   setValue:v=>{rows[r-1][c-1]=v;}
 })};
 const g={ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},PropertiesService:{getScriptProperties:()=>({getProperty:k=>k==='LEADS_EMAIL'?'info@bellacasaco.com.au':'mock_sheet'})},SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush:()=>{}},
 LockService:{getScriptLock:()=>({tryLock:()=>{lock=true;return true},hasLock:()=>lock,releaseLock:()=>{lock=false}})},CacheService:{getScriptCache:()=>({get:k=>counts.get(k),put:(k,v)=>counts.set(k,v)})},
 MailApp:{sendEmail:m=>{if(mailFail)throw Error('no mail');emails.push(m)}},Utilities:{base64Decode:s=>Buffer.from(s,'base64'),newBlob:(bytes,mime,name)=>({bytes,mime,name})}};
 vm.createContext(g);vm.runInContext(fs.readFileSync(root+'tools/enquiry-backend/Code.gs','utf8'),g);
 const post=(obj)=>{const contents=JSON.stringify(obj);return g.doPost({postData:{contents},contentLength:contents.length})};
 const a={...fields,receipt:'11111111-1111-1111-1111-111111111111',name:'=SUM(1,2)',photos:[]};
 assert.equal(post(a).stored,true);assert.equal(rows.length,2);assert.equal(rows[1][3],"'=SUM(1,2)");assert.equal(emails.length,1);assert.equal(emails[0].to,'info@bellacasaco.com.au');
 assert.equal(post(a).duplicate,true);assert.equal(emails.length,1);assert.equal(rows.length,2);
 mailFail=true;
 const b={...a,receipt:'22222222-2222-2222-2222-222222222222',name:'Local QA Visitor'};
 assert.equal(post(b).stored,true);assert.equal(rows.length,3);assert.match(rows[2][2],/Alert failed/);
 writeFail=true;
 const c={...a,receipt:'33333333-3333-3333-3333-333333333333'};
 assert.equal(post(c).ok,false);assert.equal(rows.length,3);
 assert.equal(post({...a,receipt:'44444444-4444-4444-4444-444444444444',_honey:'spam'}).ok,false);
 assert.equal(post({...a,receipt:'55555555-5555-5555-5555-555555555555',phone:'invalid'}).ok,false);
 console.log('Backend mock: save before alert, fixed recipient, formula escaping, retries, mail failure recovery, invalid input — PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
