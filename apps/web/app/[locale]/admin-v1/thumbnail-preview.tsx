'use client';

import {useRef,useState} from 'react';
import SeriesCover from '../student/series-cover';

type PreviewSeries = {
 id:string; title:string; category:string; accessType:'free'|'paid'; priceInr:number;
};

// Session-only previews. No network, persistent browser storage or database writes.
const previews=new Map<string,string>();
export function previewFor(id:string){return previews.get(id);}

async function renderThumbnail(file:File){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10*1024*1024){
   throw Error('Choose a JPG, PNG or WebP image up to 10 MB.');
 }
 const source=await createImageBitmap(file);
 try{
   const canvas=document.createElement('canvas');
   canvas.width=640;
   canvas.height=360;
   const ctx=canvas.getContext('2d');
   if(!ctx)throw Error('Preview unavailable.');
   const scale=Math.max(canvas.width/source.width,canvas.height/source.height);
   const w=source.width*scale,h=source.height*scale;
   ctx.fillStyle='#102950';
   ctx.fillRect(0,0,640,360);
   ctx.drawImage(source,(640-w)/2,(360-h)/2,w,h);
   return canvas.toDataURL('image/webp',0.82);
 }finally{source.close();}
}

export default function ThumbnailPreview({series}:{series:PreviewSeries}){
 const input=useRef<HTMLInputElement>(null);
 const [image,setImage]=useState(()=>previewFor(series.id));
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 function apply(value?:string){
   if(value)previews.set(series.id,value);
   else previews.delete(series.id);
   setImage(value);
   setError('');
 }
 async function select(file?:File){
   if(!file)return;
   setBusy(true);
   try{apply(await renderThumbnail(file));}
   catch(e){setError(e instanceof Error&&e.message.startsWith('Choose')?e.message:'Cannot read this image. Choose another file.');}
   finally{setBusy(false);}
 }
 return <details className="sb-thumbnail-editor">
  <summary>Thumbnail · {image?'Local preview':'Automatic design'}</summary>
  <div className="sb-thumbnail-layout">
   <SeriesCover series={{title:series.title,category_name:series.category,access_type:series.accessType,thumbnailPreview:image}}
      caption={series.accessType==='free'?'Free':'₹'+series.priceInr.toLocaleString('en-IN')}/>
   <div className="sb-thumbnail-tools">
    <strong>{image?'Custom thumbnail preview':'Automatic series cover'}</strong>
    <small>The title, class and price come from the series. Optional images are cropped to 16:9. Choose JPG, PNG or WebP up to 10 MB.</small>
    <input hidden ref={input} type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>{
      const file=event.currentTarget.files?.[0];
      event.currentTarget.value='';
      void select(file);
    }}/>
    <button type="button" disabled={busy} onClick={()=>input.current?.click()}>{busy?'Preparing…':image?'Replace image':'Preview image'}</button>
    {image&&<button type="button" disabled={busy} onClick={()=>apply()}>Restore automatic design</button>}
    {error&&<span role="alert">{error}</span>}
    <small>Local preview only. Images stay in this tab until you refresh. Nothing is uploaded or published.</small>
   </div>
  </div>
 </details>;
}
