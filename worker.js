importScripts('video-links.js','live-tabs.js','images.js','research.js','sessions.js');
const home=chrome.runtime.getURL('index.html');
const pdfPage=chrome.runtime.getURL('pdf.html');
const extensionVersion=chrome.runtime.getManifest().version;
const updatePages=['index.html','library.html','pdf.html','pdf-panel.html'].map(path=>chrome.runtime.getURL(path));
const isUpdatePage=url=>updatePages.includes(url?.split(/[?#]/,1)[0]);
async function readExtensionUpdate(){
 const {extensionUpdate}=await chrome.storage.local.get('extensionUpdate');
 return extensionUpdate?.forVersion===extensionVersion?extensionUpdate:null;
}
async function syncUpdateBadge(){
 const update=await readExtensionUpdate();
 const pending=update&&update.version!==extensionVersion;
 await Promise.all([
  chrome.action.setBadgeText({text:pending?'UP':update?'NEW':''}),
  chrome.action.setBadgeBackgroundColor({color:'#a21caf'}),
  chrome.action.setTitle({title:pending?'EasySearch update available':update?'EasySearch updated to '+extensionVersion:'Open EasySearch'})
 ]);
}
chrome.runtime.onUpdateAvailable.addListener(({version})=>{
 serial(()=>chrome.storage.local.set({extensionUpdate:{version,forVersion:extensionVersion}})).catch(console.error);
});
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==='local'&&changes.extensionUpdate)syncUpdateBadge().catch(console.error);
});
chrome.runtime.onStartup.addListener(()=>syncUpdateBadge().catch(console.error));
const web=url=>/^https?:\/\//i.test(url||'');
const key=id=>'workspace:'+id;
const google=q=>'https://www.google.com/search?udm=14&q='+encodeURIComponent(q);
function session(name){
 const root={id:crypto.randomUUID(),title:name,parent:null};
 return {id:crypto.randomUUID(),name,nodes:[root],topic:root.id,context:[],history:[],provider:'Home',urls:{},view:'Topics'};
}
const stagedNotes=new Set();
let queue=resetRequestedWorkspace().then(async()=>{
 const data=await chrome.storage.local.get(null);
 await recoverNoteAssets(Object.keys(data).filter(k=>k.startsWith('note-stage:')).map(k=>k.slice(11)));
});
async function recoverNoteAssets(ids){
 if(!ids.length)return;
 await cleanAssets(ids,await load());
 await chrome.storage.local.remove(ids.map(id=>'note-stage:'+id));
}
function serial(fn){
 const task=queue.then(async()=>{
  try{return await fn()}
  finally{
   const ids=[...stagedNotes];stagedNotes.clear();
   await recoverNoteAssets(ids).catch(console.error);
  }
 });
 queue=task.catch(()=>{});return task;
}
async function load(){return (await chrome.storage.local.get('sessions')).sessions||[]}
async function handle(m,tab,url){
 const isReader=url.split('#')[0]===pdfPage;
 const library=['Graph','Booklet','Context','Settings','Prompts'];
 const libUrl=name=>chrome.runtime.getURL('library.html')+'?'+name;
 const libraryPage=library.find(name=>url.split('#')[0]===libUrl(name));
 let bound=await binding(tab.id);
 const sessions=await load();
 let s=sessions.find(x=>x.id===bound?.sid);
 if(!s){
  if(url!==home&&!isReader&&!libraryPage&&!(m.op==='openPDF'&&(m.fromToolbar||web(m.src)))&&!((['shortcut','captureURL','chatClip','captureTargets','appendCapture','usePrompt','library'].includes(m.op)&&web(url)||m.op==='browserCapture')))return null;
  const last=(await chrome.storage.local.get('last')).last;
  s=sessions.find(x=>x.id===last)||sessions[0]||session('My research');
  if(!sessions.length){sessions.push(s);await chrome.storage.local.set({sessions})}
  const provider=libraryPage||(isReader?'PDF':url===home?'Home':null);
  if(provider){await bind(tab.id,s.id,provider,tab.windowId);bound={sid:s.id,provider,win:tab.windowId}}

 }
 if(['Context','Graph'].includes(s.view))s.view='Topics';
 const cfg=(await chrome.storage.local.get('config')).config||initialSettings;
 const providerFor=id=>cfg.providers.find(p=>p.id===(s.links?.find(l=>l.id===id)?.base||id));
 let current=bound?.provider||(isReader?'PDF':url===home?'Home':s.provider);
 if(bound&&!bound.provider)await bind(tab.id,s.id,current,tab.windowId);
 const save=()=>chrome.storage.local.set({sessions,last:s.id});
 const navigate=async (dest,force=false)=>{await save();await activatePage(tab,s,s.provider,dest,force)};
 async function openHome(){
  const pages=await openPages(s.id,tab.windowId);
  const existing=pages.find(p=>p.id==='Home'&&p.url===home)||pages.find(p=>p.url===home);
  await activatePage(tab,s,existing?.id||'Home',home,true);
 }
 const expired=s.undo&&s.undo.until<=Date.now();
 if(expired){const assets=deletedAssets(s);delete s.undo;await chrome.storage.local.set({sessions});await cleanAssets(assets,sessions)}
 switch(m.op){
 case 'state':break;
 case 'captureTargets':return {session:s.id,topics:appendCandidates(s,isReader?m.source:url,isReader&&!!m.manual)};
 case 'undoAppend':{
  const entry=m.id?(s.appendReceipts||[]).find(record=>record.id===m.id):s.appendUndo;
  const node=s.nodes.find(n=>n.id===entry?.node);
  if(!node||entry.undone||entry.until<=Date.now())throw Error('The undo window expired.');
  const before=inlineAssetIds(node);
  if(typeof node.html!=='string')throw Error('The appended excerpt has already been replaced.');
  const excerpt=new RegExp('<section data-capture="'+entry.id+'">[\\s\\S]*?</section>');
  if(!excerpt.test(node.html))throw Error('The appended excerpt has already been replaced.');
  node.html=node.html.replace(excerpt,'');
  node.text=node.html.replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
  node.captures=node.captures.filter(c=>c.id!==entry.id);entry.undone=true;
  if(s.appendUndo?.id===entry.id)delete s.appendUndo;
  await save();await cleanAssets(before,sessions);break;
 }
 case 'appendCapture':{
  const source=isReader?(m.source||''):url;
  const node=s.nodes.find(n=>n.id===m.note);
  if(s.id!==m.session||!node)throw Error('The destination changed. Choose a topic again.');
  if(hasCapture(s,m.captureId)){if(isReader&&m.asset)await cleanAssets([m.asset],sessions);break;}
  const created=[];
  try{
   let body=m.html?await stageNoteHtml(m.html,created):plainBody(m.text);
   if(isReader&&m.asset){
    const image=await imageStore('get',m.asset);
    if(!(image instanceof Blob)||!image.type.startsWith('image/'))throw Error('PDF capture unavailable.');
    body+='<figure><img data-note-asset="'+m.asset+'" alt="'+escapeNote(m.label)+'"></figure>';
   }
   for(const a of m.attachments||[]){
    if(a.kind==='img'&&/^data:image\/png;base64,/.test(a.pixels)){
     body+=await stageNoteHtml('<figure><img src="'+a.pixels+'" alt="'+escapeNote(a.caption)+'"></figure>',created);
    }else if(web(a.src))body+='<p><a href="'+escapeNote(a.src)+'">'+escapeNote(a.caption||a.src)+'</a></p>';
   }
   appendExcerpt(s,m,{text:m.text,source,label:m.label,body});await save();
  }catch(error){await Promise.allSettled(created.map(id=>imageStore('delete',id)));throw error}
  break;
 }
 case 'font':
  if(url!==libUrl('Settings')||!['system','mono','serif','sans'].includes(m.family)||!Number.isInteger(m.size)||m.size<12||m.size>24)throw Error('Choose a font and a size from 12 to 24.');
  await chrome.storage.local.set({font:{family:m.family,size:m.size}});break;
 case 'theme':
  if(!['light','dark','contrast','solar','indigo'].includes(m.value))throw Error('Choose a theme');
  await chrome.storage.local.set({theme:m.value});break;
 case 'closeTab':{
  const pages=await openPages(s.id,tab.windowId),index=pages.findIndex(p=>p.tabId===m.tabId);
  if(index<0)break;
  const target=pages[index],next=pages[index+1]||pages[index-1];
  if(target.active&&next)await chrome.tabs.update(next.tabId,{active:true});
  await chrome.tabs.remove(target.tabId);break;
 }
 case 'focusTab':{
  if((await openPages(s.id,tab.windowId)).some(p=>p.tabId===m.tabId))await chrome.tabs.update(m.tabId,{active:true});
  break;
 }
 case 'graphEdit':{
  const node=s.nodes.find(n=>n.id===m.id);
  if(!node)throw Error('Topic unavailable');
  if(m.action==='position'){
   if(!Number.isFinite(m.x)||!Number.isFinite(m.y))throw Error('Invalid coordinates');
   node.position={x:Math.max(10,m.x),y:Math.max(10,m.y)};
  }else if(m.action==='color'){
   if(!Number.isInteger(m.color)||m.color<0||m.color>=12)throw Error('Choose a palette color');
   node.color=m.color;
  }else{
   if(node.id===m.to||!s.nodes.some(n=>n.id===m.to))throw Error('Select another topic');
   s.edges??=[];
   if(m.action==='connect'&&!s.edges.some(e=>e.from===m.id&&e.to===m.to))s.edges.push({from:m.id,to:m.to});
   if(m.action==='disconnect')s.edges=s.edges.filter(e=>e.from!==m.id||e.to!==m.to);
  }
  await save();break;
 }
 case 'settings':
  if(url!==libUrl('Settings'))throw Error('Open Settings to edit providers.');
  validateSettings(m.config);
  const {savedPrompts=[]}=await chrome.storage.local.get('savedPrompts');
  for(const [name,shortcut] of [['Search',m.config.searchKey],['Assistant',m.config.llmKey]]){
   const conflict=savedPrompts.find(p=>p.shortcut===shortcut);
   if(conflict||['ALT+1','ALT+2'].includes(shortcut))throw Error(name+' shortcut is already used by '+(conflict?.name||'a workspace action')+'.');
  }
  await chrome.storage.local.set({config:m.config});break;
 case 'noteEdit':{
  const n=s.nodes.find(x=>x.id===m.id);
  if(!n||!m.title?.trim())throw Error('A topic and title are required.');
  const added=m.added||[],removed=new Set(m.removed||[]);
  for(const pic of added){
   const blob=await imageStore('get',pic.id);
   if(!(blob instanceof Blob)||!blob.type.startsWith('image/'))throw Error('Choose an image file.');
  }
  verifyDraft(n,m);
  const inline=inlineAssetIds(n),created=[];
  if(typeof m.html==='string')n.html=await stageNoteHtml(m.html,created);
  else if(n.text!==(m.text||''))delete n.html;
  n.title=m.title.trim();n.text=m.text||'';
  const old=(n.pictures||[]).filter(p=>removed.has(p.id));
  n.pictures=(n.pictures||[]).filter(p=>!removed.has(p.id)).map(p=>({...p,caption:m.captions?.[p.id]??p.caption})).concat(added);
  try{await save()}catch(error){await Promise.allSettled(created.map(id=>imageStore('delete',id)));throw error}
  await cleanAssets([...inline,...old.map(p=>p.id)],sessions);break;
 }
 case 'moveNode':
  moveTopic(s,m.id,m.parent,m.before);await save();break;
 case 'undo':restoreDeletion(s);await save();break;
 case 'deleteHistory':{
  const prior=deletedAssets(s);
  const items=s.history.map((value,index)=>({value,index})).filter(i=>m.all||(i.index===m.index&&i.value.url===m.url));
  if(items.length){undoableDelete(s,'history',items);const removed=new Set(items.map(i=>i.value));s.history=s.history.filter(v=>!removed.has(v));await save();await cleanAssets(prior,sessions)}
  break;
 }
 case 'treeEdit':{
  const prior=deletedAssets(s);
  const branch=m.action==='delete'?descendants(s,m.id):null;
  const removed=branch?s.nodes.map((value,index)=>({value,index})).filter(i=>branch.has(i.value.id)):[];
  const edges=branch?(s.edges||[]).filter(e=>branch.has(e.from)||branch.has(e.to)):[];
  const old=m.action==='delete'||m.removedMedia?.length||typeof m.html==='string'?sessionAssets(s):[],created=[];
  try{
   if(m.action==='update')verifyDraft(s.nodes.find(n=>n.id===m.id)||{},m);
   editTopic(s,m);
   if(removed.length)undoableDelete(s,'nodes',removed,{parent:removed.find(i=>i.value.id===m.id).value.parent,edges,root:m.id});
   if(m.action!=='delete'){
    const node=s.nodes.find(n=>n.id===(m.action==='add'?s.topic:m.id));
    if(typeof m.html==='string'){
     node.html=await stageNoteHtml(m.html,created);
    }
    await editTopicAttachments(node,m,created);
   }
   await save();
  }catch(error){await Promise.allSettled(created.map(id=>imageStore('delete',id)));throw error}
  if(old.length||removed.length)await cleanAssets([...old,...prior],sessions);break;
 }
 case 'transferNote':{
  const toTree=m.target==='tree';
  const source=(toTree?s.context:s.nodes).find(x=>x.id===m.id);
  if(!source)throw Error('This item no longer exists.');
  const {text,url,source:origin,asset,image,mime,video,pictures,media,html}=source;
  const copy={id:crypto.randomUUID(),text,url,source:origin,asset,image,mime,video,pictures,media,html};
  if(toTree){
   const parent=s.nodes.find(n=>n.id===m.parent);
   if(!parent)throw Error('Choose a parent topic.');
   s.nodes.push({...copy,parent:parent.id,title:source.title||text?.trim().slice(0,72)||'Saved context'});
   s.topic=copy.id;
  }else s.context.unshift({...copy,title:source.title});
  await save();break;
 }
 case 'editContext':{
  const item=s.context.find(x=>x.id===m.id);
  if(!item)throw Error('This item no longer exists.');
  const url=m.url.trim(),text=m.text.trim();
  if(url&&!web(url))throw Error('Enter an HTTP or HTTPS link.');
  if(m.picture){
   const blob=await imageStore('get',m.picture);
   if(!(blob instanceof Blob)||!blob.type.startsWith('image/'))throw Error('Choose an image file.');
  }
  const old=sessionAssets({nodes:[],context:[item]});
  if(!text&&!url&&!m.picture&&!/<img\b/i.test(m.html||'')&&(m.removeMedia||!(old.length||item.video)))throw Error('Add text, a link, or a picture.');
  if(m.picture||m.removeMedia){
   for(const key of ['asset','image','mime','video','pictures'])delete item[key];
   if(m.picture)item.asset=m.picture;
  }
  verifyDraft(item,m);
  const created=[];
  if(typeof m.html==='string')item.html=await stageNoteHtml(m.html,created);
  else if(item.text!==text)delete item.html;
  Object.assign(item,{text,url});
  try{await save()}catch(error){await Promise.allSettled(created.map(id=>imageStore('delete',id)));throw error}
await cleanAssets(old,sessions);break;
 }
 case 'deleteContext':{
  const item=s.context.find(x=>x.id===m.id);
  if(item){const prior=deletedAssets(s);undoableDelete(s,'context',[{index:s.context.indexOf(item),value:item}]);s.context=s.context.filter(x=>x.id!==m.id);await save();await cleanAssets(prior,sessions)}
  break;
 }
 case 'pdfText':{
  if(!isReader||!m.text?.trim())throw Error('Choose a PDF passage.');
  const item={id:crypto.randomUUID(),text:m.text.trim(),url:m.source||'',source:m.label};
  if(m.target==='tree'){s.nodes.push({...item,title:item.text.slice(0,72),parent:s.topic});s.topic=item.id}
  else s.context.unshift(item);
  await save();break;
 }
 case 'library':
  if(!library.includes(m.page))throw Error('Unknown page');
  if(m.page==='Graph'&&m.topic&&s.nodes.some(n=>n.id===m.topic)){s.topic=m.topic;await save()}
  await activatePage(tab,s,m.page,libUrl(m.page),false);break;
 case 'openHome':await openHome();break;
 case 'newTab':{
  if(m.base==='Home'){await openHome();break}
  const p=cfg.providers.find(x=>x.id===m.base);if(!p)throw Error('Unknown provider');
  const open=await openPages(s.id,tab.windowId);
  if(!open.some(t=>t.id===p.id)){s.provider=p.id;s.urls[p.id]=p.url.replaceAll('{query}','');await navigate(s.urls[p.id]);break}
  s.links??=[];const id=crypto.randomUUID();
  const number=(s.tabCounts?.[p.id]||1)+1;(s.tabCounts??={})[p.id]=number;
  s.links.push({id,base:p.id,title:p.name+' '+number});s.provider=id;
  s.urls[id]=p.url.replaceAll('{query}','');await navigate(s.urls[id]);break;
 }
 case 'chatClip':
 case 'captureURL':{
  const link=m.op==='captureURL';
  const text=(link?m.value:m.text)?.trim();
  if(!text)throw Error('Choose something to save.');
  if(link&&!web(new URL(text).href))throw Error('Choose a web URL');
  const video=youtubeLink(text);
  const item={id:crypto.randomUUID(),text:video||text,url:video||(link?text:url),source:link?new URL(text).hostname:tab.title||url};
  if(video)item.video=video;
  if(m.target==='tree'){
   s.nodes.push({...item,parent:s.topic,title:m.label?.trim().slice(0,80)||text.slice(0,72)});s.topic=item.id;
  }else s.context.unshift(item);
  await save();break;
 }
 case 'savePrompt':
 case 'deletePrompt':{
  if(url!==libUrl('Prompts'))throw Error('Open the Prompts library.');
  const {savedPrompts=[]}=await chrome.storage.local.get('savedPrompts');
  const index=savedPrompts.findIndex(p=>p.id===m.id);
  if(m.op==='deletePrompt'){if(index>=0)savedPrompts.splice(index,1)}
  else{
   const name=m.name?.trim(),body=m.body;
   if(!name||typeof body!=='string'||!body.trim())throw Error('Enter a name and prompt.');
   const shortcut=m.shortcut?.trim()?shortcutChord(m.shortcut):'';
   const conflict=savedPrompts.find(p=>p.id!==m.id&&p.shortcut===shortcut);
   if(shortcut&&(conflict||shortcut===shortcutChord(cfg.searchKey)||shortcut===shortcutChord(cfg.llmKey)||['ALT+1','ALT+2'].includes(shortcut)))
    throw Error('Shortcut already used by '+(conflict?.name||'a workspace action')+'.');
   const record={id:index>=0?m.id:crypto.randomUUID(),name,body,shortcut};
   if(index>=0)savedPrompts[index]=record;else savedPrompts.push(record);
  }
  await chrome.storage.local.set({savedPrompts});break;
 }
 case 'usePrompt':{
  const {savedPrompts=[]}=await chrome.storage.local.get('savedPrompts');
  const prompt=savedPrompts.find(p=>p.id===m.id);
  if(!prompt)throw Error('This prompt was removed.');
  const provider=cfg.providers.find(p=>p.id===cfg.llm),dest=provider.url.replaceAll('{query}','');
  (s.prompts??={})[provider.id]={text:prompt.body,id:crypto.randomUUID(),origin:new URL(dest).origin};
  s.provider=provider.id;
  await navigate(dest,!s.urls[provider.id]||new URL(s.urls[provider.id]).origin!==new URL(dest).origin);break;
 }
 case 'shortcut':{
  const text=m.text?.trim(),kind=m.kind;if(!['llm','search'].includes(kind))throw Error('Select a passage first.');
  const p=cfg.providers.find(x=>x.id===cfg[kind]);
  if(!text){s.provider=p.id;await navigate(s.urls[p.id]||p.url.replaceAll('{query}',''));break}
  const dest=p.url.replaceAll('{query}',encodeURIComponent(text));
  if(kind==='llm'){
   s.context.unshift({id:crypto.randomUUID(),text,url,source:tab.title||url});
   (s.prompts??={})[p.id]={text,id:crypto.randomUUID(),origin:new URL(dest).origin};
  }
  s.provider=p.id;await navigate(kind==='llm'&&!p.url.includes('{query}')?(s.urls[p.id]&&new URL(s.urls[p.id]).origin===new URL(dest).origin?s.urls[p.id]:dest):dest,kind==='search'||p.url.includes('{query}')||!s.urls[p.id]||new URL(s.urls[p.id]).origin!==new URL(dest).origin);break;
 }
 case 'promptDone':
  if(s.prompts?.[current]?.id===m.id){delete s.prompts[current];await save()}break;
 case 'openPDF':{
  const src=web(m.src)||(m.fromToolbar&&m.src?.startsWith('file:///'))?m.src:'';
  let params=src?new URLSearchParams({src}):null;
  if(m.fromToolbar&&m.asset){const file=await imageStore('get',m.asset);if(!(file instanceof Blob))throw Error('The PDF file is unavailable.');params=new URLSearchParams({local:m.asset,name:m.name||'Document.pdf'})}
  const dest=pdfPage+(params?'#'+params:'');
  await activatePage(tab,s,'PDF',dest,!!params);break;
 }
 case 'mediaRecord':{
  if(url.split('#')[0]!==pdfPage&&!url.startsWith(chrome.runtime.getURL('library.html')+'?'))throw Error('Import media from Clipboard.');
  const blob=await imageStore('get',m.id);
  if(!(blob instanceof Blob)||! /^(video|image)\//.test(blob.type))throw Error('Choose an image or video file.');
  const item={id:m.id,asset:m.id,mime:blob.type,text:m.label,url:m.source||'',source:m.source||'Local file'};
  if(isReader&&m.target==='tree'){s.nodes.push({...item,parent:s.topic,title:m.label});s.topic=item.id}
  else s.context.unshift(item);
  await save();break;
 }
 case 'finishNativeAppend':{
  if(url!==libUrl('Graph'))throw Error('Open the learning graph to choose a topic.');
  const review=s.captureReview;
  if(!review||review.captureId!==m.captureId||review.until<Date.now())throw Error('This capture has expired.');
  const created=[];
  try{
   let body=plainBody(review.text);
   if(review.kind==='img'&&review.src){
    const pixels=await imagePixels(review.src).catch(()=>null);
    if(pixels)body+=await stageNoteHtml('<figure><img src="'+pixels+'" alt="Captured image"></figure>',created);
    else if(web(review.src))body+='<figure><img src="'+escapeNote(review.src)+'" alt="Captured image"></figure>';
   }else if(web(review.src))body+='<p><a href="'+escapeNote(review.src)+'">Open media</a></p>';
   appendExcerpt(s,m,{...review,body});delete s.captureReview;await save();
  }catch(error){await Promise.allSettled(created.map(id=>imageStore('delete',id)));throw error}
  break;
 }
 case 'dismissNativeAppend':
  if(url!==libUrl('Graph'))throw Error('Open the learning graph.');
  if(s.captureReview?.captureId===m.captureId){delete s.captureReview;await save()}break;
 case 'browserCapture':{
  const text=m.text||m.link||'',targetUrl=m.link||url;
  if(m.target==='append'){
   const topics=appendCandidates(s,url);
   s.captureReview={captureId:crypto.randomUUID(),source:url,text,src:m.src,kind:m.kind,label:tab.title,topics:topics.length?topics:appendCandidates(s,url,true),until:Date.now()+15*60000};
   await save();await activatePage(tab,s,'Graph',libUrl('Graph'),false);break;
  }
  const item={id:crypto.randomUUID(),text:text||m.link||tab.title||url,url:web(targetUrl)?targetUrl:'',source:tab.title||url};
  const pictures=[];
  if(m.src&&m.kind==='img'){
   const pixels=await imagePixels(m.src).catch(()=>null);
   if(pixels){await imageStore('put',pixels,item.id);item.image=item.id;pictures.push(item.id)}
  }
  if(m.src&&!item.image&&web(m.src))item.media=[webAttachment(m.src,m.kind)];
  else if(youtubeLink(targetUrl))item.media=[webAttachment(targetUrl,'video')];
  if(m.target==='tree'){s.nodes.push({...item,parent:s.topic,title:(text||tab.title||item.text).slice(0,80)});s.topic=item.id}
  else s.context.unshift(item);
  try{await save()}catch(error){await Promise.allSettled(pictures.map(id=>imageStore('delete',id)));throw error}
  break;
 }
 case 'captureMedia':{
  const parent=s.nodes.find(n=>n.id===m.parent);
  if(!parent)throw Error('Choose an existing parent topic.');
  const text=m.text?.trim()||'',pictures=[],media=[];
  try{
   for(const attachment of m.attachments||[]){
    const {caption,kind,pixels,src}=attachment;
    if(kind==='img'&&/^data:image\/png;base64,/.test(pixels)){
     const id=crypto.randomUUID();await imageStore('put',pixels,id);pictures.push({id,caption});
    }else if(['img','video','audio'].includes(kind)&&web(src)){
     media.push({kind,caption,url:youtubeLink(src)||src,open:!!attachment.open});
    }
   }
   if(!text&&!pictures.length&&!media.length&&!m.html)throw Error('Nothing could be captured from this selection.');
   const id=crypto.randomUUID(),title=text.slice(0,72)||m.attachments?.find(a=>a.caption)?.caption?.slice(0,72)||'Media';
   const node={id,parent:parent.id,title,text,pictures,media,url:web(url)?url:'',source:tab.title||url};
   if(m.html){
    const ids=[];
    try{node.html=await stageNoteHtml(m.html,ids);s.nodes.push(node);s.topic=id;await save()}
    catch(error){await Promise.allSettled(ids.map(id=>imageStore('delete',id)));throw error}
   }else{s.nodes.push(node);s.topic=id;await save()}
  }catch(e){await Promise.allSettled(pictures.map(p=>imageStore('delete',p.id)));throw e}
  break;
 }
 case 'video':{
  const src=youtubeLink(m.src)||youtubeLink(url)||(web(m.src)?m.src:url);
  s.context.unshift({id:crypto.randomUUID(),video:src,text:m.label||'Video',url,source:tab.title||url});await save();break;
 }
 case 'clearSessions':{
  if(url!==libUrl('Settings'))throw Error('Open Settings to clear sessions.');
  const fresh=session('My research');
  const keys=Object.keys(await chrome.storage.session.get(null)).filter(k=>k.startsWith('workspace:'));
  if(keys.length)await chrome.storage.session.remove(keys);
  await imageStore('clear');
  await chrome.storage.local.set({sessions:[fresh],last:fresh.id});
  await bind(tab.id,fresh.id,'Home',tab.windowId);
  await chrome.tabs.update(tab.id,{url:home});return null;
 }
 case 'renameSession':{
  if(!bound||m.id!==s.id)throw Error('Select the session again before renaming it.');
  const name=typeof m.name==='string'?m.name.trim():'';
  if(!name)throw Error('Enter a session name.');
  const root=s.nodes.find(n=>!n.parent);
  if(root?.title===s.name)root.title=name;
  s.name=name;await save();
  const [bindings,tabs]=await Promise.all([chrome.storage.session.get(null),chrome.tabs.query({})]);
  const groups=new Set(tabs.filter(t=>t.groupId>=0&&bindings[tabKey(t.id)]?.sid===s.id).map(t=>t.groupId));
  await Promise.allSettled([...groups].map(groupId=>chrome.tabGroups.update(groupId,{title:name})));
  break;
 }
 case 'deleteSession':{
  if(m.id!==s.id||!bound)throw Error('Select the session again before deleting it.');
  const next=await deleteResearchSession(s,sessions);
  if(url===home){
   await bind(tab.id,next.id,'Home',tab.windowId);
   return handle({op:'state'},tab,url);
  }
  await activatePage(tab,next,'Home',home,false);return null;
 }
 case 'renameTab':{
  if(!bound||!s.urls[m.id])throw Error('Tab unavailable');
  s.tabNames??={};
  if(m.name?.trim())s.tabNames[m.id]=m.name.trim();else delete s.tabNames[m.id];
  await save();break;
 }
 case 'session':
  if(m.name?.trim()){s=session(m.name.trim());sessions.push(s)}
  else{s=sessions.find(x=>x.id===m.id);if(!s)throw Error('Session unavailable')}

  await save();
  await activatePage(tab,s,'Home',home,false);
  const visible=(await openPages(s.id,tab.windowId)).find(p=>p.active);
  if(visible){
   const currentGroup=(await chrome.tabs.get(visible.tabId)).groupId;
   const bindings=await chrome.storage.session.get(null);
   const tabs=await chrome.tabs.query({windowId:tab.windowId});
   const others=new Set(tabs.filter(t=>t.groupId>=0&&t.groupId!==currentGroup&&bindings[tabKey(t.id)]?.sid).map(t=>t.groupId));
   await Promise.allSettled([...others].map(groupId=>chrome.tabGroups.update(groupId,{collapsed:true})));
  }
  break;
 case 'link':{
  if(!web(m.url))throw Error('Unsupported link');
  if(/\.pdf$/i.test(new URL(m.url).pathname)){
   await activatePage(tab,s,'PDF',pdfPage+'#'+new URLSearchParams({src:m.url}),true);break;
  }
  s.links??=[];
  let link=s.links.find(x=>s.urls[x.id]===m.url);
  if(!link){link={id:crypto.randomUUID(),title:m.title||new URL(m.url).hostname};s.links.push(link)}
  s.provider=link.id;s.urls[link.id]=m.url;
  await navigate(m.url);break;
 }
 case 'go':{
  if(m.provider==='Home'){await openHome();break}
  if(!providerFor(m.provider)&&!s.links?.some(x=>x.id===m.provider))throw Error('Unknown provider');
  s.provider=m.provider;
  const p=providerFor(m.provider);
  const dest=m.url||(m.query?p?.url.replaceAll('{query}',encodeURIComponent(m.query)):s.urls[m.provider])||p?.url.replaceAll('{query}','');
  if(dest!==home&&!web(dest))throw Error('Unsupported address');
  await navigate(dest,!!(m.query||m.url));break;
 }
 case 'view':s.view=m.view;await save();break;
 case 'topic':if(s.nodes.some(x=>x.id===m.id))s.topic=m.id;await save();break;
 case 'pixels':return {pixels:await imagePixels(m.src)};
 case 'saveImage':{
  if(!/^data:image\/png;base64,/.test(m.pixels))throw Error('Unable to read image pixels');
  const id=crypto.randomUUID();
  await imageStore('put',m.pixels,id);
  s.context.unshift({id,image:id,text:m.label||'Image',url,source:tab.title||url});
  try{await save()}catch(e){await imageStore('delete',id);throw e}break;
 }
 case 'capture':{
  if(!m.text?.trim())throw Error('Select some text first');
  const video=youtubeLink(m.text.trim());
  const item={id:crypto.randomUUID(),text:m.text.trim(),url:video||(web(url)?url:''),source:tab.title||url};
  if(video)item.video=video;
  const created=[];
  if(typeof m.html==='string')item.html=await stageNoteHtml(m.html,created);
  if(m.target==='Context')s.context.unshift(item);
  else {s.nodes.push({...item,title:item.text.slice(0,72),parent:s.topic});s.topic=item.id}
  try{await save()}catch(error){await Promise.allSettled(created.map(id=>imageStore('delete',id)));throw error}break;
 }
 }
 if(!bound&&url!==home&&!isReader)return {ok:true};
 return {theme:(await chrome.storage.local.get('theme')).theme||'dark',tabs:await openPages(s.id,tab.windowId),config:cfg,current,s,sessions:sessions.map(({id,name})=>({id,name})),home:url===home};
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m.op==='applyExtensionUpdate'||m.op==='dismissExtensionUpdate'){
  if(!isUpdatePage(sender.url))return;
  const applying=m.op==='applyExtensionUpdate';
  serial(async()=>{
   const update=await readExtensionUpdate();
   if(!applying){
    if(update?.version===extensionVersion)await chrome.storage.local.remove('extensionUpdate');
    return;
   }
   if(!update||update.version===extensionVersion||update.version!==m.version)throw Error('This update is no longer pending.');
  }).then(()=>{reply({ok:true});if(applying)chrome.runtime.reload()},e=>reply({error:e.message}));
  return true;
 }
 if(m.op==='capturePanelPDF'&&sender.url===chrome.runtime.getURL('pdf-panel.html')){
  serial(async()=>{
   const tab=await chrome.tabs.get(m.tabId);
   if(!tab.active||!m.asset&&!/^(https?|file):/.test(tab.url))throw Error('Select the PDF tab first.');
   await handle({op:'openPDF',fromToolbar:true,src:tab.url,asset:m.asset,name:m.name},tab,tab.url);
  }).then(()=>reply({ok:true}),e=>reply({error:e.message}));return true;
 }
 if(!sender.tab||sender.frameId!==0)return;
 serial(()=>handle(m,sender.tab,sender.url)).then(state=>reply({state}),e=>reply({error:e.message}));return true;
});
// Remember PDF responses served by download endpoints without a .pdf suffix.
const pdfKey=id=>'pdf-source:'+id;
chrome.webRequest.onHeadersReceived.addListener(details=>{
 if(details.tabId<0)return;
 const mime=details.responseHeaders?.find(h=>h.name.toLowerCase()==='content-type')?.value||'';
 if(/^application\/pdf(?:\s*;|$)/i.test(mime)){
  chrome.storage.session.set({[pdfKey(details.tabId)]:details.url.split('#')[0]});
  chrome.sidePanel.setOptions({tabId:details.tabId,enabled:true,path:'pdf-panel.html'}).catch(()=>{});
 }else if(details.statusCode>=200&&details.statusCode<300)chrome.storage.session.remove(pdfKey(details.tabId));
},{urls:['http://*/*','https://*/*'],types:['main_frame']},['responseHeaders']);
chrome.action.onClicked.addListener(async tab=>{
 const src=tab.url||'';
 if(!isUpdatePage(src)&&await readExtensionUpdate()){
  const existing=(await chrome.tabs.query({windowId:tab.windowId})).find(candidate=>candidate.url===home);
  if(existing)await chrome.tabs.update(existing.id,{active:true});
  else await chrome.tabs.create({windowId:tab.windowId,url:home});
  return;
 }
 if(/^(https?|file):/.test(src)){
  const named=/\.pdf$/i.test(new URL(src).pathname);
  if(named||(await chrome.storage.session.get(pdfKey(tab.id)))[pdfKey(tab.id)]===src.split('#')[0]){
   try{await chrome.sidePanel.open({tabId:tab.id})}
   catch{await serial(()=>handle({op:'openPDF',fromToolbar:true,src},tab,src))}
   return;
  }
 }
 if(await binding(tab.id)){await serial(()=>handle({op:'openHome'},tab,tab.url));return}
 const candidates=await chrome.tabs.query({windowId:tab.windowId});
 for(const t of candidates)if(await binding(t.id)){await chrome.tabs.update(t.id,{active:true});return}
 await chrome.tabs.update(tab.id,{url:home});
});
chrome.tabs.onRemoved.addListener(id=>chrome.storage.session.remove([key(id),pdfKey(id)]));
chrome.tabs.onUpdated.addListener((id,info,tab)=>{
 if(info.groupId>=0)serial(async()=>{
  await adoptGroupedTab(id,tab);
  const bound=await binding(id);if(!bound||!web(tab.url))return;
  const sessions=await load(),s=sessions.find(x=>x.id===bound.sid);
  if(!s||s.urls[bound.provider]||!bound.provider?.includes('-'))return;
  (s.links??=[]).push({id:bound.provider,title:tab.title||new URL(tab.url).hostname});
  s.urls[bound.provider]=tab.url;await chrome.storage.local.set({sessions});
 }).catch(console.error);
});
chrome.tabs.onUpdated.addListener((id,info,tab)=>{
 if(info.url&&/^(https?|file):/.test(info.url)&&/\.pdf$/i.test(new URL(info.url).pathname))
  chrome.sidePanel.setOptions({tabId:id,path:'pdf-panel.html',enabled:true}).catch(()=>{});
 if(info.url?.startsWith(pdfPage))chrome.sidePanel.setOptions({tabId:id,enabled:false}).catch(()=>{});
 if(!(info.url||info.title||info.status==='complete')||!web(tab.url))return;
 serial(async()=>{
  const bound=await binding(id);if(!bound)return;
  const sessions=await load(),s=sessions.find(x=>x.id===bound.sid);if(!s)return;
  const provider=bound.provider||s.provider;
  const u=new URL(tab.url);
  let link=s.links?.find(x=>x.id===provider);
  if(!link&&/^[0-9a-f-]{36}$/.test(provider)){link={id:provider,title:tab.title||u.hostname};(s.links??=[]).push(link)}
  if((link?.base||provider)==='Google'&&/^www\.google\.com$/.test(u.hostname)&&u.pathname==='/search'&&u.searchParams.has('q')&&!['14','50'].includes(u.searchParams.get('udm'))){
   u.searchParams.set('udm','14');await chrome.tabs.update(id,{url:u.href});return;
  }
  s.urls[provider]=tab.url;
  if(link&&!link.base&&info.status==='complete'&&tab.title)link.title=tab.title;
  if(info.title&&!info.url&&info.status!=='complete'){
   const record=s.history.find(x=>x.url===tab.url&&x.provider===provider);
   if(record)record.title=tab.title;
   await chrome.storage.local.set({sessions});return;
  }
  const last=s.history[0];
  if(last?.url===tab.url)last.title=tab.title||last.title;
  else s.history.unshift({url:tab.url,title:tab.title||u.hostname,provider:provider});
  await chrome.storage.local.set({sessions});
 });
});


chrome.runtime.onInstalled.addListener(({reason,previousVersion})=>{
 if(reason==='update'&&previousVersion&&previousVersion!==extensionVersion)
  serial(()=>chrome.storage.local.set({extensionUpdate:{version:extensionVersion,forVersion:extensionVersion}})).catch(console.error);
 chrome.contextMenus.removeAll(()=>{
  for(const [id,title] of [['tree','Add to EasySearch learning graph'],['clipboard','Save to EasySearch saved items'],['append','Append to an EasySearch note…']]){
   chrome.contextMenus.create({id,title,contexts:['page','selection','link','image','video','audio','frame']});
  }
 });
});
chrome.contextMenus.onClicked.addListener((info,tab)=>{
 if(!tab||!['tree','clipboard','append'].includes(info.menuItemId))return;
 const url=info.frameUrl||info.pageUrl||tab.url||'';
 const kind=info.mediaType==='image'?'img':info.mediaType;
 serial(()=>handle({op:'browserCapture',target:info.menuItemId,text:info.selectionText,src:info.srcUrl,kind,link:info.linkUrl},tab,url))
  .catch(error=>console.error('EasySearch capture:',error));
});
