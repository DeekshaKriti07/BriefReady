// QA-only: injected before the production module, never included in production artifacts.
window.__qaErrors=[];addEventListener('error',e=>window.__qaErrors.push(String(e.error||e.message)));
addEventListener('unhandledrejection',e=>window.__qaErrors.push(String(e.reason)));
document.addEventListener('securitypolicyviolation',e=>window.__qaErrors.push('CSP: '+e.violatedDirective+' '+e.blockedURI));
if(new URL(location.href).searchParams.get('qa-motion')==='reduced'){
 const real=matchMedia.bind(window);let reduced=true;
 class ControlledMedia extends EventTarget{media='(prefers-reduced-motion: reduce)';get matches(){return reduced;}onchange=null;addListener(fn){this.addEventListener('change',fn);}removeListener(fn){this.removeEventListener('change',fn);}}
 const media=new ControlledMedia();window.matchMedia=q=>q==='(prefers-reduced-motion: reduce)'?media:real(q);
 window.__qaSetReduced=value=>{reduced=value;const e=new MediaQueryListEvent('change',{matches:value,media:media.media});media.dispatchEvent(e);media.onchange?.(e);};
}
