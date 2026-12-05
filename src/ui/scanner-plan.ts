/** Static illustrative data and geometry for the retained 2D example. */
export const scanExamples=[
 {id:'studio',name:'FORM & FIELD',kind:'STUDIO / POSSIBLE READING',title:'Work that\nspeaks for itself.',items:['Selected work','The studio','Get in touch'],question:'Which pages are needed?',source:'S01 → Q01',detail:'Brochure-style website',status:'OPEN'},
 {id:'shop',name:'OBJECT / OBJECT',kind:'SHOP / POSSIBLE READING',title:'Everyday,\nconsidered.',items:['The collection','About the objects','Bag (0)'],question:'Is checkout in scope?',source:'S01 → Q02',detail:'Online shop',status:'OPEN'},
 {id:'source',name:'THE ORIGINAL',kind:'S01 / EXAMPLE REQUEST',title:'A website like this.\nKeep it simple.',items:['Reference attached','Scope unspecified','Answer not confirmed'],question:'What does “simple” mean?',source:'S01 → Q03',detail:'Original wording preserved',status:'OPEN'}
] as const;
export function scanGeometry(offset:number,index:number,width:number,gap:number,count=3):number{const span=width+gap,period=span*count;return ((offset+index*span+span)%period+period)%period-span;}
export function scanHash(a:number,b:number,c:number):number{let h=(Math.imul(a,374761393)+Math.imul(b,668265263)+Math.imul(c,2147483647))|0;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;}
