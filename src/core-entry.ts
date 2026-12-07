import {mountPublicSite} from './ui/public-site';
import './ui/base.css';
import './ui/judging-theme.css';
import {startApp} from './ui/app';
import {coreShell} from './ui/core-shell';
import {mountSiteMotion} from './components/site-motion';
export function start():void{
  document.documentElement.dataset.theme='light';
  document.body.dataset.build='core';
  document.body.dataset.worldPaused='true';
  startApp(coreShell);
  const disposeSite=mountPublicSite();
  const disposeMotion=mountSiteMotion();
  window.addEventListener('pagehide',()=>{disposeMotion();disposeSite();},{once:true});
}
