const initialSettings={
 providers:[
  {id:'Google',name:'Google Web',kind:'search',url:'https://www.google.com/search?udm=14&q={query}'},
  {id:'ChatGPT',name:'ChatGPT',kind:'llm',url:'https://chatgpt.com/'},
  {id:'Claude',name:'Claude',kind:'llm',url:'https://claude.ai/new'},
  {id:'Gemini',name:'Gemini',kind:'llm',url:'https://gemini.google.com/app'},
  {id:'OpenCode',name:'OpenCode',kind:'llm',url:'http://127.0.0.1:49374/'}
 ],search:'Google',llm:'ChatGPT',searchKey:'Shift+B',llmKey:'Shift+L'
};
function validateSettings(cfg){
 for(const p of cfg.providers){
  if(!['search','llm','website'].includes(p.kind))throw Error('Choose a tab type.');
  const url=new URL(p.url);
  if(!['http:','https:'].includes(url.protocol)||!p.name.trim()||url.username||url.password)throw Error('Enter a provider name and HTTP(S) URL.');
  if(p.kind==='search'&&!p.url.includes('{query}'))throw Error('Search addresses must include {query}.');
 }
 for(const kind of ['search','llm']){
  if(!cfg.providers.some(p=>p.id===cfg[kind]&&p.kind===kind))throw Error('Choose a default for each provider type.');
  const key=cfg[kind+'Key'].trim().toUpperCase();
  if(!/^(?:(?:CTRL|ALT|SHIFT|META)\+)+[A-Z0-9]$/.test(key))throw Error('Use a modified shortcut such as Shift+L or Alt+B.');
  const parts=key.split('+'),letter=parts.pop();
  cfg[kind+'Key']=['CTRL','ALT','SHIFT','META'].filter(k=>parts.includes(k)).concat(letter).join('+');
 }
 if(cfg.searchKey===cfg.llmKey)throw Error('Choose different shortcuts.');
}
function descendants(s,id){
 const ids=new Set([id]);
 for(const parent of ids)for(const n of s.nodes)if(n.parent===parent)ids.add(n.id);
 return ids;
}
function moveTopic(s,id,parent,before=null){
 const node=s.nodes.find(n=>n.id===id);
 if(!node?.parent||!s.nodes.some(n=>n.id===parent)||descendants(s,id).has(parent))
  throw Error('Choose a parent outside this branch.');
 if(before&&!s.nodes.some(n=>n.id===before&&n.parent===parent&&n.id!==id))
  throw Error('The target topic moved. Try the drop again.');
 node.parent=parent;
 if(before){
  const ordered=s.nodes.filter(n=>n!==node);
  ordered.splice(ordered.findIndex(n=>n.id===before),0,node);
  s.nodes=ordered;
 }else{
  s.nodes=s.nodes.filter(n=>n!==node);
  s.nodes.push(node);
 }
 s.topic=id;
}
function editTopic(s,m){
 const n=s.nodes.find(x=>x.id===m.id);
 if(!n)throw Error('Topic no longer exists.');
 if(m.action==='add'){
  if(!m.title?.trim())throw Error('Enter a title.');
  const child={id:crypto.randomUUID(),title:m.title.trim(),text:m.text||'',parent:n.id};
  s.nodes.push(child);s.topic=child.id;return;
 }
 const branch=descendants(s,n.id);
 if(m.action==='delete'){
  if(!n.parent)throw Error('The session root is required.');
  s.nodes=s.nodes.filter(x=>!branch.has(x.id));s.edges=(s.edges||[]).filter(e=>!branch.has(e.from)&&!branch.has(e.to));if(branch.has(s.topic))s.topic=n.parent;return;
 }
 if(!m.title?.trim())throw Error('Enter a title.');
 if(n.parent&&(!s.nodes.some(x=>x.id===m.parent)||branch.has(m.parent)))throw Error('Choose a parent outside this branch.');
 if(n.text!==m.text&&typeof m.html!=='string')delete n.html;
 Object.assign(n,{title:m.title.trim(),text:m.text,parent:n.parent?m.parent:null});
}

function webAttachment(value,kind,caption){
 const url=new URL(value);
 if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('Enter an HTTP or HTTPS attachment link.');
 const watch=youtubeLink(url.href);
 const ext=url.pathname.split('.').pop().toLowerCase();
 const type=kind||(watch||['mp4','webm','mov','m4v','ogv'].includes(ext)?'video':
  ['mp3','ogg','wav','m4a','flac'].includes(ext)?'audio':
  ['png','jpg','jpeg','webp','avif','gif','svg','bmp'].includes(ext)?'img':'link');
 return {id:crypto.randomUUID(),kind:type,url:watch||url.href,caption:caption||url.hostname};
}

