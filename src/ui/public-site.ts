import {get,node} from './dom';
import {publicPages,resolveSiteRoute,type PublicRoute} from './public-content';
import './public-site.css';
function link(text:string,href:string):HTMLAnchorElement{
 const anchor=node('a','',text);anchor.href=href;anchor.dataset.siteLink='';return anchor;
}
/** Mount once, outside the live workspace. Internal navigation never reinitialises the editor/worker. */
export function mountPublicSite():()=>void{
 const app=get('#app'),workspace=get<HTMLElement>('#app > main');workspace.id='workspace-content';
 workspace.querySelector(':scope > footer')?.remove();
 const header=get<HTMLElement>('.topbar'),nav=get<HTMLElement>('.topbar nav');
 const buildIdentity=document.getElementById('build-identity');if(buildIdentity)header.prepend(buildIdentity);
 const brand=get<HTMLAnchorElement>('.brand');brand.href='/';brand.dataset.siteLink='';
 nav.replaceChildren(link('Workspace','/#workspace'),link('How it works','/#how-it-works'),link('About','/about'),link('Help','/help'));
 const privacyLabel=header.querySelector('.privacy');if(privacyLabel)privacyLabel.textContent='Local processing · no account';
 const skip=get<HTMLAnchorElement>('.skip');
 const page=node('main','public-page');page.id='public-page';page.dataset.staticHeadings='';page.hidden=true;
 const footer=node('footer','site-footer');footer.setAttribute('aria-label','Site footer');
 const summary=node('div','footer-intro');summary.append(link('BriefReady','/'),node('p','footer-manifesto','Clarity is a good place to start.'),node('p','footer-note','Keep the words. Question the assumptions. Begin with a shared understanding.'),node('span','footer-preview','Local core preview · evaluation pending'));
 const product=node('nav','footer-links');product.setAttribute('aria-label','Product');product.append(node('h2','','Explore'),link('Workspace','/#workspace'),link('About BriefReady','/about'),link('Help & guidance','/help'),link('FAQs','/#faq'));
 const policies=node('nav','footer-links');policies.setAttribute('aria-label','Policies and limitations');policies.append(node('h2','','Good to know'),link('Privacy','/privacy'),link('Usage & limitations','/terms'));
 const bottom=node('div','footer-bottom');bottom.append(node('span','','No account. No cloud saving. Core-only edition.'),link('Back to top','#page-top'));
 const motionButton=node('button','','Pause animations');motionButton.type='button';motionButton.dataset.motionToggle='';motionButton.setAttribute('aria-pressed','false');bottom.append(motionButton);footer.append(summary,product,policies,bottom);app.append(page,footer);header.id='page-top';
 const initialTitle=document.title;
 const render=(moveFocus:boolean)=>{
  const route=resolveSiteRoute(location.pathname),isWorkspace=route==='/';
  workspace.hidden=!isWorkspace;workspace.toggleAttribute('data-route-hidden',!isWorkspace);
  page.hidden=isWorkspace;page.toggleAttribute('data-route-hidden',isWorkspace);
  skip.href=isWorkspace?'#workspace':'#page-heading';skip.textContent=isWorkspace?'Skip to workspace':'Skip to content';
  for(const anchor of document.querySelectorAll<HTMLAnchorElement>('[data-site-link]')){
   const url=new URL(anchor.href,location.origin);
   if(url.pathname===route&&!url.hash)anchor.setAttribute('aria-current','page');else anchor.removeAttribute('aria-current');
  }
  // Workspace has two anchor links; mark only the workspace link, never every root link.
  nav.querySelector('a')?.toggleAttribute('data-workspace-current',isWorkspace);
  if(isWorkspace)nav.querySelector('a')?.setAttribute('aria-current','page');
  if(isWorkspace){
   document.title=initialTitle;
   if(moveFocus){const targets:Record<string,string>={'#how-it-works':'#process-title','#faq':'#faq-title','#get-started':'#cta-title'};const target=get(targets[location.hash]??'#workspace-title');target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'start'});}
  }else{
   page.replaceChildren();
   const notFound=route==='/404';
   const content=notFound?{eyebrow:'404 / A SMALL DETOUR.',title:'This page went off brief.',intro:'The page you’re looking for isn’t here. It may have moved, or the link may be incorrect. Your workspace is still available in this tab.',sections:[]}:publicPages[route as PublicRoute];
   document.title=`${notFound?'Page not found':content.title} — BriefReady`;
   page.append(node('p','public-eyebrow',content.eyebrow));
   const heading=node('h1','',content.title);heading.id='page-heading';heading.tabIndex=-1;page.append(heading,node('p','public-lead',content.intro));
   if(notFound){const code=node('span','error-folio','404');code.setAttribute('aria-hidden','true');page.prepend(code);page.append(link('Return to workspace →','/#workspace'),link('Visit the help page','/help'));}
   else{const cards=node('div','public-cards');for(const section of content.sections){const article=node('section','public-card');article.append(node('h2','',section.title),node('p','',section.text));cards.append(article);}page.append(cards,link('Back to the workspace →','/#workspace'));}
   if(moveFocus){heading.focus({preventScroll:true});window.scrollTo(0,0);}
  }
 };
 const click=(event:MouseEvent)=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const anchor=event.target instanceof Element?event.target.closest<HTMLAnchorElement>('a[data-site-link]'):null;
  if(!anchor||anchor.target||anchor.hasAttribute('download'))return;
  const url=new URL(anchor.href,location.href);if(url.origin!==location.origin)return;
  if(anchor.getAttribute('href')==='#page-top')return;
  event.preventDefault();
  const next=url.pathname+url.search+url.hash;if(next!==location.pathname+location.search+location.hash)history.pushState(null,'',next);
  render(true);
 };
 const pop=()=>render(true);document.addEventListener('click',click);window.addEventListener('popstate',pop);render(false);
 return()=>{document.removeEventListener('click',click);window.removeEventListener('popstate',pop);};
}
