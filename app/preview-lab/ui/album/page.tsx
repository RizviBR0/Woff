"use client";

import {useRef,useState} from "react";
import {GlobalImageViewer} from "@/components/global-image-viewer";
import {MediaEntryCard} from "@/components/entries/media-entry-card";
import {FileEntryCard} from "@/components/entries/file-entry-card";

const srcs=["/samples/woff-notebook.png","/samples/woff-composer.png","/samples/woff-code.png","/samples/woff-checklist.png"];
const names=["Reading notes.png","Woff homepage preview.png","main.ts.png","Travel notes.png"];
export default function PreviewLab(){
 const [mode, setMode]=useState("hidden");
 const root=useRef<HTMLDivElement>(null);
 const images=mode==="single"?[srcs[1]]:mode==="many"?[...srcs,...srcs,...srcs]:srcs.slice(0,3);
 const items=images.map((url,i)=>({url,name:names[i%4],type:"image/png",width:1260,height:880,size:734895,path:"/samples/"}));
 const localItems=items.map(item=>({...item,url:"/api/files/preview-test/"+item.url.split("/").at(-1)}));
 const entry={id:"test",kind:"image" as const,space_id:"test",text:null,created_by_device_id:null,created_at:"2026-12-13",meta:{items:localItems}};
 if(mode==="media")return <MediaEntryCard entry={entry} onNewEntry={()=>{}}/>;
 if(mode==="file")return <FileEntryCard entry={{...entry,kind:"file",meta:{items:[localItems[0],{name:"note.txt",url:"/api/files/preview-test/note.txt",path:"",size:24,type:"text/plain"},...localItems.slice(1)]}}}/>;
 return <>
 <div ref={root}>
 <img width={94} src={srcs[0]} alt="T1" />
 <img width={94} src={srcs[2]} alt="T3" />
 </div>
 <button id="open" onClick={()=>setMode("normal")}>Album</button>
 <button id="single" onClick={()=>setMode("single")}>Single</button>
 <button id="many" onClick={()=>setMode("many")}>Many</button>
 <button id="warm" onClick={()=>setMode("warm")}>Preview</button>
 <button id="fresh" onClick={()=>setMode("fresh")}>No previews</button>
 <button id="media" onClick={()=>setMode("media")}>Photo entry</button>
 <button id="file" onClick={()=>setMode("file")}>File entry</button>
 {mode!=="hidden"&&<GlobalImageViewer previewRoot={mode==="fresh"?undefined:root} images={images} items={items}
 initialIndex={mode==="single"||mode==="warm"?0:1} isOpen onClose={()=>setMode("hidden")}
 onEdit={(u,i)=>{setMode("hidden");document.title="Editing "+i}}/>}
 </>
}
