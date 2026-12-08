import {createRoot} from 'react-dom/client';
import {createElement} from 'react';
import {flushSync} from 'react-dom';
import {get,node} from './dom';
import {publicPages,resolveSiteRoute,type PublicRoute} from './public-content';
import {Landing,Entry} from '../components/story';
import {PillNavPreview} from '../components/selected';
import './public-site.css';
function link(text:string,href:string):HTMLAnchorElement{const anchor=node('a','',text);anchor.href=href;anchor.dataset.siteLink='';return anchor;}
/** Persistent workspace: routing only hides/shows it; editor/worker are never reinitialised. */
export function mountPublicSite():()=>void{
 const app=get('#app'),workspace=get<HTMLElement>('#app > main');workspace.id='workspace-content';workspace.dataset.routeHidden='';workspace.querySelector(':scope > footer')?.remove();
 const header=get<HTMLElement>('.topbar');header.id='page-top';header.replaceChildren();
 const navHost=node('div','new-nav-host');header.append(navHost);const navRoot=createRoot(navHost);flushSync(()=>navRoot.render(createElement(PillNavPreview)));
 const start=link('Get Started ↗','/start');start.className='header-start';header.append(start);
 const home=node('main','new-home');home.id='home-content';const entry=node('main','new-entry-page');entry.id='entry-content';const page=node('main','public-page');page.id='public-page';app.append(home,entry,page);
 const homeRoot=createRoot(home,{onUncaughtError:(error)=>{console.error('BriefReady landing render failed',error);home.dataset.renderError=error instanceof Error?error.message:String(error);home.replaceChildren(node('h1','','The page could not finish loading.'),node('p','','Reload to try the website again. Your current workspace remains available in this tab.'),link('Open the workspace ↗','/workspace'));}});const entryRoot=createRoot(entry);flushSync(()=>{homeRoot.render(createElement(Landing));entryRoot.render(createElement(Entry));});
 const skip=get<HTMLAnchorElement>('.skip');
 const footer=node('footer','new-footer');footer.setAttribute('aria-label','Site footer');
 const intro=node('div','footer-intro');intro.append(link('BriefReady','/'),node('p','','Clarity is a good place to start.'),node('span','new-kicker','Keep the words. Question the assumptions.'));
 const product=node('nav','footer-links');product.setAttribute('aria-label','Explore');product.append(node('span','new-kicker','EXPLORE'),link('The process','/#story'),link('Get Started','/start'),link('Workspace','/workspace'),link('Help','/help'));
 const policies=node('nav','footer-links');policies.setAttribute('aria-label','About and limitations');policies.append(node('span','new-kicker','GOOD TO KNOW'),link('About','/about'),link('Privacy','/privacy'),link('Usage & limitations','/terms'));
 const notices=node('a','','Third-party notices (opens in new tab)');notices.href='/THIRD-PARTY-NOTICES.txt';notices.target='_blank';notices.rel='noreferrer';policies.append(notices);
 const bottom=node('div','footer-bottom');bottom.append(node('span','','Evaluation-stage core · local rules · no cloud saving'));
 const motionButton=node('button','','Pause site motion');motionButton.type='button';motionButton.dataset.motionToggle='';motionButton.setAttribute('aria-pressed','false');bottom.append(motionButton);footer.append(intro,product,policies,bottom);app.append(footer);
 const savedScroll=new Map<string,number>();const scrollKey=()=>location.pathname+location.search+location.hash;const previousScrollRestoration=history.scrollRestoration;history.scrollRestoration='manual';
 let activeMain:HTMLElement=home;
 const reveal=(target:HTMLElement,hidden:boolean)=>{target.hidden=hidden;target.toggleAttribute('data-route-hidden',hidden);target.inert=hidden;};
 const render=(moveFocus:boolean,restoreScroll=false)=>{
  const route=resolveSiteRoute(location.pathname);const isWorkspace=route==='/workspace'||(route==='/'&&location.hash==='#workspace');const isHome=route==='/'&&!isWorkspace,isEntry=route==='/start';
  reveal(workspace,!isWorkspace);reveal(home,!isHome);reveal(entry,!isEntry);reveal(page,isWorkspace||isHome||isEntry);document.body.dataset.route=isWorkspace?'workspace':isEntry?'start':isHome?'story':'info';
  activeMain=isWorkspace?workspace:isHome?home:isEntry?entry:page;skip.href='#'+activeMain.id;skip.textContent=isWorkspace?'Skip to workspace':'Skip to content';
  for(const anchor of document.querySelectorAll<HTMLAnchorElement>('[data-site-link]')){const url=new URL(anchor.href,location.origin);if(url.pathname===route&&!url.hash)anchor.setAttribute('aria-current','page');else anchor.removeAttribute('aria-current');}
  if(isWorkspace)document.title='Workspace — BriefReady';else if(isHome)document.title='BriefReady — A few words. A clearer beginning.';else if(isEntry)document.title='Get Started — BriefReady';else{
   page.replaceChildren();const notFound=route==='/404';const content=notFound?{eyebrow:'404 / A SMALL DETOUR',title:'This page went off brief.',intro:'The page you’re looking for isn’t here. Your current workspace is still available in this tab.',sections:[]}:publicPages[route as PublicRoute];
   document.title=`${notFound?'Page not found':content.title} — BriefReady`;page.append(node('p','new-kicker',content.eyebrow));const heading=node('h1','',content.title);heading.id='page-heading';page.append(heading,node('p','public-lead',content.intro));
   const cards=node('div','public-cards');for(const section of content.sections){const article=node('section','public-card');article.append(node('h2','',section.title),node('p','',section.text));cards.append(article);}page.append(cards,link('Open the workspace ↗','/workspace'));
  }
  window.dispatchEvent(new Event('briefready:route'));
  if(moveFocus){requestAnimationFrame(()=>{let target:HTMLElement|null=null;if(isHome&&location.hash==='#story')target=document.getElementById('story');else if(isHome&&location.hash==='#faq')target=document.getElementById('faq');const focusTarget=target??activeMain.querySelector<HTMLElement>('h1')??activeMain;focusTarget.tabIndex=-1;focusTarget.focus({preventScroll:true});if(restoreScroll)window.scrollTo({top:savedScroll.get(scrollKey())??0,behavior:'instant'});else if(target)target.scrollIntoView({block:'start',behavior:'instant'});else window.scrollTo({top:0,behavior:'instant'});});}

 };
 const click=(event:MouseEvent)=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const anchor=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a[data-site-link]'):null;if(!anchor||anchor.target||anchor.hasAttribute('download'))return;
  const url=new URL(anchor.href,location.href);if(url.origin!==location.origin)return;event.preventDefault();savedScroll.set(scrollKey(),window.scrollY);const next=url.pathname+url.search+url.hash;if(next!==location.pathname+location.search+location.hash)history.pushState(null,'',next);render(true);
 };
 const recordScroll=()=>savedScroll.set(scrollKey(),window.scrollY);window.addEventListener('scroll',recordScroll,{passive:true});
 const pop=()=>render(true,true);document.addEventListener('click',click);window.addEventListener('popstate',pop);render(false);if(location.hash==='#story'||location.hash==='#faq')requestAnimationFrame(()=>requestAnimationFrame(()=>{const target=document.getElementById(location.hash==='#story'?'story':'faq');target?.scrollIntoView({block:'start',behavior:'instant'});}));
 return()=>{document.removeEventListener('click',click);window.removeEventListener('scroll',recordScroll);window.removeEventListener('popstate',pop);history.scrollRestoration=previousScrollRestoration;homeRoot.unmount();entryRoot.unmount();navRoot.unmount();};
}
