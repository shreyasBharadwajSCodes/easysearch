import {getDocument,GlobalWorkerOptions} from './vendor/pdfjs/pdf.min.mjs';
drawSearchLogo();
const base=chrome.runtime.getURL('vendor/pdfjs/');
GlobalWorkerOptions.workerSrc=base+'pdf.worker.min.mjs';
const $=id=>document.getElementById(id);
const paper=$('paper'),box=$('box');
let extraction,zoom=1,loading,rendering,doc,page=1,revision=0,region,drag,source='',filename='';
async function request(op,args={}){
 const response=await chrome.runtime.sendMessage({op,...args});
 if(response?.error||!response?.state)throw Error(response?.error||'Open PDF capture from EasySearch.');
 return response.state;
}
function status(message){$('status').textContent=message}
function clear(){
 drag=null;region=null;box.hidden=true;$('actions').hidden=true;
}
function paging(){
 $('page').value=page;$('page').max=doc.numPages;$('count').textContent='of '+doc.numPages;
 $('prev').disabled=page===1;$('next').disabled=page===doc.numPages;
}
async function render(number){
 if(!doc)return;
 const version=++revision;extraction?.abort();rendering?.cancel();clear();$('stage').hidden=true;$('region-tools').hidden=true;
 $('textPanel').hidden=true;$('passage').value='';
 page=Math.min(doc.numPages,Math.max(1,Number(number)||1));page=Math.trunc(page);paging();
 try{
  const sheet=await doc.getPage(page);if(version!==revision)return;
  if($('mode').value==='text'){
   const text=await pageText(sheet);if(version!==revision)return;
   $('passage').value=text;$('textPanel').hidden=false;pdfAppendChoices($('textPanel').querySelector('.pdf-tools'),'text').catch(e=>status(e.message));
   $('hint').textContent=text?'Select a passage, or choose a page or document in the Save menu.':'This page contains no embedded text. Use Image region to capture it.';
   status('');return;
  }
  const natural=sheet.getViewport({scale:1});
  const scale=Math.min(2.5,4096/Math.max(natural.width,natural.height));
  const vp=sheet.getViewport({scale});paper.width=Math.ceil(vp.width);paper.height=Math.ceil(vp.height);
  paper.style.width=Math.round(natural.width*96/72*zoom)+'px';
  rendering=sheet.render({canvasContext:paper.getContext('2d'),viewport:vp});
  await rendering.promise;if(version!==revision)return;
  $('stage').hidden=false;$('region-tools').hidden=false;status('');$('hint').textContent='Drag across this page to select a region.';
 }catch(e){if(version===revision)status(e.message)}
}
async function load(input,label,url='',startPage=1){
 const version=++revision;extraction?.abort();$('region-tools').hidden=true;rendering?.cancel();const previous=loading;loading=null;doc=null;
 clear();$('stage').hidden=true;$('textPanel').hidden=true;$('modes').hidden=true;document.querySelector('.paging').hidden=true;
 status('Opening PDF…');$('name').textContent=label;filename=label;source=url;
 try{
  if(previous)await previous.destroy();
  const data=input instanceof File?await input.arrayBuffer():null;
  if(version!==revision)return;
  const task=getDocument({...(data?{data}:{url:input}),cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',iccUrl:base+'iccs/',isEvalSupported:false});
  loading=task;
  task.onPassword=(provide,reason)=>{const password=prompt(reason===2?'Incorrect password. Try again:':'Enter the PDF password:');if(password!==null)provide(password);else{task.destroy();status('Document opening cancelled.')}};
  const opened=await task.promise;if(version!==revision)return;
  doc=opened;document.querySelector('#change-document').open=false;$('modes').hidden=false;document.querySelector('.paging').hidden=false;
  const pageParam=url?new URLSearchParams(new URL(url).hash.slice(1)).get('page'):startPage;
  await render(pageParam);
 }catch(e){if(version===revision)status('Could not open this PDF. Choose a local copy with Open PDF. '+e.message)}
}
function point(e){
 const r=paper.getBoundingClientRect();
 return {x:Math.max(0,Math.min(paper.width,Math.round((e.clientX-r.left)*paper.width/r.width))),y:Math.max(0,Math.min(paper.height,Math.round((e.clientY-r.top)*paper.height/r.height)))};
}
function select(end){
 const x=Math.min(drag.start.x,end.x),y=Math.min(drag.start.y,end.y);
 region={x,y,w:Math.abs(end.x-drag.start.x),h:Math.abs(end.y-drag.start.y)};
 Object.assign(box.style,{left:100*x/paper.width+'%',top:100*y/paper.height+'%',width:100*region.w/paper.width+'%',height:100*region.h/paper.height+'%'});box.hidden=false;
}
paper.onpointerdown=e=>{if(e.button!==0||!e.isPrimary)return;clear();status('');drag={id:e.pointerId,start:point(e)};paper.setPointerCapture(e.pointerId);e.preventDefault()};
paper.onpointermove=e=>{if(drag?.id===e.pointerId)select(point(e))};
paper.onpointerup=e=>{if(drag?.id!==e.pointerId)return;select(point(e));drag=null;if(region.w<2||region.h<2)clear();else {$('actions').hidden=false;pdfAppendChoices($('actions'),'image').catch(e=>status(e.message))}};
paper.onpointercancel=clear;
function crop(){
 if(!region)throw Error('Drag to select a region first.');
 const {x,y,w,h}=region,c=document.createElement('canvas');c.width=w;c.height=h;
 c.getContext('2d').drawImage(paper,x,y,w,h,0,0,w,h);
 return new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('Could not create image.')),'image/png'));
}
$('copy').onclick=async()=>{try{await navigator.clipboard.write([new ClipboardItem({'image/png':crop()})]);status('Image copied.')}catch(e){status(e.message)}};
function citation(number){
 const url=source?new URL(source):null;
 if(url)url.hash=number?'page='+number:'';
 return {label:filename+(number?' · page '+number:''),source:url?.href||''};
}
async function extractPDF(scope){
 const field=$('passage');
 if(scope==='selection')return field.value.slice(field.selectionStart,field.selectionEnd);
 if(scope!=='all')return field.value;
 if(extraction)throw Error('Extraction is already running.');
 const activeDoc=doc,job=new AbortController();extraction=job;
 const cancel=$('cancel-extract');
 cancel.hidden=false;cancel.onclick=()=>job.abort();
 try{
  const pages=[];
  for(let i=1;i<=activeDoc.numPages;i++){
   if(job.signal.aborted||doc!==activeDoc)throw Error('Extraction cancelled.');
   status('Reading page '+i+' of '+activeDoc.numPages+'…');
   pages.push(await pageText(await activeDoc.getPage(i)));
  }
  if(job.signal.aborted||doc!==activeDoc)throw Error('Extraction cancelled.');
  return pages.filter(Boolean).join('\n\n');
 }finally{cancel.hidden=true;extraction=null}
}
function setKeyboardRegion(x,y,w,h){
 drag={start:{x,y}};
 select({x:x+w,y:y+h});drag=null;
 const actions=$('actions'),wasHidden=actions.hidden;actions.hidden=false;
 if(wasHidden)pdfAppendChoices(actions,'image').catch(error=>status(error.message));
}
function centerRegion(){
 setKeyboardRegion(Math.round(paper.width/4),Math.round(paper.height/4),Math.round(paper.width/2),Math.round(paper.height/2));
}
$('full-page').onclick=()=>{setKeyboardRegion(0,0,paper.width,paper.height);paper.focus({preventScroll:true})};
$('reset-region').onclick=()=>{centerRegion();paper.focus({preventScroll:true})};
paper.addEventListener('keydown',event=>{
 const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
 if(!delta||event.altKey||event.ctrlKey||event.metaKey)return;
 event.preventDefault();event.stopPropagation();
 if(!region){centerRegion();return}
 const [dx,dy]=delta.map(v=>v*10),{x,y,w,h}=region;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 if(event.shiftKey)setKeyboardRegion(x,y,clamp(w+dx,2,paper.width-x),clamp(h+dy,2,paper.height-y));
 else setKeyboardRegion(clamp(x+dx,0,paper.width-w),clamp(y+dy,0,paper.height-h),w,h);
});
async function pdfAppendChoices(container,kind){
 const old=container.querySelector('.capture-destination');old?.remove();
 const key=citation(page),currentRevision=revision;
 const targets=await request('captureTargets',{source:key.source,manual:!key.source});
 if(currentRevision!==revision)return;
 captureChoices(targets,async target=>{
  let asset;
  try{
   if(kind==='image'){asset=crypto.randomUUID();await imageStore('put',await crop(),asset)}
   else{
    target.text=await extractPDF($('scope').value);
    if(!target.text.trim())throw Error('Select PDF text first.');
   }
   const info=kind==='text'&&$('scope').value==='all'?citation(null):key;
   await request('appendCapture',{...target,...info,asset});
   const line=$('status');line.replaceChildren('Added to '+targets.topics.find(t=>t.id===target.note).title+' ');
   const view=document.createElement('button'),undo=document.createElement('button');
   view.textContent='View';view.onclick=()=>request('library',{page:'Graph',topic:target.note}).catch(e=>status(e.message));
   undo.textContent='Undo';undo.onclick=()=>request('undoAppend',{id:target.captureId}).then(()=>status('Append undone.'),e=>status(e.message));
   line.append(view,undo);setTimeout(()=>undo.remove(),12000);
  }catch(error){if(asset)await imageStore('delete',asset);throw error}
 },container,()=>request('captureTargets',{source:key.source,manual:!key.source}));
}
async function saveCrop(target){
 const id=crypto.randomUUID(),info=citation(page);
 try{
  await imageStore('put',await crop(),id);
  await request('mediaRecord',{id,...info,target});
  status(target==='tree'?'Added image beneath the selected topic.':'Saved to Saved items.');
 }catch(e){await imageStore('delete',id);status(e.message)}
}
async function pageText(sheet){
 const {items}=await sheet.getTextContent();
 return items.filter(x=>typeof x.str==='string').map(x=>x.str+(x.hasEOL?'\n':' ')).join('').trim();
}
async function saveText(target){
 const scope=$('scope').value,info=citation(scope==='all'?null:page);
 try{
  const text=await extractPDF(scope);
  if(!text.trim())throw Error(scope==='selection'?'Select some PDF text first.':'No embedded text found. Use Image region for scanned pages.');
  await request('pdfText',{target,text,...info});status(target==='tree'?'Added text beneath the selected topic.':'Saved text to Saved items.');
 }catch(e){status(e.message)}
}
$('save').onclick=()=>saveCrop('context');$('imageTree').onclick=()=>saveCrop('tree');
$('textContext').onclick=()=>saveText('context');$('textTree').onclick=()=>saveText('tree');
$('mode').onchange=()=>{$('zoom').closest('label').hidden=$('mode').value==='text';render(page)};
$('webPDF').onsubmit=e=>{
 e.preventDefault();const url=new URL($('address').value.trim());
 if(!['http:','https:'].includes(url.protocol)){status('Enter an HTTP or HTTPS PDF address.');return}
 const hash=new URLSearchParams({src:url.href}).toString();
 if(location.hash.slice(1)===hash)openAddress();else location.hash=hash;
};
$('graph').onclick=()=>request('library',{page:'Graph'}).catch(e=>status(e.message));
$('open').onclick=()=>$('file').click();
$('file').onchange=e=>{const file=e.target.files[0];if(file){history.replaceState(null,'',location.pathname);$('address').value='';load(file,file.name)}e.target.value=''};
$('prev').onclick=()=>render(page-1);$('next').onclick=()=>render(page+1);$('page').onchange=e=>render(e.target.value);
$('zoom').onchange=e=>{zoom=Number(e.target.value);render(page)};
$('clear').onclick=clear;
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){clear();return}
 if(!doc||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,textarea,select,[contenteditable]'))return;
 const destination={ArrowLeft:page-1,ArrowRight:page+1,PageUp:page-1,PageDown:page+1,Home:1,End:doc.numPages}[e.key];
 if(destination!==undefined){e.preventDefault();render(destination);$('hint').scrollIntoView({block:'start'})}
});
$('context').onclick=()=>request('library',{page:'Context'}).catch(e=>status(e.message));
$('home').onclick=()=>request('openHome').catch(e=>status(e.message));
const state=await request('state');
chrome.storage.onChanged.addListener((c,area)=>{if(c.sessions&&!c.sessions.newValue?.some(s=>s.id===state.s.id))location.replace(chrome.runtime.getURL('index.html'))});
async function openAddress(){
 const query=new URLSearchParams(location.hash.slice(1)),url=query.get('src'),asset=query.get('local');
 if(asset){
  const data=await imageStore('get',asset);
  if(!(data instanceof Blob)){status('Choose the PDF file again.');return}
  await imageStore('delete',asset);history.replaceState(null,'',location.pathname);
  const file=new File([data],query.get('name')||'Document.pdf',{type:'application/pdf'});
  await load(file,file.name);return;
 }
 if(url?.startsWith('file:///')){
  if(!await chrome.extension.isAllowedFileSchemeAccess()){status('Choose this PDF with Open PDF, or enable Allow access to file URLs for EasySearch in Chrome.');return}
  try{
   const response=await fetch(url);if(!response.ok)throw Error('File unavailable');
   const file=new File([await response.blob()],decodeURIComponent(new URL(url).pathname.split('/').pop()),{type:'application/pdf'});
   await load(file,file.name,'',new URLSearchParams(new URL(url).hash.slice(1)).get('page'));
  }catch{status('Choose the current file with Open PDF.')}
  return;
 }
 if(url&&/^https?:\/\//i.test(url)){
  $('address').value=url;
  load(url,new URL(url).pathname.split('/').filter(Boolean).pop()||new URL(url).hostname,url);
 }
}
window.addEventListener('hashchange',openAddress);
openAddress();
