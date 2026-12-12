// Used by extension pages and the isolated content script on regular websites.
function placeMenu(menu,rect){
 if(!menu||!rect)return;
 const gap=5;
 menu.style.position='fixed';menu.style.right='auto';
 menu.style.maxHeight=Math.max(80,innerHeight-12)+'px';menu.style.overflowY='auto';
 menu.style.left=Math.max(4,Math.min(rect.left,innerWidth-menu.offsetWidth-4))+'px';
 menu.style.top=(rect.bottom+gap+menu.offsetHeight<=innerHeight?rect.bottom+gap:Math.max(4,rect.top-gap-menu.offsetHeight))+'px';
}
function selectedPassage(event){
 const field=event?.composedPath().find(el=>el.matches?.('input,textarea'));
 if(field){
  if(field.type==='password')return '';
  if(typeof field.selectionStart==='number')return field.value.slice(field.selectionStart,field.selectionEnd).trim();
 }
 return getSelection()?.toString().trim()||'';
}
function installResearchActions(){
 let config={llmKey:'Shift+L',searchKey:'Shift+B'},savedPrompts=[];
 const updatePrompts=value=>{savedPrompts=Array.isArray(value)?value:[]};
 chrome.storage.local.get(['savedPrompts','config']).then(v=>{
  updatePrompts(v.savedPrompts);Object.assign(config,v.config);
 }).catch(err=>console.error('EasySearch settings:',err));
 chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'){if(changes.config)Object.assign(config,changes.config.newValue);if(changes.savedPrompts)updatePrompts(changes.savedPrompts.newValue)}});
 async function send(op,args){
  const r=await chrome.runtime.sendMessage({op,...args});if(r?.error)throw Error(r.error);
 }
 let bubble,stopTheme;
 function dismiss(){stopTheme?.();stopTheme=null;bubble?.remove();bubble=null}
 function urlOf(value){try{const u=new URL(value);return ['https:','http:'].includes(u.protocol)?u.href:''}catch{return ''}}
 function show(value,rect,message='',label=''){
  dismiss();bubble=document.createElement('div');const ui=bubble.attachShadow({mode:'closed'});
  bubble.style.cssText='all:initial;position:fixed;z-index:2147483647;visibility:hidden;background:var(--es-surface);border:2px solid var(--es-ink);border-radius:4px 8px 5px 7px;box-shadow:var(--es-sketch);padding:4px';
  const menu=bubble;
  stopTheme=watchAppearance(menu,()=>{menu.style.visibility='visible'});
  function choice(text,action){
   const b=document.createElement('button');b.textContent=text;
   b.style.cssText='display:block;width:100%;text-align:left;font:650 13px system-ui;color:var(--es-ink);background:var(--es-raised);border:1px solid var(--es-line);border-radius:4px 8px 5px 7px;padding:8px 12px;cursor:pointer';
   b.onmousedown=e=>e.preventDefault();
   b.onclick=async e=>{if(!e.isTrusted)return;try{await action();dismiss()}catch(err){b.textContent=err.message}};
   ui.append(b);return b;
  }
  const b=choice(message?'Save to saved items':'Save link to saved items',()=>message?send('chatClip',{text:message}):send('captureURL',{value}));
  if(message||youtubeLink(value))choice('Create note',()=>message?send('chatClip',{text:message,target:'tree'}):send('captureURL',{value,target:'tree',label}));
  if(value&&/\.pdf$/i.test(new URL(value).pathname)){
   const pdf=b.cloneNode(false);pdf.textContent='Capture PDF…';
   pdf.onclick=async e=>{if(!e.isTrusted)return;try{await send('openPDF',{src:value});dismiss()}catch(err){pdf.textContent=err.message}};
   ui.append(pdf);
  }
  document.documentElement.append(bubble);placeMenu(bubble,rect);
  if(/^https?:/.test(location.href))chrome.runtime.sendMessage({op:'captureTargets'}).then(result=>{
   if(menu!==bubble||!result?.state)return;
   captureChoices(result.state,async target=>{
    const text=message||value;
    await send('appendCapture',{...target,text,label:document.title});
    const receipt=document.createElement('button');receipt.textContent='Added · View';
    receipt.onclick=()=>send('library',{page:'Graph',topic:target.note}).then(dismiss,err=>{receipt.textContent=err.message});
    ui.replaceChildren(receipt);
   },ui);
  }).catch(()=>{});

 }
 document.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(bubble))dismiss()},true);
 document.addEventListener('pointerup',e=>{
  if(e.composedPath().includes(bubble))return;
  if(location.protocol!=='chrome-extension:'&&document.querySelector('easysearch-workspace'))return;
  const value=urlOf(selectedPassage(e));if(value)show(value,{left:e.clientX,top:e.clientY,bottom:e.clientY});
 });
 document.addEventListener('contextmenu',e=>{
  if(e.defaultPrevented||e.shiftKey)return;
  const a=e.composedPath().find(el=>el.matches?.('a[href]'));
  const value=urlOf(a?.href||selectedPassage(e))||youtubeLink(location.href);
  const message=value?'':chatMessage(e,config);
  if(!value&&!message)return;
  e.preventDefault();show(value,{left:e.clientX,top:e.clientY,bottom:e.clientY},message,a?.textContent?.trim()||document.title);
 
 });
 document.addEventListener('copy',e=>{
  if(!e.isTrusted)return;
  const text=selectedPassage(e),video=youtubeLink(text);
  if(video)send('captureURL',{value:video}).catch(err=>console.error('EasySearch video:',err));
  else if(text&&chatMessage(e,config))send('chatClip',{text}).catch(err=>console.error('EasySearch copy:',err));
 });
 window.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0)return;
  const text=e.ctrlKey?chatMessage(e,config):'';
  if(text)send('chatClip',{text}).catch(err=>console.error('EasySearch copy:',err));
  else if(youtubeLink(location.href)){
   const button=e.target?.closest?.('button,[role=button]');
   if(/\bcopy\b/i.test(button?.getAttribute('aria-label')||button?.textContent||'')){
    const link=[...document.querySelectorAll('input[readonly],#share-url')].map(el=>youtubeLink(el.value)).find(Boolean);
    if(!link&&!e.ctrlKey)return;
    send('captureURL',{value:link||location.href}).catch(err=>console.error('EasySearch video:',err));
   }
  }
 },true);
 window.addEventListener('keydown',e=>{
  const key=e?.key;
  if(typeof key!=='string'||!key)return;
  if(key==='Escape'&&bubble){e.stopImmediatePropagation();dismiss();return}
  const chord=[e.ctrlKey&&'CTRL',e.altKey&&'ALT',e.shiftKey&&'SHIFT',e.metaKey&&'META',key.toUpperCase()].filter(Boolean).join('+');
  const kind=['llm','search'].find(k=>{
   const shortcut=config[k+'Key'];
   return typeof shortcut==='string'&&shortcut.toUpperCase()===chord;
  });
  const prompt=savedPrompts.find(p=>p?.shortcut===chord);
  if((!kind&&!prompt)||e.repeat||e.isComposing||document.activeElement?.localName==='easysearch-workspace')return;
  if(e.composedPath().some(el=>el.matches?.('textarea,input,select,[data-recording],[contenteditable]:not([contenteditable=false])')))return;
  if(prompt){
   e.preventDefault();e.stopImmediatePropagation();send('usePrompt',{id:prompt.id}).catch(err=>console.error(err));return;
  }
  const text=selectedPassage(e);
  e.preventDefault();e.stopImmediatePropagation();
  if(text&&kind==='llm')navigator.clipboard?.writeText?.(text).catch(()=>{});
  send('shortcut',{kind,text}).catch(err=>console.error('EasySearch shortcut:',err));
 },true);
}
installResearchActions();

