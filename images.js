const imagesDb=new Promise((resolve,reject)=>{
 const request=indexedDB.open('easysearch-images',1);
 request.onupgradeneeded=()=>request.result.createObjectStore('images');
 request.onsuccess=()=>resolve(request.result);
 request.onerror=()=>reject(request.error);
});
async function imageStore(method,...args){
 const db=await imagesDb;
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('images',method==='get'?'readonly':'readwrite');
  const req=tx.objectStore('images')[method](...args);
  tx.oncomplete=()=>resolve(req.result);
  tx.onabort=()=>reject(tx.error);
 });
}
async function imagePixels(src){
 if(!/^(https?:\/\/|data:image\/)/i.test(src))throw Error('This image is unavailable');
 const response=await fetch(src,{credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('The image server denied access');
 const bitmap=await createImageBitmap(await response.blob());
 try{
  const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);
  canvas.getContext('2d').drawImage(bitmap,0,0);
  const blob=await canvas.convertToBlob({type:'image/png'});
  return await new Promise((resolve,reject)=>{
   const file=new FileReader();file.onload=()=>resolve(file.result);file.onerror=()=>reject(file.error);file.readAsDataURL(blob);
  });
 }finally{bitmap.close()}
}
