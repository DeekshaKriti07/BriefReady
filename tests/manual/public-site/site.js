const frame=document.querySelector('#subject'),status=document.querySelector('#status'),records=[];
const doc=()=>frame.contentDocument,win=()=>frame.contentWindow;
// Split-letter headings expose one stable accessible name, not concatenated word tokens.
const headingName=()=>doc().querySelector('#page-heading')?.getAttribute('aria-label')??doc().querySelector('#page-heading')?.textContent;
const assert=(value,message)=>{if(!value)throw Error(message);};
const wait=async(fn)=>{const until=Date.now()+15000;while(!fn()){if(Date.now()>until)throw Error('Actual DOM timed out');await new Promise(r=>setTimeout(r,60));}};
const clickLink=(text,scope='footer')=>{const anchor=[...doc().querySelectorAll(scope+' a')].find(a=>a.textContent===text);assert(anchor,'Missing '+text);anchor.click();};
async function step(name,fn){status.textContent=name;try{records.push({name,status:'PASS',evidence:await fn()});}catch(e){records.push({name,status:'FAIL',error:String(e)});throw e;}}
async function scan(name){const r=await win().axe.run(doc());records.push({name:'axe '+name,status:r.violations.length?'FAIL':'PASS',evidence:{version:win().axe.version,violations:r.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),incomplete:r.incomplete.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))}))}});}
document.querySelector('#run').addEventListener('click',()=>{void(async()=>{
 records.length=0;document.querySelector('#run').disabled=true;
 try{
 await wait(()=>doc().body.dataset.workerReady==='true');
 await new Promise((resolve,reject)=>{const s=doc().createElement('script');s.src='/__qa/axe.min.js';s.onload=resolve;s.onerror=reject;doc().head.append(s);});
 await step('Actual worker acceptance, 14% BLOCKED',async()=>{doc().querySelector('#try-example').click();doc().querySelector('#analyze').click();await wait(()=>doc().querySelector('.percent')?.textContent==='14%');doc().querySelector('#tab-brief').click();const draft=doc().querySelector('#brief-text');draft.value='A manual draft kept across navigation.';draft.dispatchEvent(new (win().Event)('input',{bubbles:true}));return doc().querySelector('.gate').textContent;});
 for(const [label,path] of [['About BriefReady','/about'],['Privacy','/privacy'],['Usage & limitations','/terms'],['Help & guidance','/help']]){
 await step('Navigate '+path,()=>{clickLink(label);assert(win().location.pathname===path,'Wrong URL');assert(doc().querySelector('#workspace-content').hidden,'Workspace visible on public route');assert(!doc().querySelector('#public-page').hidden,'Public route hidden');assert(doc().activeElement.id==='page-heading','Heading focus missing');assert(doc().querySelectorAll('main:not([hidden])').length===1,'Multiple visible main landmarks');return {title:doc().title,heading:headingName()};});
 await scan(path);
 }
 await step('Back/forward actually updates route',async()=>{win().history.back();await wait(()=>win().location.pathname==='/terms');assert(headingName()==='Usage & limitations.','Back failed');win().history.forward();await wait(()=>win().location.pathname==='/help');return 'Back to terms, forward to help';});
 await step('Workspace and manually edited draft preserved',()=>{clickLink('Workspace');assert(doc().querySelector('.percent').textContent==='14%','Readiness reset');assert(doc().querySelector('#brief-text').value==='A manual draft kept across navigation.','Draft lost');return 'Editor/worker not reinitialised';});
 clickLink('Privacy');
 for(const width of [375,768,1440]){
 frame.style.width=width+'px';await new Promise(r=>setTimeout(r,120));
 await step('No horizontal overflow at '+width,()=>{assert(doc().documentElement.scrollWidth<=win().innerWidth,'Horizontal overflow');return {viewport:win().innerWidth,scrollWidth:doc().documentElement.scrollWidth};});await scan('privacy width '+width);
 }
 await step('Reload deep link /privacy',async()=>{frame.src='/privacy';await new Promise(r=>frame.addEventListener('load',r,{once:true}));await wait(()=>doc().querySelector('#page-heading'));assert(headingName()==='Privacy, in plain language.','Reload lost route');return 'Direct production deep link';});
 await step('Host sends HTTP 404 for unknown route and UI recovers',async()=>{const response=await fetch('/not-a-real-page');assert(response.status===404,'Not HTTP 404');frame.src='/not-a-real-page';await new Promise(r=>frame.addEventListener('load',r,{once:true}));await wait(()=>doc().querySelector('#page-heading'));assert(headingName()==='This page went off brief.','Missing 404 view');assert(!doc().querySelector('#public-page script'),'Unexpected script');clickLink('Workspace');assert(!doc().querySelector('#workspace-content').hidden,'Recovery failed');return {httpStatus:response.status};});
 status.textContent='Checks complete — review individual results and incomplete axe checks.';
 }catch(e){status.textContent='Stopped: '+String(e);}
 finally{const data={method:'Actual built dist in supplied browser iframe; real worker; local axe; QA static host models known-route 200 / unknown-route 404 (not a deployed provider test).',records};document.querySelector('#summary').textContent=JSON.stringify(data,null,2);await fetch('/__evidence',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});document.querySelector('#run').disabled=false;}
})();});
