const frame=document.getElementById('frame'),report=document.getElementById('report'),results=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(test,time=10000)=>{const start=performance.now();while(!test()){if(performance.now()-start>time)throw Error('Timed out waiting for app state');await wait(50);}};
const check=(name,fn)=>{try{fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,detail:String(e)});}};
const assert=(v,m='Assertion failed')=>{if(!v)throw Error(m);};
const draw=()=>{const failed=results.filter(r=>!r.pass).length;document.title=`Rebuild: ${results.length-failed} passed / ${failed} failed`;report.textContent=document.title+'\nDOM + worker checks only\n'+JSON.stringify(results,null,2);};
try{
 await until(()=>frame.contentDocument?.querySelector('#analyze')&&frame.contentDocument.body.dataset.workerReady==='true');
 const doc=frame.contentDocument,win=frame.contentWindow,q=s=>doc.querySelector(s),click=s=>{const el=q(s);assert(el,'Missing '+s);el.click();},navigate=async(path)=>{const a=doc.createElement('a');a.href=path;a.dataset.siteLink='';doc.body.append(a);a.click();a.remove();await wait(130);};
 check('Legacy scanner demo is removed, not hidden',()=>assert(!q('#interpretation-example,.source-scanner,.scanner-demo,#scanner-left,#scanner-right')&&!doc.body.textContent.includes('TWO POSSIBLE WEBSITES')));
 check('Old visible build badge is absent',()=>assert(!q('#build-identity')));
 check('Workspace uses selected pink and pear surfaces',()=>assert(win.getComputedStyle(q('.workspace-head')).backgroundColor==='rgb(217, 178, 187)'&&win.getComputedStyle(q('.guide')).backgroundColor==='rgb(222, 229, 179)'));
 check('Workspace is a separate route',()=>assert(win.location.pathname==='/workspace'&&!q('#workspace-content').hidden&&q('#home-content').hidden&&q('#entry-content').hidden));
 check('Only one main landmark visible',()=>assert([...doc.querySelectorAll('main')].filter(e=>!e.hidden&&!e.closest('[hidden]')).length===1));
 click('#try-example');await wait(60);check('Example loads into original CodeMirror editor',()=>assert(q('.cm-content').textContent==='Build a modern website quickly'));
 click('#analyze');await until(()=>!q('#results').hidden&&q('#live-status').textContent.includes('Analysis complete'));
 check('Real worker returns expected blocked example',()=>assert(q('#live-status').textContent.includes('1 of 7 decisions settled, 14%. BLOCKED.')));
 check('All finding quotes occur in the actual request',()=>{const text=q('.cm-content').textContent;const quotes=[...doc.querySelectorAll('.source-quote')];assert(quotes.length>0);for(const el of quotes)assert(text.includes(el.textContent.replace(/^[“"]|[”"]$/g,'')),el.textContent);});
 click('#tab-brief');await wait(70);check('Structured brief retains Budget and manual-edit disclosure',()=>assert(!q('#panel-brief').hidden&&q('#panel-brief').textContent.includes('Budget')&&q('#panel-brief').textContent.includes('never settle engine decisions')));
 click('#tab-questions');await wait(60);check('Ranked questions still available',()=>assert(!q('#panel-questions').hidden&&q('#panel-questions').textContent.includes('budget')));
 click('#tab-ledger');await wait(60);check('Decision ledger still available',()=>assert(!q('#panel-ledger').hidden&&q('#panel-ledger').textContent.length>80));
 click('#tab-changes');await wait(60);check('Scope changes still available',()=>assert(!q('#panel-changes').hidden&&q('#panel-changes').textContent.length>40));
 click('#demo-reply');await wait(50);check('Reply action remains declaration gated',()=>assert(q('#apply-reply').disabled&&q('#client-reply').value.length>0));
 q('#reply-client').click();q('#reply-owner').click();await wait(30);click('#apply-reply');await until(()=>q('#live-status').textContent.includes('57%'));
 check('Reviewed reply appends original without replacing it',()=>assert(q('.cm-content').textContent.startsWith('Build a modern website quickly')&&q('.cm-content').textContent.includes('5 pages: home')));
 check('Reply gives real computed readiness, not a marketing metric',()=>assert(q('#live-status').textContent.includes('57%')&&q('#live-status').textContent.includes('BLOCKED')));
 const textBefore=q('.cm-content').textContent;await navigate('/help');check('Help route hides workspace without destroying it',()=>assert(q('#workspace-content').hidden&&!q('#public-page').hidden&&q('.cm-content').textContent===textBefore));
 await navigate('/workspace');check('In-app return preserves request and results',()=>assert(!q('#results').hidden&&q('.cm-content').textContent===textBefore));
 await navigate('/start');check('Get Started is a separate non-auth entry page',()=>assert(!q('#entry-content').hidden&&q('#workspace-content').hidden&&!q('input[type=password]')));
 await navigate('/#story');check('Story has Request → Evidence → Open questions → Brief',()=>assert(doc.querySelectorAll('[role=tab][id^=story-tab]').length===4,q('#home-content').dataset.renderError??'Story tabs missing'));
 click('#story-tab-2');await wait(70);check('Story unknowns remain explicitly unanswered',()=>assert(q('#story-stage').textContent.includes('To be confirmed')&&q('#story-stage').textContent.includes('No budget was stated in this illustrative request.')));
 q('#story-tab-2').dispatchEvent(new win.KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));await wait(70);check('Story tabs support keyboard movement',()=>assert(q('#story-tab-3').getAttribute('aria-selected')==='true'));
 click('.document-toggle');await wait(120);check('Folder opens its explicit document list',()=>assert(q('.document-toggle').getAttribute('aria-expanded')==='true'&&!q('#document-choices').hidden));
 click('.document-choice');await wait(70);check('Folder selects illustrative source contents',()=>assert(q('.document-inspector').textContent.includes('Include a contact form.')));
 click('.new-faq summary');check('FAQ expands',()=>assert(q('.new-faq details').open));
 click('[data-motion-toggle]');await wait(100);check('Pause site motion updates explicit preference',()=>assert(doc.documentElement.dataset.appMotion==='paused'));
 click('[data-motion-toggle]');await wait(100);check('Resume site motion restores running preference',()=>assert(doc.documentElement.dataset.appMotion==='running'));
 for(const width of [320,375,768,1280,3840]){
  frame.width=String(width);frame.style.transform=width>1280?`scale(${1280/width})`:'';await wait(180);
  for(const path of ['/#story','/start','/workspace']){
   await navigate(path);await wait(100);check(`${width}px ${path} has no page-level horizontal overflow`,()=>assert(doc.documentElement.scrollWidth<=win.innerWidth+1,`scrollWidth=${doc.documentElement.scrollWidth}; viewport=${win.innerWidth}`));
  }
  if(width===375){const toggle=q('.br-nav-toggle');toggle.click();await wait(60);check('Mobile selected nav opens',()=>assert(toggle.getAttribute('aria-expanded')==='true'));doc.dispatchEvent(new win.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await wait(60);check('Escape closes mobile selected nav',()=>assert(toggle.getAttribute('aria-expanded')==='false'&&doc.activeElement===toggle));}
 }
 frame.width='1280';frame.style.transform='';await navigate('/');win.scrollTo(0,0);await wait(250);
 check('Hero headline has stable explicit line composition',()=>assert(q('#hero-title').querySelectorAll('.cinematic-heading-line').length===3));
 check('Programmatic hero focus has no accidental rectangular outline',()=>{q('#hero-title').tabIndex=-1;q('#hero-title').focus({preventScroll:true});assert(win.getComputedStyle(q('#hero-title')).outlineStyle==='none');});
 check('CTA navigation uses real anchor semantics',()=>assert(q('.new-hero .br-specular').tagName==='A'&&q('.new-hero .br-specular').getAttribute('href')==='/start'));
 check('Brand has actual text, not only CSS generated content',()=>assert(q('.brand-word').textContent==='BriefReady'));
 await until(()=>q('.cinematic-scene').dataset.sceneState==='running');const firstTransform=q('[data-scene-paper]').getAttribute('transform');await wait(180);
 check('Hero artwork actually animates after the intro',()=>assert(q('[data-scene-paper]').getAttribute('transform')!==firstTransform));
 click('[data-motion-toggle]');await wait(100);check('Site pause stops cinematic artwork too',()=>assert(q('.cinematic-scene').dataset.sceneState==='static'));
 click('[data-motion-toggle]');await wait(120);check('Site resume wakes cinematic artwork',()=>assert(q('.cinematic-scene').dataset.sceneState==='running'));
 const runway=q('.story-scroll-runway'),grid=q('.story-grid');win.scrollTo({top:win.scrollY+runway.getBoundingClientRect().top-112+(runway.offsetHeight-grid.offsetHeight)*.65,behavior:'instant'});await wait(250);check('Desktop scrolling advances the cinematic story',()=>assert(q('#story-tab-2').getAttribute('aria-selected')==='true'));check('Hero animation sleeps once scrolled offscreen',()=>assert(q('.cinematic-scene').dataset.sceneState==='sleeping'));
 const savedStoryY=win.scrollY;await navigate('/start');await wait(100);win.history.back();await until(()=>win.location.pathname==='/');await wait(180);check('Browser Back restores the previous landing scroll position',()=>assert(Math.abs(win.scrollY-savedStoryY)<3,`Expected ${savedStoryY}, got ${win.scrollY}`));await navigate('/start');await wait(100);check('Leaving homepage sleeps its animation loop',()=>assert(q('.cinematic-scene').dataset.sceneState==='sleeping'));
 check('Entry navigation resets to top instead of cropping its heading',()=>assert(win.scrollY<5));
 frame.width='375';await wait(100);click('.br-nav-toggle');await wait(50);await navigate('/start');await wait(60);check('Route changes close an open mobile menu',()=>assert(q('.br-nav-toggle').getAttribute('aria-expanded')==='false'));
 await navigate('/');win.scrollTo(0,0);
}catch(e){results.push({name:'Harness completed',pass:false,detail:String(e)});}
draw();
