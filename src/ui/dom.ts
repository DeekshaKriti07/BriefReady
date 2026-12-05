export function node<K extends keyof HTMLElementTagNameMap>(tag:K,className='',text?:string):HTMLElementTagNameMap[K]{
  const element=document.createElement(tag);if(className)element.className=className;if(text!==undefined)element.textContent=text;return element;
}
export function get<T extends HTMLElement>(selector:string):T{
  const element=document.querySelector<T>(selector);if(!element)throw new Error(`Missing UI element: ${selector}`);return element;
}
export function detail(summary:string,lines:string[]):HTMLDetailsElement{
  const details=node('details','trace');details.append(node('summary','',summary));
  const list=node('ul');for(const line of lines)list.append(node('li','',line));details.append(list);return details;
}
