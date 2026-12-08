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
  {title:'Words first. Assumptions never.',text:'The checker uses local, deterministic rules. Recognised details stay tied to the original wording; unsupported fields remain “To be confirmed”. Manually edited draft fields remain labelled “Filled by you” and never become client evidence.'},
  {title:'A conversation, not a verdict.',text:'Seven required decisions—including Budget—and advisory slots guide the website checklist, while non-website requests use a conservative general checklist. Status is reported as BLOCKED or READY FOR REVIEW with a factual count of settled decisions, never as approval, pricing, or feasibility.'},
  {title:'Keep the original in view.',text:'Read the findings, inspect any conflicts in the Decision Ledger, ask the ranked questions, then append the client’s reply. Original text is not rewritten, and each reply or conflict choice creates an in-memory revision.'},
  {title:'Honest scope and boundaries.',text:'Reviewed TXT, Markdown, DOCX, and text-layer PDF imports are supported locally in the browser, with human review required before imported text can be used. OCR for scanned PDFs, accounts, and cloud saving are not enabled.'}
 ]},
 '/privacy':{eyebrow:'YOUR WORDS. YOUR WORKSPACE.',title:'Privacy, in plain language.',intro:'This notice describes the local-first BriefReady web application. It is a product disclosure, not a claim that a hosting environment has been independently audited.',sections:[
  {title:'What stays in this browser.',text:'BriefReady analyses request text and extracts supported documents locally in a browser Web Worker. It has no account database, application backend, cloud project storage, analytics, or external AI service calls. Session state stays in local browser storage until you clear it with Clear saved data; uploaded binary files and audio are never persisted.'},
  {title:'What still uses the network.',text:'Your browser requests the application, fonts, rule assets, and worker code from the site’s host. That host or its infrastructure may log IP addresses and request metadata under its own settings. Optional browser voice dictation uses your browser’s speech recognition API when explicitly acknowledged and started, which may send audio to your browser provider for processing. Typed answers are always available.'},
  {title:'What you choose to share.',text:'Copying or exporting a brief as Markdown, plain text, or JSON places it on your clipboard or downloads it to your device. Pasting or sharing that file moves information beyond this page. Avoid entering sensitive, confidential, or personal data.'},
  {title:'Clearing and future changes.',text:'Use Clear or Clear saved data to reset the current request, inbox, and browser storage, and check your clipboard separately. Previously copied text or downloaded files are not erased by Clear.'}
 ]},
 '/terms':{eyebrow:'KNOW THE BOUNDARIES.',title:'Usage & limitations.',intro:'Use BriefReady to prepare a conversation—not to replace judgement, a signed scope of work, or professional advice. These usage notes are not a final legal agreement.',sections:[
  {title:'Review before relying on a result.',text:'Deterministic rules recognise narrow patterns and can miss meaning, context, or contradictions. Read the source and every unresolved item. READY FOR REVIEW only means the configured blockers have cleared; it does not certify completeness, correctness, pricing, or delivery feasibility.'},
  {title:'Keep evidence separate from edits.',text:'Only supported source wording, explicit reviewed conflict choices, or clearly labelled declarations should settle decisions. Editing a generated brief changes your draft (“Filled by you”), not the engine evidence. Copy manual edits before applying a reply because that action rebuilds the generated draft.'},
  {title:'Use the workspace responsibly.',text:'Only enter text you are permitted to process. Do not attempt to bypass security controls or use the app to store secrets. No authentication, backups, persistent saved projects, service-level commitment, or production availability guarantee is provided.'},
  {title:'Ownership and formal policies.',text:'No software licence grant, business identity, jurisdiction, warranty, or support contract is established by this page. Final legal terms and operator contact details require owner review before public production use.'}
 ]},
 '/help':{eyebrow:'A LITTLE GUIDANCE GOES A LONG WAY.',title:'Make a clearer start.',intro:'A short guide to the local workspace, conflict choices, reply revisions, and exports.',sections:[
  {title:'1. Bring the original request.',text:'Paste the exact client wording or import a TXT, Markdown, DOCX, or text-layer PDF file into the Evidence Inbox and review it before use. Optional declarations are your statements, not inferred facts. Keep the request within the 50,000-character limit.'},
  {title:'2. Clarify, review, and resolve conflicts.',text:'Select Clarify request. Review Confirmed, Unclear, and Missing findings, inspect source positions, and check Client questions. If competing claims appear in the Decision Ledger, nothing is preselected—select a verified claim and record your reviewed choice, or clear it later.'},
  {title:'3. Close the loop and export.',text:'Paste the client’s reply and declare its author before applying it. Inspect Scope changes to step through v1, v2, and later revisions without altering the original request. Export your reviewed brief as Markdown, plain text, verified JSON (schema 1.2.0), or print.'},
  {title:'Where did my draft go?',text:'There is no cloud saving or account in this build. Non-binary session state persists in your local browser storage until you click Clear saved data; uploaded binary files are never persisted.'},
  {title:'Report a problem safely.',text:'No public support inbox or security-report channel has been configured. Contact the repository maintainer. Include the browser, steps, and a non-sensitive reproduction—not real client data, credentials, or a confidential brief. Never publish exploit details or secrets as a substitute for a private report.'}
 ]}
};