async function editTopicAttachments(node,m,created){
 const removed=new Set(m.removedMedia||[]);
 const previous=node.media||[];
 const links=(m.links||[]).map(url=>webAttachment(url));
 const files=m.attachments||[];
 let total=0;
 for(const file of files){
  if(typeof file.data!=='string')throw Error('Unable to read attachment.');
  total+=file.data.length;
 }
 if(total>34*1024**2)throw Error('Attachments exceed the 24 MB limit per save.');
 const items=[];
 for(const file of files){
  const mime=file.mime||'application/octet-stream';
  const type=mime.split('/')[0],id=crypto.randomUUID();
  const bytes=Uint8Array.from(atob(file.data),character=>character.charCodeAt(0));
  await imageStore('put',new Blob([bytes],{type:mime}),id);created.push(id);
  items.push({id,asset:id,kind:type==='image'?'img':['audio','video'].includes(type)?type:'file',caption:file.name});
 }
 if(removed.size||links.length||items.length)node.media=previous.filter(item=>!removed.has(item.id||item.url)).concat(links,items);
}

function documentKey(value){
 try {
  const url=new URL(value);
  if(!['http:','https:'].includes(url.protocol))return '';
  if(!url.hash.startsWith('#/')&&!url.hash.startsWith('#!')&&!/^#[^#]*[/?=]/.test(url.hash))url.hash='';
  if(/^#(?:page|zoom|nameddest)=/i.test(url.hash))url.hash='';
  return url.href;
 }catch{return ''}
}
function notePath(s,node){
 const path=[];
 for(let n=node;n;n=s.nodes.find(other=>other.id===n.parent))path.unshift(n.title);
 return path.join(' › ');
}
function appendCandidates(s,source,manual=false){
 const key=documentKey(source);
 return s.nodes.filter(n=>manual||key&&[n.url,...(n.captures||[]).map(c=>c.source)].some(url=>documentKey(url)===key))
  .sort((a,b)=>(b.captures?.at(-1)?.at||0)-(a.captures?.at(-1)?.at||0))
  .map(n=>({id:n.id,title:n.title,path:notePath(s,n)}));
}
const escapeNote=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plainBody=value=>'<p>'+escapeNote(value).replace(/\r?\n/g,'<br>')+'</p>';
function appendExcerpt(s,request,excerpt){
 const node=s.nodes.find(n=>n.id===request.note);
 if(!node||s.id!==request.session)throw Error('The destination changed. Choose a topic again.');
 const op=request.captureId;
 if(!/^[a-f\d-]{36}$/i.test(op))throw Error('Invalid capture ID.');
 if(hasCapture(s,op))return;
 const {text='',source='',label='',body=plainBody(text)}=excerpt;
 const safeSource=/^https?:\/\//i.test(source)?source:'';
 const citation=safeSource?'<p><a href="'+escapeNote(safeSource)+'">'+escapeNote(label||safeSource)+'</a></p>':label?plainBody(label):'';
 node.html=(node.html||plainBody(node.text))+'<section data-capture="'+op+'">'+body+citation+'</section>';
 node.text=[node.text,text,label||source].filter(Boolean).join('\n\n');
 (node.captures??=[]).push({id:op,source,at:Date.now()});
 const record={node:node.id,id:op,until:Date.now()+12000};
 s.appendUndo=record;
 s.appendReceipts=(s.appendReceipts||[]).slice(-255).concat(record);
}
function hasCapture(s,id){
 return s.appendReceipts?.some(record=>record.id===id)||s.nodes.some(n=>n.captures?.some(c=>c.id===id));
}
function inlineAssetIds(item){
 return [...String(item.html||'').matchAll(/data-note-asset="([a-f\d-]{36})"/gi)].map(m=>m[1]);
}
async function stageNoteHtml(html,created){
 const re=/src="data:(image\/(?:png|jpeg|gif|webp));base64,([a-z0-9+/=]+)"/gi;
 if(typeof html!=='string'||html.length>6_000_000)throw Error('This note is too large. Attach large images as files.');
 let output='',end=0;
 for(const m of html.matchAll(re)){
  const id=crypto.randomUUID();
  await chrome.storage.local.set({['note-stage:'+id]:true});stagedNotes.add(id);
  await imageStore('put',new Blob([Uint8Array.from(atob(m[2]),c=>c.charCodeAt(0))],{type:m[1]}),id);
  created.push(id);output+=html.slice(end,m.index)+'data-note-asset="'+id+'"';end=m.index+m[0].length;
 }
 return output+html.slice(end);
}
function verifyDraft(node,m){
 if(typeof m.html==='string'&&('baseHtml' in m)&&((node.html||'')!==m.baseHtml||(node.text||'')!==m.baseText))
  throw Error('This note changed in another tab. Your draft is still open. Copy your changes before reopening the note.');
}

function shortcutChord(value){
 const parts=String(value||'').trim().toUpperCase().split('+'),key=parts.pop();
 const mods=['CTRL','ALT','SHIFT','META'];
 if(!/^[A-Z0-9]$/.test(key)||!parts.length||new Set(parts).size!==parts.length||parts.some(part=>!mods.includes(part)))throw Error('Use a modified shortcut such as Alt+P.');
 return mods.filter(part=>parts.includes(part)).concat(key).join('+');
}
