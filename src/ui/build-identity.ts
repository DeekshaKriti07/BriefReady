import {node} from './dom';
export function buildIdentityLabel():string{return 'BUILD: JUDGING';}
export function mountBuildIdentity():void{
 const badge=node('div','build-identity',buildIdentityLabel());
 badge.id='build-identity';badge.setAttribute('role','note');badge.setAttribute('aria-label','Build identity');
 document.body.dataset.buildTarget='judging';document.body.prepend(badge);
}
