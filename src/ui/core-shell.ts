import {particleHeroShell,marketingEndShell} from './marketing';
export const coreShell=`
<a class="skip" href="#workspace">Skip to workspace</a>
<header class="topbar">
  <a class="brand" href="#"><img src="/mark.svg" alt="" width="34" height="34" />BriefReady<span class="beta">LOCAL REVIEW</span></a>
  <nav aria-label="Main navigation"><a href="#workspace" aria-current="page">Workspace</a><a href="#how-it-works">How it works <span aria-hidden="true">↗</span></a></nav>
  <span class="privacy"><span aria-hidden="true">◇</span> Private by design</span>
</header>
<main>
  ${particleHeroShell}
  <div class="eyebrow"><span class="small-rule"></span> LESS GUESSWORK. BETTER BEGINNINGS.</div>
  <div class="intro"><div><h1>A clearer brief.<br />A better starting point.</h1><p>Turn a client's request into a shared understanding.<br class="desktop" /> Keep what's confirmed. Ask about the rest.</p><div class="hero-actions"><a class="marketing-primary" href="/#workspace" data-site-link>Clarify a request <span aria-hidden="true">↗</span></a><a class="marketing-secondary" href="/#how-it-works" data-site-link>See how it works</a></div></div><div class="local-note"><span class="local-icon" aria-hidden="true">⌘</span><div><strong>Your request stays yours.</strong><span>Local rules. No AI calls.<br />No account. Nothing stored.</span></div></div></div>
  <aside class="privacy-banner" aria-label="Privacy notice"><strong>Local processing. Your review matters.</strong><span>No account or cloud saving. Avoid sensitive data. Imported text must be reviewed before use.</span></aside>
  <section class="workspace" id="workspace" aria-labelledby="workspace-title">
    <div class="workspace-head"><div><span class="step">01</span><h2 id="workspace-title">Start with the request</h2></div></div>
    <div class="workspace-body"><div class="request-panel"><div class="label-row"><span id="editor-label">CLIENT REQUEST</span><div class="button-group"><button class="text-button" id="load-file" type="button">Load .txt / .md / .docx / .pdf <span aria-hidden="true">↗</span></button><input id="request-file" type="file" accept=".txt,.md,.docx,.pdf,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf" hidden tabindex="-1" aria-hidden="true" /></div></div><div id="editor"></div><div class="editor-footer"><span id="request-note">Original wording matters. Do not paste sensitive or personal data.</span><output id="char-count">0 / 20,000</output></div>
    <div class="settings-body inline-declarations"><label class="check-label"><input type="checkbox" id="declared-owner" /> Content owner: Declared by you</label><label class="date-label">Reference date for relative deadlines <input type="date" id="reference-date" /></label><p class="brief-note">These are your declarations, not inferred client facts.</p></div>
    <div class="action-row"><span class="draft-note" id="draft-note">Deterministic rules. Original wording. Quote-or-Blank.</span><div class="button-group"><button class="text-button" id="clear" type="button">Clear</button><button id="analyze" type="button">Clarify request <span aria-hidden="true">↗</span></button></div></div><p id="error" role="alert" hidden></p></div>
    <aside class="guide" aria-labelledby="guide-title"><span class="guide-kicker">A BRIEF, NOT A GUESS.</span><h3 id="guide-title">Clarity before<br />commitment.</h3><p>Every detail should have a source. Every unknown should have a question.</p><ul><li><span class="status-icon confirmed" aria-hidden="true">✓</span><div><strong>Confirmed</strong><span>What the client actually said.</span></div></li><li><span class="status-icon unclear" aria-hidden="true">~</span><div><strong>Unclear</strong><span>What needs a little more detail.</span></div></li><li><span class="status-icon missing" aria-hidden="true">!</span><div><strong>Missing</strong><span>What hasn't been decided yet.</span></div></li></ul><div class="guide-foot">Deterministic rules · Quote-or-Blank.</div></aside></div>
  </section>
  <section id="evidence-inbox" class="evidence-inbox" aria-labelledby="inbox-title"><div class="section-caption"><h2 id="inbox-title" tabindex="-1">Evidence Inbox</h2><button id="clear-inbox" type="button" class="secondary-button">Clear inbox</button></div><p class="brief-note">TXT, MD, DOCX and text-layer PDF · up to 5 files in memory. OCR is not enabled; scanned PDFs may be rejected or produce warnings. Importing never automatically replaces or analyses your request.</p><p id="inbox-status" role="status"></p><div id="inbox-list"></div></section>
  <p class="live-status" id="live-status" role="status"></p>
  <section id="results" aria-labelledby="results-title" hidden>
    <div class="results-heading"><div><div class="eyebrow">02 / THE CLARITY CHECK</div><h2 id="results-title" tabindex="-1">A starting point, not a sign-off.</h2></div><span class="source-label">SOURCE-BOUND · LOCALLY PROCESSED</span></div>
    <div id="readiness"></div>
    <div id="patch-summary" hidden></div>
    <p class="stale-note" id="stale-note" hidden>The request or declarations changed. Clarify again to refresh these results.</p>
    <div class="results-card"><div class="result-tabs" role="tablist" aria-label="Analysis views"><button id="tab-review" role="tab" aria-selected="true" aria-controls="panel-review">Review <span id="review-count"></span></button><button id="tab-brief" role="tab" aria-selected="false" aria-controls="panel-brief" tabindex="-1">Draft brief</button><button id="tab-questions" role="tab" aria-selected="false" aria-controls="panel-questions" tabindex="-1">Client questions <span id="question-count"></span></button><button id="tab-ledger" role="tab" aria-selected="false" aria-controls="panel-ledger" tabindex="-1">Decision ledger</button><button id="tab-changes" role="tab" aria-selected="false" aria-controls="panel-changes" tabindex="-1">Scope changes</button></div><div id="panel-review" role="tabpanel" aria-labelledby="tab-review"></div><div id="panel-brief" role="tabpanel" aria-labelledby="tab-brief" hidden></div><div id="panel-questions" role="tabpanel" aria-labelledby="tab-questions" hidden></div><div id="panel-ledger" role="tabpanel" aria-labelledby="tab-ledger" hidden></div><div id="panel-changes" role="tabpanel" aria-labelledby="tab-changes" hidden></div></div>
    <div id="ignored"></div>
    <section class="reply-panel" id="reply-panel" aria-labelledby="reply-title">
      <div class="reply-heading"><div><span class="eyebrow">03 / CLOSE THE LOOP</span><h2 id="reply-title">A reply. A clearer starting point.</h2></div><span class="pill">APPEND, NEVER REWRITE</span></div>
      <p class="reply-intro">Ask the questions, then paste the client's reply. BriefReady keeps the original request and shows exactly what changed.</p>
      <section id="reply-mapping" aria-label="Reply mapping status"></section>
      <div class="label-row"><label for="client-reply">CLIENT REPLY</label></div>
      <textarea id="client-reply" rows="4" maxlength="20000" placeholder="Paste the client's reply, exactly as received…" aria-describedby="reply-counter reply-note"></textarea>
      <div class="editor-footer"><span id="reply-note">Added after one line break. No text is trimmed or rewritten.</span><output id="reply-counter" for="client-reply">0 reply characters</output></div>
      <div class="reply-declarations"><label class="check-label"><input id="reply-client" type="checkbox" /> Reply written by: Client — declared by you</label><label class="check-label"><input id="reply-owner" type="checkbox" /> Content owner in this reply: Declared by you</label></div>
      <p class="reply-disclosure">The client-author declaration is required. Declare the content owner only when their reply settles who provides it. Applying a reply rebuilds the draft—copy any manual edits first.</p>
      <div class="reply-action"><span id="reply-hint">Paste a reply and declare who wrote it.</span><button id="apply-reply" type="button" disabled>Apply client reply <span aria-hidden="true">↗</span></button></div>
      <p id="reply-error" role="alert" hidden></p>
    </section>
  </section>
  <section class="process" id="how-it-works" aria-labelledby="process-title"><div class="section-caption"><h2 id="process-title">FROM REQUEST TO READY</h2><span>Clarify before work starts. Not pricing or project management.</span></div><div class="process-grid"><article><span class="number">01 /</span><h3>Read the request</h3><p>Check the original words against a deterministic rule pack.</p></article><article><span class="number">02 /</span><h3>Resolve the unknowns</h3><p>Start with ranked questions. No invented requirements.</p></article><article><span class="number">03 /</span><h3>Start on the same page</h3><p>Readiness is orientation. The blockers decide the gate.</p></article></div></section>
  <footer><span class="footer-brand">BriefReady <span>Clarity is a good place to start.</span></span><span>Local-first <span class="footer-dot">·</span> Source-bound</span></footer>
  ${marketingEndShell}
</main>`;

