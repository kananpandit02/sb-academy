import {MAX_EXAM_FILE} from './exam-file-validation';
export async function prepareExamFile(file:File):Promise<File>{
 if(file.type==='application/pdf'){if(file.size>MAX_EXAM_FILE||file.size<12)throw Error('size');return file;}
 if(!['image/jpeg','image/png'].includes(file.type)||file.size>12000000||file.size<12)throw Error('format');
 const bitmap=await createImageBitmap(file);
 try{
 if(bitmap.width*bitmap.height>40000000||!bitmap.width||!bitmap.height)throw Error('dimensions');
 const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('canvas');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
 for(const quality of [0.94,0.86,0.78,0.68]){
 const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
 if(blob&&blob.type==='image/jpeg'&&blob.size>=12&&blob.size<=MAX_EXAM_FILE)return new File([blob],'handwritten-answer.jpg',{type:'image/jpeg'});
 }
 throw Error('size');
 }finally{bitmap.close();}
}
