export const publicRoutes=['/about','/privacy','/terms','/help'] as const;
export type PublicRoute=typeof publicRoutes[number];
export type SiteRoute='/'|'/start'|'/workspace'|PublicRoute|'/404';
export interface PublicPage {eyebrow:string;title:string;intro:string;sections:{title:string;text:string}[]}
/** Do not decode or echo an untrusted URL as page content. */
export function resolveSiteRoute(path:string):SiteRoute{
 let end=path.length;while(end>1&&path.charCodeAt(end-1)===47)end--;
 const normalized=path.slice(0,end);
 return normalized==='/'||normalized==='/start'||normalized==='/workspace'||publicRoutes.some(route=>route===normalized)?normalized as SiteRoute:'/404';
}
export const publicPages:Record<PublicRoute,PublicPage>={
 '/about':{eyebrow:'LESS GUESSWORK. BETTER BEGINNINGS.',title:'Clarity before commitment.',intro:'BriefReady helps turn a loosely worded client request into a source-backed starting point. It makes uncertainty visible instead of filling the gaps for you.',sections:[
  {title:'Words first. Assumptions never.',text:'The checker uses local, deterministic rules. Recognised details stay tied to the original wording; unsupported fields remain “To be confirmed”. An illustration or a manually edited draft never becomes client evidence.'},
  {title:'A conversation, not a verdict.',text:'Seven required decisions—including Budget—and advisory Style guide the website pack. A readiness percentage is orientation, not approval, pricing, feasibility or a promise that every requirement has been captured.'},
  {title:'Keep the original in view.',text:'Read the findings, ask the ranked questions, then append the client’s reply. Original text is not rewritten. Review quotes and declarations before sharing a brief.'},
  {title:'An honest work in progress.',text:'This is an evaluation-stage core preview. Rule packs are AI-drafted and not human-validated. Reviewed TXT, Markdown, DOCX and text-layer PDF imports are available. OCR, Compare & Map and speech are not enabled; conflict and reply-mapping engine integration is pending. Accounts and cloud saving are not enabled.'}
 ]},
 '/privacy':{eyebrow:'YOUR WORDS. YOUR WORKSPACE.',title:'Privacy, in plain language.',intro:'This notice describes the default BriefReady core build. It is a product disclosure, not a claim that the hosting environment has been independently audited.',sections:[
  {title:'What stays in this browser.',text:'The core analyses request text in a local browser worker. It has no account database, cloud project storage, analytics or AI service call. This core does not deliberately persist request text between reloads. Reloading or closing the page can lose your work.'},
  {title:'What still uses the network.',text:'Your browser requests the application, fonts, rule assets and worker code from the site’s host. That host or its infrastructure may log IP addresses and request metadata under its own settings. “Local processing” does not mean the host receives no network requests.'},
  {title:'What you choose to share.',text:'Copying a brief puts it on your system clipboard when permitted. Pasting it into another service, downloading it or sharing a screenshot moves information beyond this page. Do not paste sensitive, confidential or personal data into this evaluation build.'},
  {title:'Clearing and future changes.',text:'Use Clear to reset the current request and analysis, and check your clipboard separately. Previously copied text is not erased by Clear. If authentication or private cloud projects are added later, their data handling and retention must be documented before use.'}
 ]},
 '/terms':{eyebrow:'KNOW THE BOUNDARIES.',title:'Usage & limitations.',intro:'Use BriefReady to prepare a conversation—not to replace judgement, a signed scope of work or professional advice. These preview usage notes are not a final legal agreement.',sections:[
  {title:'Review before relying on a result.',text:'Rules recognise narrow patterns and can miss meaning, context or contradictions. Read the source and every unresolved item. READY only means the configured blockers have cleared; it does not certify completeness, correctness or delivery feasibility.'},
  {title:'Keep evidence separate from edits.',text:'Only supported source wording or clearly labelled declarations should settle decisions. Editing a generated brief changes your draft, not the evidence. Copy manual edits before applying a reply because that action rebuilds the generated draft.'},
  {title:'Use the preview responsibly.',text:'Only enter text you are permitted to process. Do not attempt to bypass security controls or use the app to store secrets. No authentication, backups, persistent saved projects, service-level commitment or production availability guarantee is provided in this build.'},
  {title:'Ownership and formal policies.',text:'No software licence grant, business identity, jurisdiction, warranty or support contract is established by this page. Final legal terms and operator contact details require owner review before public production use.'}
 ]},
 '/help':{eyebrow:'A LITTLE GUIDANCE GOES A LONG WAY.',title:'Make a clearer start.',intro:'A short guide to the local workspace, common questions and the preview’s current limits.',sections:[
  {title:'1. Bring the original request.',text:'Paste the exact wording or use Try Example 1. Choose the appropriate rule pack. Optional declarations are your statements, not inferred facts. Keep the request within the displayed 20,000-character limit.'},
  {title:'2. Clarify, then review.',text:'Select Clarify request. Review Confirmed, Unclear and Missing findings, inspect the source positions, and open Client questions. The example begins at 14% BLOCKED; a percentage alone never overrides a blocker.'},
  {title:'3. Close the loop.',text:'Paste the reply and declare its author before applying it. The example reply reaches 57% BLOCKED: unresolved features, definition of done and Budget remain open. Generated text is a draft for you to review.'},
  {title:'Where did my draft go?',text:'There is no cloud saving or account in this build. In-app page navigation preserves the current workspace in memory, but reloading, closing the tab or navigating to a different website can lose it. Copy reviewed work before leaving.'},
  {title:'Report a problem safely.',text:'No public support inbox or security-report channel has been configured. Contact the person who supplied this preview. Include the browser, steps and a non-sensitive reproduction—not real client data, credentials or a confidential brief. Never publish exploit details or secrets as a substitute for a private report.'}
 ]}
};
