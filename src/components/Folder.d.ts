import type {ComponentType,CSSProperties,ReactNode} from 'react';
interface Item {title?:string;description?:string;content?:ReactNode}
declare const Folder:ComponentType<{items?:Item[];label?:string;color?:string;paperColor?:string;variant?:'solid'|'glass'|'matte';theme?:'light'|'dark';size?:number;layout?:'stack'|'spread'|'row';openOn?:'click'|'hover';open?:boolean;onOpenChange?:(value:boolean)=>void;onItemClick?:(item:Item,index:number)=>void;draggable?:boolean;zoomOnClick?:boolean;intro?:boolean;peek?:boolean;closeOnOutsideClick?:boolean;style?:CSSProperties}>;
export default Folder;