// Read the visible message for a deliberate Ctrl+Copy gesture. The site's
// own Copy button still writes to the system clipboard.
function chatMessage(event,config){
 const builtIn=['chatgpt.com','claude.ai','gemini.google.com'];
 const configured=Array.isArray(config?.providers)&&config.providers.some(p=>{
  if(p?.kind!=='llm')return false;
  try{return new URL(p.url).origin===location.origin}catch{return false}
 });
 if(!builtIn.includes(location.hostname)&&!configured)return '';
 const target=event.composedPath().find(el=>el.matches?.('button,[role=button]'));
 const label=[target?.getAttribute('aria-label'),target?.title,target?.dataset?.testid,target?.textContent].filter(Boolean).join(' ');
 if(event.type==='click'&&!/\bcopy\b/i.test(label))return '';
 let node=event.target?.closest?.('[data-message-author-role],model-response,[data-is-streaming],[data-testid^="conversation-turn"],article');
 if(!node&&target){
  for(let parent=target.parentElement;parent&&parent!==document.body;parent=parent.parentElement){
   if(parent.querySelector('[data-message-author-role],model-response,[data-is-streaming],.prose')){node=parent;break}
  }
 }
 const content=node?.matches('[data-message-author-role],model-response,.prose')?node:node?.querySelector('[data-message-author-role],model-response,.prose');
 return (content?.innerText||'').trim();
}

// Capture destination chooser shared by web captures and the PDF reader.
function captureChoices(targets,append,host=document.body,refresh){
 if(!Array.isArray(targets?.topics)||!targets.topics.length)return null;
 const wrapper=document.createElement('div');wrapper.className='capture-destination';
 const select=document.createElement('select');select.setAttribute('aria-label','Note to append to');
 const button=document.createElement('button');button.type='button';
 function render(){
  select.replaceChildren();
  for(const topic of targets.topics){
   if(!topic?.id)continue;
   const option=document.createElement('option');option.value=topic.id;option.textContent=topic.path;select.append(option);
  }
  select.hidden=targets.topics.length<2;
  update();
 }
 const update=()=>{
  const topic=targets.topics.find(topic=>topic?.id===select.value);
  button.disabled=!topic;button.textContent=topic?'Append to “'+topic.title+'”':'No matching notes. Create a new note instead.';
 };
 select.onchange=update;wrapper.append(select,button);host.append(wrapper);render();
 const captureId=crypto.randomUUID();
 button.onclick=async()=>{
  button.disabled=true;
  try{await append({note:select.value,session:targets.session,captureId});button.textContent='Added'}
  catch(error){
   button.disabled=false;button.textContent=error.message;
   if(refresh&&/destination changed/i.test(error.message)){
    try{const fresh=await refresh();if(Array.isArray(fresh?.topics)){targets=fresh;render();(select.hidden?button:select).focus()}}catch{}
   }
  }
 };
 return wrapper;
}
