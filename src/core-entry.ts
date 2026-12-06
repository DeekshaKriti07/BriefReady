import {mountPublicSite} from './ui/public-site';
import './ui/base.css';
import './ui/scanner-example.css';
import './ui/judging-theme.css';
import {startApp} from './ui/app';
import {coreShell} from './ui/core-shell';
import {mountSourceScanner} from './ui/source-scanner';
import {mountSiteMotion} from './components/site-motion';
export function start():void{document.documentElement.dataset.theme='light';document.body.dataset.build='core';document.body.dataset.worldPaused='true';startApp(coreShell);const disposeSite=mountPublicSite();const disposeMotion=mountSiteMotion();const dispose=mountSourceScanner();const reveal=()=>window.dispatchEvent(new Event('briefready:chapter'));document.getElementById('interpretation-example')?.addEventListener('toggle',reveal);window.addEventListener('pagehide',()=>{disposeMotion();disposeSite();dispose();document.getElementById('interpretation-example')?.removeEventListener('toggle',reveal);},{once:true});}
