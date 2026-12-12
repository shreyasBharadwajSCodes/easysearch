(async()=>{
 const library=location.href.split(/[?#]/,1)[0]===chrome.runtime.getURL('library.html');
 const graphPage=library&&location.search==='?Graph';
 if(library&&!graphPage)return;
 async function request(op,args={}){
  const r=await chrome.runtime.sendMessage({op,...args});
  if(r?.error)throw Error(r.error);return r?.state;
 }
 let state=await request('state');if(!state)return;
 let processing='';
 const home=location.href===chrome.runtime.getURL('index.html');
 const reader=location.href.split('#')[0]===chrome.runtime.getURL('pdf.html');
 let collapsed=(await chrome.storage.local.get('sidebarCollapsed')).sidebarCollapsed===true;
 const host=document.createElement('easysearch-workspace');
 host.style.cssText='all:initial!important;position:fixed!important;inset:0 auto 0 0!important;width:var(--es-side)!important;height:100dvh!important;z-index:2147483647!important;display:block!important';
 document.documentElement.append(host);
 const layout=graphPage?null:fitResearchPage(host,home||reader,collapsed);
 if(graphPage){
  host.setAttribute('data-graph-sidebar','');
  host.style.setProperty('--es-side','0px');host.style.setProperty('--es-bar','42px');
 }
 let theme=state.theme;applyAppearance(host,theme);
 const stopTheme=watchAppearance(host,mode=>{theme=mode;const toggle=root.querySelector('.theme-toggle');if(toggle)toggle.textContent=themeNames[mode]});
 const root=host.attachShadow({mode:'closed'});
 root.innerHTML=`<style>
 *{box-sizing:border-box}aside{height:100%;overflow:auto;display:flex;flex-direction:column;background:var(--es-surface);color:var(--es-ink);border-right:1px solid var(--es-line);font:var(--es-size,15px)/1.45 var(--es-font,system-ui);text-align:left;color-scheme:inherit}header{padding:20px 16px;display:flex;align-items:center;gap:10px;font-size:20px;font-weight:650;letter-spacing:-.7px}header b{display:grid;place-items:center;background:var(--es-accent);color:var(--es-bg);width:30px;height:30px;border-radius:7px}section,nav{padding:13px;border-top:1px solid var(--es-line)}small{font:600 10px/1.5 monospace;text-transform:uppercase;letter-spacing:1.2px;color:var(--es-muted)}button,select,input{font:inherit;color:inherit}button{background:transparent;border:0;border-radius:5px;padding:6px 8px;cursor:pointer;text-align:left}button:hover,button:focus-visible{background:var(--es-raised)}button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--es-accent)}.on{background:var(--es-tint);color:var(--es-ink)}select,input{min-width:0;background:var(--es-raised);border:1px solid var(--es-line);border-radius:4px;padding:6px}.row{display:flex;align-items:center;gap:4px;margin-top:7px}.row select,.row input{flex:1}.views,.sites{display:flex;flex-wrap:wrap;gap:2px}.views button,.sites button{font-size:12px}.sites button{max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.view{flex:1}.node{display:block;width:100%;overflow-wrap:anywhere}.kids{border-left:1px solid var(--es-c2);margin-left:9px;padding-left:8px}.arrow{color:var(--es-c5)}.entry{padding:10px 0;border-bottom:1px solid var(--es-line);overflow-wrap:anywhere;white-space:pre-wrap}.entry button{font-size:12px;color:var(--es-accent)}.muted,footer{color:var(--es-muted);font-size:12px}footer{padding:12px}#msg{color:var(--es-c7);padding:0 13px}.pop{position:fixed;z-index:10;padding:4px;background:var(--es-raised);border:1px solid var(--es-accent);border-radius:6px;color:var(--es-ink);font:13px system-ui;display:flex}.pop[hidden],[hidden]{display:none!important}
 .sites{position:fixed;left:var(--es-side);right:0;top:0;height:42px;align-items:center;flex-wrap:nowrap;overflow-x:auto;gap:3px;background:var(--es-surface);border-bottom:1px solid var(--es-line);padding:0 8px;font:var(--es-size,15px) var(--es-font,system-ui);color:var(--es-ink)}.sites button{flex:0 0 auto;max-width:165px;padding:7px 11px}.sites .on{background:var(--es-tint);box-shadow:inset 0 -2px var(--es-accent);color:var(--es-ink)}
 .chooser{position:fixed;top:44px;right:12px;padding:10px;background:var(--es-surface);border:1px solid var(--es-line);border-radius:6px;font:var(--es-size,15px) var(--es-font,system-ui);color:var(--es-ink);z-index:20}.chooser button{display:block;width:100%}.sites .plus{position:sticky;right:0;background:var(--es-tint)}
 .theme-toggle{margin-left:auto;font-size:12px}.sites .live-tab{display:inline-flex;align-items:center;border:1px solid var(--es-line);border-top:2px solid var(--mark);border-radius:7px;background:var(--es-surface);flex:none}.sites .current{background:var(--es-tint)}.sites .close-tab{padding:5px;color:var(--es-muted)}.close-tab:hover{color:var(--es-c7)}.chooser{border-radius:10px;box-shadow:0 12px 35px #0003}
 .sites .sidebar-toggle{display:block;flex:none;position:sticky;left:0;z-index:1;background:var(--es-surface)} :host([data-collapsed]) aside{display:none}aside{overscroll-behavior:contain}.row>*{min-width:0}.pop{max-width:calc(100vw - 8px);flex-wrap:wrap}
 @media(max-width:800px){aside{display:none}aside.expanded,:host([data-collapsed]) aside.expanded{position:fixed;display:flex;top:var(--es-bar);left:0;width:min(312px,100vw);height:calc(100dvh - var(--es-bar));box-shadow:8px 12px 36px #0003}.sites .sidebar-toggle{display:block;position:sticky;left:0;background:var(--es-surface);z-index:1}}
 .icon-action{display:inline-grid;place-items:center;padding:6px}
 .sidebar-editor{color:var(--es-ink);background:var(--es-surface);border:2px solid var(--es-ink);border-radius:8px;width:min(420px,92vw);font:14px system-ui}.sidebar-editor::backdrop{background:#0007}.sidebar-editor label{display:grid;gap:4px;margin:10px 0}.sidebar-editor textarea{min-height:110px;background:var(--es-raised);color:inherit;font:inherit}
 @media(min-width:801px){:host([data-collapsed]) aside{display:flex;position:fixed;top:var(--es-bar);left:0;width:min(312px,82vw);height:calc(100dvh - var(--es-bar));transform:translateX(-103%);visibility:hidden;pointer-events:none;box-shadow:8px 10px 24px #0003}:host([data-collapsed]) aside.peek{transform:translateX(0);visibility:visible;pointer-events:auto}}
 @media(prefers-reduced-motion:no-preference){aside{transition:transform .2s ease,visibility .2s}button{transition:background-color .16s ease,color .16s ease}}
 .topic-menu{z-index:30;display:grid;background:var(--es-surface);color:var(--es-ink);border:2px solid var(--es-ink);border-radius:6px;padding:4px;font:13px system-ui;box-shadow:var(--es-sketch)}
 .topic-menu button{display:flex;align-items:center;gap:8px}.node[data-drop=before]{box-shadow:inset 0 3px var(--es-accent)}.node[data-drop=after]{box-shadow:inset 0 -3px var(--es-accent)}.node[data-drop=inside]{outline:2px solid var(--es-accent);outline-offset:-2px}.node[draggable=true]{cursor:grab}
 .sidebar-editor fieldset{min-width:0;border:1px solid var(--es-line)}.sidebar-editor input{max-width:100%}
 :host button:focus-visible,:host input:focus-visible,:host select:focus-visible{outline:2px solid var(--es-accent);outline-offset:2px}.capture-destination{display:flex;gap:4px;flex-wrap:wrap}.topic-row{display:flex;align-items:center}.topic-row .node{flex:1;min-width:0}.history-entry[hidden]{display:none}.history-title{display:flex;align-items:center;justify-content:space-between}.pdf-capture{margin:6px 13px;padding:7px 10px;background:var(--es-raised);color:var(--es-ink)}
 .strip{position:fixed;top:0;left:var(--es-side);right:0;height:var(--es-bar);display:flex;align-items:center;background:var(--es-surface);color:var(--es-ink);font:13px system-ui;border-bottom:1px solid var(--es-line)}
 .strip .sites{position:static;flex:1;min-width:0;height:100%;border:0}.strip>.sidebar-toggle,header .collapse-sidebar{border:1px solid var(--es-line);background:var(--es-raised);color:var(--es-ink);font:600 13px system-ui;white-space:nowrap}.strip>.sidebar-toggle{flex:none;margin:0 4px;padding:6px 10px}
 aside header{position:sticky;top:0;z-index:2;background:var(--es-surface);flex-wrap:wrap;gap:6px;padding:12px}.collapse-sidebar{flex:0 0 100%;text-align:center}
 ${mangaControls}
 aside header{border-bottom:1px solid var(--es-line)}.sites .live-tab{border-radius:3px 7px 2px 4px}.sites .current{box-shadow:inset 0 -2px var(--es-accent)}
 .prompt-fallback{position:fixed;top:48px;right:10px;max-width:min(380px,94vw);padding:10px;background:var(--es-surface);border:1px solid var(--es-line);color:var(--es-ink);border-radius:6px;font:var(--es-size,15px) var(--es-font,system-ui);z-index:30}.prompt-fallback button{margin-left:4px}
 :host([data-graph-sidebar]) .strip{display:none}
 :host([data-graph-sidebar]) aside{display:none}
 :host([data-graph-sidebar]) aside.expanded{display:flex;position:fixed;top:0;left:0;width:min(312px,92vw);height:100dvh;visibility:visible;pointer-events:auto;transform:none;box-shadow:8px 12px 32px #0004}
 </style><div class="chooser" hidden></div><div class="strip"><button type="button" class="sidebar-toggle" data-action="sidebar" aria-controls="research-pane" aria-expanded="false" title="Show or pin sidebar" aria-label="Show or pin sidebar">☰</button><nav class="sites" aria-label="Workspace subtabs"></nav></div><aside id="research-pane"><header><b data-search-logo></b>EasySearch<button data-action="theme" class="theme-toggle"></button><button data-action="help" title="Keyboard shortcuts" aria-label="Keyboard shortcuts">?</button><button type="button" class="collapse-sidebar" data-action="sidebar" aria-controls="research-pane" aria-expanded="true" title="Collapse sidebar" aria-label="Collapse sidebar">‹</button></header><section><small>Research session</small><div class="row"><select aria-label="Research session"></select><button data-action="new" title="New session">＋</button><button data-action="renameSession" title="Rename session" aria-label="Rename session"></button><button data-action="deleteSession" title="Delete current session" aria-label="Delete current session"></button></div><form class="row" hidden><input aria-label="New session name" placeholder="Session name" required><button type="submit">Create</button><button type="button" data-action="cancelSession" title="Cancel" aria-label="Cancel">×</button></form></section><nav class="views"></nav><button class="pdf-capture" data-action="captureCurrent">PDF capture</button><section class="view"></section><div id="undo-area"></div><output id="msg"></output><footer>● Saved on this device</footer></aside><div class="pop" hidden><button data-action="treeClip">Add to learning tree</button><button data-action="contextClip">Save to saved items</button></div>`;
 drawSearchLogo(root);if(home)drawSearchLogo();
 root.querySelector('.sidebar-toggle').innerHTML=uiIcon('sidebar');
 root.querySelector('.collapse-sidebar').innerHTML=uiIcon('sidebar');
 root.querySelector('[data-action=renameSession]').innerHTML=uiIcon('edit');
 root.querySelector('[data-action=deleteSession]').innerHTML=uiIcon('trash');
 const $=q=>root.querySelector(q),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const button=(action,label,id='',cls='')=>'<button class="'+cls+'" data-action="'+action+'" data-id="'+esc(id)+'">'+esc(label)+'</button>';
 function refresh(next){
  if(next){state=next;draw();return}
  state=null;host.remove();layout?.release();stopTheme();
 }
 function draw(){
  const {s,sessions}=state;
  const pending=s.prompts?.[state.current];
  if(pending&&pending.origin===location.origin&&processing!==pending.id){processing=pending.id;deliver(pending).catch(error)}
  $('select').innerHTML=sessions.map(x=>'<option value="'+x.id+'" '+(x.id===s.id?'selected':'')+'>'+esc(x.name)+'</option>').join('');

  host.toggleAttribute('data-collapsed',collapsed);
  const compact=matchMedia('(max-width:800px)').matches;
  const paneVisible=graphPage||compact?root.querySelector('aside').classList.contains('expanded'):!collapsed;
  $('.sites').innerHTML=tabMarkup(state,esc,'action');
  $('.sidebar-toggle').hidden=paneVisible;
  $('.collapse-sidebar').setAttribute('aria-expanded',String(paneVisible));
  graphToggle?.setAttribute('aria-expanded',String(paneVisible));
  $('[data-action=theme]').textContent=themeNames[theme];
  $('.sites').insertAdjacentHTML('beforeend',button('newTab','＋ Tab','','plus'));
  $('.chooser').innerHTML='<small>Open tabs</small>'+state.tabs.map(p=>button('focusTab',p.title||p.id,String(p.tabId))).join('')+'<small>New tab</small>'+button('openHome','Home')+state.config.providers.map(p=>button('instance','Open new '+p.name,p.id)).join('')+button('openPDF','Open PDF…')+button('view','Register tabs…','Settings');
  const engine=state.config.providers.find(p=>p.id===state.config.search);
  if(home){
   document.querySelector('#search input').placeholder='Search '+engine.name+'…';
   document.querySelector('#search input').setAttribute('aria-label','Search with '+engine.name);
   document.querySelector('#continue-note').hidden=!s.nodes.some(n=>n.text||n.html||n.media?.length||n.pictures?.length);
   document.querySelector('#continue-note').onclick=()=>act('openGraph',s.topic).catch(error);
   document.querySelector('#chat').textContent=state.config.providers.find(p=>p.id===state.config.llm).name;
  }
  $('.views').innerHTML=['Topics','History','Context','Graph','Prompts','Settings'].map(x=>button('view',x==='Context'?'Saved items':x==='Prompts'?'Choose prompt…':x,x,s.view===x?'on':'')).join('');
  const v=$('.view'),current=s.nodes.find(x=>x.id===s.topic);
  $('.strip').setAttribute('aria-label','Workspace · '+s.name);
  $('.pdf-capture').title=current?'Save to '+current.title:'PDF capture';
  function tree(parent){
   return s.nodes.filter(n=>n.parent===parent).map(n=>{
    const row=button('topic',n.title,n.id,'node '+(s.topic===n.id?'on':''));
    return '<div class="topic-row">'+(parent?row.replace('<button ','<button draggable="true" '):row)+
     iconButton('topicMenu','Topic actions',esc(n.id),'more','action')+'</div><div class="kids">'+tree(n.id)+'</div>';
   }).join('');
  }

  if(s.view==='Topics')v.innerHTML='<small>Session topics</small>'+tree(null)+(current?.text?'<div class="entry">'+esc(current.text)+'<br>'+(current.url?button('source',youtubeLink(current.url)?'▶ YouTube':current.source,current.url)+button('saveURL','Add URL to clipboard',current.url):'')+'</div>':'')+button('view','Edit graph ↗','Graph');
  if(s.view==='History'){v.innerHTML='<div class="history-title"><small>Session history</small>'+(s.history.length?iconButton('clearHistory','Clear session history','','trash','action'):'')+'</div>'+
   '<div class="row"><input id="history-filter" type="search" aria-label="Filter history" placeholder="Filter history"><button data-action="clearHistoryFilter" title="Clear filter">×</button></div>'+
   s.history.map((x,i)=>'<div class="entry history-entry" data-search="'+esc((x.title+' '+x.url).toLowerCase())+'">'+button('history',x.title,String(i))+'<br><small>'+esc(new URL(x.url).hostname)+'</small> '+iconButton('historyMenu','History actions',String(i),'more','action')+'</div>').join('')+
   '<p id="history-empty"></p>';
   const field=$('#history-filter');field.value=historyQuery;field.oninput=()=>{historyQuery=field.value;filterHistory()};filterHistory();
  }
  const undoArea=root.querySelector('#undo-area');
  renderUndo(undoArea,s.undo,()=>act('undo').catch(error));
  if(s.appendUndo?.until>Date.now()){
   const undo=document.createElement('button');undo.textContent='Undo append';undo.onclick=()=>act('undoAppend').catch(error);
   undoArea.append(undo);setTimeout(()=>undo.remove(),s.appendUndo.until-Date.now());
  }
 }
 function filterHistory(){
  const query=historyQuery.trim().toLowerCase();let matches=0;
  for(const row of root.querySelectorAll('.history-entry')){row.hidden=!row.dataset.search.includes(query);if(!row.hidden)matches++}
  const empty=$('#history-empty');if(empty)empty.textContent=matches?'':state.s.history.length?'No matching pages.':'No visits yet.';
 }
 async function deliver(prompt){
  for(let attempt=0;attempt<12;attempt++){
   if(state.s.prompts?.[state.current]?.id!==prompt.id)return;
   const field=[...document.querySelectorAll('textarea,[contenteditable=true]')].find(el=>el.getClientRects().length&&!el.disabled&&!el.readOnly);
   if(field){
    if((field.value??field.textContent).trim())break;
    field.focus();
    if(field.isContentEditable){if(!document.execCommand('insertText',false,prompt.text))break}
    else{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(field,prompt.text);field.dispatchEvent(new Event('input',{bubbles:true}))}
    await request('promptDone',{id:prompt.id});$('#msg').textContent='Prompt inserted for review.';return;
   }
   await new Promise(r=>setTimeout(r,250));
  }
  root.querySelector('.prompt-fallback')?.remove();
  const message=document.createElement('div');message.className='prompt-fallback';message.setAttribute('role','status');root.append(message);
  const close=document.createElement('button');close.type='button';close.textContent='×';close.title='Dismiss prompt';close.onclick=()=>message.remove();
  const copy=document.createElement('button');copy.type='button';copy.textContent='Copy prompt';
  copy.onclick=async()=>{
   try{await navigator.clipboard.writeText(prompt.text);copy.textContent='Copied'}
   catch(error){errorMessage.textContent=error.message}
  };
  const errorMessage=document.createElement('span');
  message.append(document.createTextNode('Paste into the assistant when ready. '),copy,close,errorMessage);
  // Keep the exact text available in this tab even after acknowledging delivery.
  await request('promptDone',{id:prompt.id});
 }
 function pngBlob(data){
  const bytes=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0));
  return new Blob([bytes],{type:'image/png'});
 }
 let pickedImage,selectedMedia=[],selectedFragment;
 async function pixels(img){
  if(img.href)return (await request('pixels',{src:img.href})).pixels;
  const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
  try{canvas.getContext('2d').drawImage(img,0,0);const data=canvas.toDataURL('image/png');if(data.startsWith('data:image/png;'))return data}catch{}
  return (await request('pixels',{src:img.currentSrc||img.src})).pixels;
 }
 async function systemCopy(data){
  if(!navigator.clipboard?.write)throw Error('System image copying requires HTTPS. Save the image to Clipboard and copy it from Home.');
  await navigator.clipboard.write([new ClipboardItem({'image/png':Promise.resolve(data).then(pngBlob)})]);
 }
 async function update(op,args){refresh(await request(op,args))}
 function error(e){$('#msg').textContent=e.message}
 let selected='',historyQuery='';
 const form=$('section form');
 async function act(a,id){
  const s=state.s;
  if(a==='help'){showKeyboardHelp(state.config,root);return}
  if(a==='clearHistoryFilter'){historyQuery='';$('#history-filter').value='';filterHistory();$('#history-filter').focus();return}
  if(a==='historyMenu'){
   const record=s.history[Number(id)],trigger=root.querySelector('[data-action=historyMenu][data-id="'+id+'"]');
   closeTopicMenu?.();
   closeTopicMenu=showActionsMenu(root,{preventDefault(){},clientX:0,clientY:0},trigger,
    [['Open page','source','open'],['Save link','copy','save'],['Remove entry','trash','remove']],action=>{
     const result=action==='open'?act('history',id):action==='save'?act('saveURL',record.url):act('deleteHistory',id);
     result.catch(error);
    },()=>{closeTopicMenu=null});
   return;
  }
  if(a==='topicMenu'){
   const row=root.querySelector('button.node[data-id="'+CSS.escape(id)+'"]');
   if(row)row.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
   return;
  }
  if(a==='openGraph'){if(graphPage)setGraphSidebar(false);return update('library',{page:'Graph',topic:id})}
  if(a==='undoAppend')return update('undoAppend',{id:id||undefined});
  if(a==='undo')return update('undo');
  if(a==='clearHistory'||a==='deleteHistory')return update('deleteHistory',{all:a==='clearHistory',index:Number(id),url:s.history[Number(id)]?.url});
  if(a==='saveURL'){await update('captureURL',{value:id});$('#msg').textContent='URL saved to clipboard';return}
  if(a==='sidebar'){
   if(graphPage){setGraphSidebar(false,true);return}
   const wasOpen=$('.sidebar-toggle').hidden;
   if(matchMedia('(max-width:800px)').matches){root.querySelector('aside').classList.toggle('expanded');draw()}
   else{root.querySelector('aside').classList.remove('peek');collapsed=!collapsed;layout?.setCollapsed(collapsed);draw();await chrome.storage.local.set({sidebarCollapsed:collapsed})}
   (wasOpen?$('.sidebar-toggle'):$('.collapse-sidebar')).focus({preventScroll:true});return;
  }
  if(a==='captureCurrent'){
   if(reader){root.querySelector('aside').classList.remove('expanded');draw();(document.querySelector('#modes:not([hidden]) select')||document.querySelector('#webPDF input'))?.focus();return}
   const embedded=document.querySelector('embed[type="application/pdf"][src],object[type="application/pdf"][data],iframe[src*=".pdf" i]');
   const candidate=embedded?.src||embedded?.data;
   const src=candidate&&/^https?:/.test(candidate)?candidate:document.contentType==='application/pdf'||/\.pdf$/i.test(location.pathname)?location.href:'';
   return update('openPDF',{src});
  }
  if(a==='provider')return update('go',{provider:id});
  if(a==='theme')return update('theme',{value:nextTheme(theme)});
  if(a==='focusTab'||a==='closeTab'){$('.chooser').hidden=true;return update(a,{tabId:Number(id)})}
  if(a==='deleteSession'){
   if(confirm('Delete “'+state.s.name+'” including its topics, history and saved context?'))await update('deleteSession',{id:state.s.id});
   return;
  }
  if(a==='openPDF'){$('.chooser').hidden=true;return update('openPDF',{})}
  if(a==='newTab'){const menu=$('.chooser');menu.hidden=!menu.hidden;if(!menu.hidden)placeMenu(menu,$('.plus').getBoundingClientRect());return}
  if(a==='openHome'){$('.chooser').hidden=true;return update('openHome')}
  if(a==='instance'){$('.chooser').hidden=true;return update('newTab',{base:id})}
  if(a==='view'&&['Context','Graph','Prompts','Settings'].includes(id)){$('.chooser').hidden=true;return update('library',{page:id})}
  if(a==='view')return update('view',{view:id});
  if(a==='topic')return update('topic',{id});
  if(a==='removeTopic'&&confirm('Delete this branch?'))return update('treeEdit',{action:'delete',id});
  if(a==='new'||a==='renameSession'){
   const rename=a==='renameSession',input=form.querySelector('input');
   form.dataset.session=rename?s.id:'';input.value=rename?s.name:'';
   form.querySelector('[type=submit]').textContent=rename?'Save':'Create';
   form.hidden=false;input.focus();input.select();return;
  }
  if(a==='cancelSession'){form.hidden=true;return}
  if(a==='history'){const x=s.history[Number(id)];return update('go',{provider:x.provider,url:x.url})}
  if(a==='source'&&id)return update('link',{title:new URL(id).hostname,url:id});
  if(a==='mediaTree'||(a==='treeClip'&&selectedMedia.length)){
   const media=a==='mediaTree'?[pickedImage]:selectedMedia;
   const text=a==='mediaTree'?'':selected,parent=s.topic;
   $('.pop').hidden=true;
   const {html,attachments}=await composeCapture(a==='mediaTree'?null:selectedFragment,media);
   await update('captureMedia',{text,parent,html,attachments});$('#msg').textContent='Added to learning tree';return;
  }
  if(a==='saveVideo'){await update('video',{src:pickedImage.currentSrc||pickedImage.href,label:pickedImage.title||pickedImage.textContent.trim()||document.title});$('.pop').hidden=true;$('#msg').textContent='Video saved to Saved items';return}
  if(a==='saveImage'||a==='copyImage'){
   const img=pickedImage;$('.pop').hidden=true;if(!img)return;
   if(a==='copyImage')await systemCopy(pixels(img));
   else await update('saveImage',{pixels:await pixels(img),label:img.alt||img.title||'Image'});
   $('#msg').textContent=a==='copyImage'?'Image copied':'Image saved to Saved items';return;
  }
  if(a==='treeClip'||a==='contextClip'){const text=selected;$('.pop').hidden=true;await update('capture',{target:a==='treeClip'?'Tree':'Context',text,html:selectedFragment?cleanNote(selectedFragment.innerHTML):undefined});$('#msg').textContent=a==='treeClip'?'Added to learning tree':'Saved to Saved items';}
 }
 function addSubtopicInSidebar(id){
  if(!state.s.nodes.some(n=>n.id===id))return;
  const dialog=document.createElement('dialog');dialog.className='sidebar-editor';
  dialog.innerHTML='<form><label>Title<input name="title" required></label><label>Notes<textarea name="text"></textarea></label>'+topicAttachmentFields+'<button type="button" class="cancel">Cancel</button><button aria-label="Save topic" title="Save topic">✓</button><p role="alert"></p></form>';
  root.append(dialog);const form=dialog.querySelector('form');
  dialog.onclose=()=>{dialog.remove();if(!pane.matches(':hover'))leavePreview()};form.querySelector('.cancel').onclick=()=>dialog.close();
  form.onsubmit=async event=>{
   event.preventDefault();
   try{await update('treeEdit',{action:'add',id,title:form.elements.title.value,text:form.elements.text.value,...await readTopicAttachments(form)});dialog.close()}
   catch(err){form.querySelector('[role=alert]').textContent=err.message}
  };
  dialog.showModal();
 }
 const pane=root.querySelector('aside'),handle=root.querySelector('.sidebar-toggle');
 let graphToggle;
 function setGraphSidebar(open,focus=false){
  if(!state)return;
  pane.classList.toggle('expanded',open);draw();
  if(focus)(open?root.querySelector('.collapse-sidebar'):graphToggle)?.focus({preventScroll:true});
 }
 if(graphPage){
  const brand=document.querySelector('header .es-brand');
  if(brand){
   graphToggle=document.createElement('button');graphToggle.type='button';graphToggle.className='es-brand graph-sidebar-toggle';
   graphToggle.append(...brand.childNodes);graphToggle.title='Toggle research sidebar';
   graphToggle.setAttribute('aria-expanded','false');
   brand.replaceWith(graphToggle);drawSearchLogo(graphToggle);
   graphToggle.onclick=()=>setGraphSidebar(!pane.classList.contains('expanded'),true);
  }
 }
 let hidePeek;
 const peekPane=e=>{clearTimeout(hidePeek);if(collapsed&&e.pointerType==='mouse'&&matchMedia('(min-width:801px)').matches){pane.classList.add('peek');handle.setAttribute('aria-expanded','true')}};
 function leavePreview(){
  clearTimeout(hidePeek);
  hidePeek=setTimeout(()=>{if(root.querySelector('dialog[open],.topic-menu')||dragged)return;pane.classList.remove('peek');handle.setAttribute('aria-expanded','false')},180);
 }
 handle.addEventListener('pointerenter',peekPane);handle.addEventListener('pointerleave',leavePreview);
 pane.addEventListener('pointerenter',peekPane);pane.addEventListener('pointerleave',leavePreview);
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||root.querySelector('dialog[open], .topic-menu'))return;
  if(graphPage&&pane.classList.contains('expanded')){e.preventDefault();setGraphSidebar(false,true);return}
  pane.classList.remove('peek');handle.setAttribute('aria-expanded','false');
 });
 document.addEventListener('pointerdown',e=>{if(state&&!e.composedPath().includes(host)&&!e.composedPath().includes(graphToggle)){$('.chooser').hidden=true;if(root.querySelector('aside').classList.contains('expanded')){root.querySelector('aside').classList.remove('expanded');draw()}}},true);
 root.addEventListener('pointerdown',e=>{if(!e.target.closest('.chooser,.plus'))$('.chooser').hidden=true});
 let closeTopicMenu,dragged,dropRow;
 function clearDrop(){
  dropRow?.removeAttribute('data-drop');dropRow=null;
 }
 root.addEventListener('dragstart',e=>{
  const row=e.target.closest('button.node[draggable=true]');if(!row)return;
  dragged=row.dataset.id;clearTimeout(queuedTopic);closeTopicMenu?.();
  e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',dragged);
 });
 function dropTarget(e){
  const row=e.target.closest('button.node');if(!row||!dragged||!state)return;
  const nodes=state.s.nodes,target=nodes.find(n=>n.id===row.dataset.id);
  if(!target||target.id===dragged)return;
  for(let ancestor=target;ancestor;ancestor=nodes.find(n=>n.id===ancestor.parent)){
   if(ancestor.id===dragged)return;
  }
  const rect=row.getBoundingClientRect(),fraction=(e.clientY-rect.top)/rect.height;
  const zone=!target.parent||fraction>=.28&&fraction<=.72?'inside':fraction<.28?'before':'after';
  const parent=zone==='inside'?target.id:target.parent;
  const siblings=nodes.filter(n=>n.parent===parent&&n.id!==dragged);
  const before=zone==='before'?target.id:zone==='after'?siblings[siblings.indexOf(target)+1]?.id:null;
  return {row,zone,parent,before};
 }
 root.addEventListener('dragover',e=>{
  const target=dropTarget(e);
  clearDrop();if(!target)return;
  e.preventDefault();e.dataTransfer.dropEffect='move';
  dropRow=target.row;dropRow.dataset.drop=target.zone;
 });
 root.addEventListener('dragleave',e=>{if(e.target===dropRow)clearDrop()});
 root.addEventListener('drop',e=>{
  const target=dropTarget(e),id=dragged;
  clearDrop();dragged=null;if(!target)return;
  e.preventDefault();update('moveNode',{id,parent:target.parent,before:target.before}).catch(error);
 });
 root.addEventListener('dragend',()=>{clearDrop();dragged=null;if(!pane.matches(':hover'))leavePreview()});
 root.addEventListener('contextmenu',e=>{
  const row=e.target.closest('button.node');
  if(row){
   const topic=state.s.nodes.find(n=>n.id===row.dataset.id);if(!topic)return;
   clearTimeout(queuedTopic);closeTopicMenu?.();
   closeTopicMenu=showTopicMenu(root,e,row,topic,(action,n)=>{
    if(action==='graph'||action==='edit')act('openGraph',n.id).catch(error);
    if(action==='source')act('source',n.url).catch(error);
    if(action==='add')addSubtopicInSidebar(n.id);
    if(action==='delete')act('removeTopic',n.id).catch(error);
   },()=>{closeTopicMenu=null;if(!pane.matches(':hover'))leavePreview()},true);
   return;
  }
  const b=e.target.closest('[data-action=focusTab]');if(!b)return;
  const t=state.tabs.find(x=>x.tabId===Number(b.dataset.id));if(!t||!state.s.urls[t.id])return;
  e.preventDefault();const name=prompt('Tab name (leave blank for automatic naming)',state.s.tabNames?.[t.id]||'');
  if(name!==null)update('renameTab',{id:t.id,name}).catch(error);
 });
 let queuedTopic;
 root.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');if(!b)return;
  clearTimeout(queuedTopic);
  if(b.dataset.action==='topic'&&e.detail>0){
   if(e.detail===1)queuedTopic=setTimeout(()=>{if(state&&b.isConnected)act('topic',b.dataset.id).catch(error)},500);
   return;
  }
  act(b.dataset.action,b.dataset.id).catch(error);
 });
 root.addEventListener('dblclick',e=>{
  const topic=e.target.closest('[data-action=topic]');if(!topic)return;
  clearTimeout(queuedTopic);act('openGraph',topic.dataset.id).catch(error);
 });

 $('select').onchange=e=>{form.hidden=true;update('session',{id:e.target.value}).catch(error)};
 form.onsubmit=async e=>{
  e.preventDefault();
  const input=form.querySelector('input'),name=input.value.trim(),id=form.dataset.session,submit=form.querySelector('[type=submit]');
  if(!name)return;
  submit.disabled=true;
  try{await update(id?'renameSession':'session',{id,name});input.value='';form.hidden=true}
  catch(err){error(err)}finally{submit.disabled=false}
 };
 function search(form){form.onsubmit=e=>{e.preventDefault();const query=form.querySelector('input').value.trim();const base=state.s.links?.find(x=>x.id===state.current)?.base;const provider=base===state.config.search?state.current:state.config.search;if(query)update('go',{provider,query}).catch(error)}}
 if(home){document.querySelector('#pdf').onclick=()=>act('openPDF').catch(error);search(document.querySelector('#search'));document.querySelector('#chat').onclick=()=>act('provider',state.config.llm).catch(error)}
 function mediaKind(el){
  if(['img','video','audio'].includes(el?.localName))return el.localName;
  if(el?.localName!=='a')return '';
  const name=(el.download||el.pathname||'').toLowerCase();
  if(youtubeLink(el.href))return 'video';
  if(el.type?.startsWith('audio/')||/\.(mp3|ogg|wav|m4a|flac)$/.test(name))return 'audio';
  if(el.type?.startsWith('video/')||/\.(mp4|webm|ogv|mov|m4v)$/.test(name))return 'video';
  if(el.type?.startsWith('image/')||/\.(png|jpe?g|webp|gif|avif|bmp|svg)$/.test(name))return 'img';
  return '';
 }
 async function captureAttachments(media){
  return Promise.all(media.map(async el=>{
    const kind=mediaKind(el),caption=el.alt||el.title||el.getAttribute('aria-label')||el.textContent?.trim()||({img:'Image',video:'Video',audio:'Audio'})[kind];
    const src=el.currentSrc||el.src||el.href||'';
    if(kind==='img'){
     try{return {kind,caption,pixels:await pixels(el)}}catch{return {kind,caption,src}}
    }
    const watch=youtubeLink(src)||youtubeLink(location.href);
    return {kind,caption,src:watch||(/^https?:/.test(src)?src:location.href),open:!watch&&!/^https?:/.test(src)};
   }));
 }
 async function composeCapture(fragment,media){
  const attachments=await captureAttachments(media);
  if(!fragment)return {attachments};
  const copy=fragment.cloneNode(true);
  const nodes=[...copy.querySelectorAll('img,video,audio')];
  for(const el of nodes){
   const source=el.getAttribute('src')||el.querySelector('source')?.getAttribute('src');
   let resolved='';try{if(source)resolved=new URL(source,location.href).href}catch{}
   const index=media.findIndex(item=>(item.currentSrc||item.src||item.href)===resolved||item.getAttribute('src')===source&&source);
   const item=attachments[index];if(!item)continue;
   if(item.kind==='img'){el.src=item.pixels||item.src}
   else{const link=document.createElement('a');link.href=item.src;link.textContent=item.caption;el.replaceWith(link)}
  }
  for(const link of copy.querySelectorAll('a[href]')){
   try{link.href=new URL(link.getAttribute('href'),location.href).href}catch{link.removeAttribute('href')}
  }
  return {html:cleanNote(copy.innerHTML),attachments:[]};
 }
 async function offerAppend(pop,text,media,fragment=null){
  const revision=pop.dataset.capture=crypto.randomUUID();
  const targets=await request('captureTargets');
  if(pop.hidden||pop.dataset.capture!==revision)return;
  captureChoices(targets,async destination=>{
   const {html,attachments}=await composeCapture(fragment,media);
   await update('appendCapture',{...destination,text,html,attachments,label:document.title});
   pop.hidden=true;
   const area=$('#msg');area.replaceChildren('Added to '+targets.topics.find(t=>t.id===destination.note).title+' ');
   const view=document.createElement('button');view.textContent='View';view.onclick=()=>act('openGraph',destination.note).catch(error);
   const undo=document.createElement('button');undo.textContent='Undo';undo.onclick=()=>act('undoAppend',destination.captureId).then(()=>{area.textContent='Append undone'},error);
   area.append(view,undo);setTimeout(()=>undo.remove(),12000);
  },pop,()=>request('captureTargets'));
 }
 function imageMenu(e,img){
  pickedImage=img;const pop=$('.pop');pop.innerHTML=button('mediaTree','Create note')+(mediaKind(img)==='img'?button('saveImage','Save image to clipboard')+button('copyImage','Copy image'):mediaKind(img)==='video'?button('saveVideo','Save video to clipboard'):'');pop.hidden=false;
  pop.style.left=Math.max(4,Math.min(e.clientX,innerWidth-pop.offsetWidth-4))+'px';
  pop.style.top=Math.max(4,Math.min(e.clientY+4,innerHeight-pop.offsetHeight-4))+'px';
  offerAppend(pop,'',[img]).catch(error);
 }
 document.addEventListener('dragend',e=>{
  if(!state||e.composedPath().includes(host))return;
  const media=e.composedPath().find(el=>mediaKind(el));
  if(media)imageMenu(e,media);
 });
 document.addEventListener('contextmenu',e=>{if(!state)return;const img=e.composedPath().find(el=>mediaKind(el));if(img&&!e.shiftKey){e.preventDefault();imageMenu(e,img)}},true);
 window.addEventListener('keydown',e=>{if(!state)return;
  if(e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&['Digit1','Digit2'].includes(e.code)){
   e.preventDefault();act('provider',state.config[e.code==='Digit1'?'search':'llm']).catch(error);
  }
 },true);
 function offer(){
  const sel=getSelection(),pop=$('.pop');selected=sel?.toString().trim()||'';
  selectedMedia=[];
  if(!sel?.rangeCount||sel.isCollapsed){pop.hidden=true;return false}
  const range=sel.getRangeAt(0),container=range.commonAncestorContainer;
  selectedFragment=document.createElement('div');selectedFragment.append(range.cloneContents());
  const boundary=container.nodeType===1?container:container.parentElement;
  selectedMedia=[...boundary.querySelectorAll('img,video,audio,a[href]')].filter(el=>
   mediaKind(el)&&range.intersectsNode(el)&&!(el.localName==='a'&&el.querySelector('img,video,audio')));
  if(!selected&&!selectedMedia.length){pop.hidden=true;return false}
  pop.innerHTML=button('treeClip','Create note')+(selected?button('contextClip','Save to saved items'):'');
  const rect=range.getBoundingClientRect();pop.hidden=false;
  pop.style.left=Math.max(4,Math.min(rect.left,innerWidth-pop.offsetWidth-4))+'px';
  pop.style.top=Math.max(4,Math.min(rect.bottom+5,innerHeight-pop.offsetHeight-4))+'px';offerAppend(pop,selected,[...selectedMedia],selectedFragment).catch(error);return true;
 }
 root.addEventListener('keydown',e=>{
  if(e.key==='F2'&&e.target.matches('button.node')){e.preventDefault();act('openGraph',e.target.dataset.id).catch(error)}
  if(e.key==='?'&&!e.target.matches('input,textarea,select,[contenteditable]')){e.preventDefault();act('help').catch(error)}
  if(e.key==='/'&&!e.target.matches('input,textarea,select,[contenteditable]')){const field=$('#history-filter');if(field){e.preventDefault();field.focus()}}
 });
 document.addEventListener('visibilitychange',()=>{if(state&&!document.hidden)request('state').then(refresh).catch(error)});
 document.addEventListener('pointerup',e=>{if(!state)return;if(e.composedPath().includes(host))return;if(e.target.closest('input,textarea,[contenteditable=true]')){$('.pop').hidden=true;return}if(!offer()&&['img','video','audio'].includes(e.target.localName))imageMenu(e,e.target)});
 document.addEventListener('keyup',e=>{if(!state)return;if(e.shiftKey&&e.key.startsWith('Arrow')&&!e.target.closest('input,textarea,[contenteditable=true]'))offer();if(e.key==='Escape'){$('.pop').hidden=true;$('.chooser').hidden=true;if(root.querySelector('aside').classList.contains('expanded')){root.querySelector('aside').classList.remove('expanded');draw()}}});
 root.addEventListener('mousedown',e=>{if(e.target.closest('.pop button'))e.preventDefault()});
 // Intercept before page click handlers can create a second, empty window.
 window.addEventListener('click',event=>{if(!state)return;
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const link=event.composedPath().find(el=>el.matches?.('a[href],area[href]'));
  if(!link||link.hasAttribute('download')||!/^https?:\/\//i.test(link.href))return;
  const target=(link.getAttribute('target')??document.querySelector('base[target]')?.target??'').toLowerCase();
  if((!target||['_self','_parent','_top'].includes(target))&&!/\.pdf$/i.test(link.pathname))return;
  if(Array.from(document.querySelectorAll('iframe[name],frame[name]')).some(f=>f.name.toLowerCase()===target))return;
  event.preventDefault();event.stopImmediatePropagation();
  update('link',{url:link.href,title:link.textContent.trim()||link.getAttribute('aria-label')}).catch(error);
 },true);
 matchMedia('(max-width:800px)').addEventListener('change',()=>{if(state){root.querySelector('aside').classList.remove('expanded');draw()}});
 chrome.storage.onChanged.addListener((changes,area)=>{if(state&&!graphPage&&area==='local'&&changes.sidebarCollapsed){collapsed=!!changes.sidebarCollapsed.newValue;layout?.setCollapsed(collapsed);draw()}if(state&&(area==='session'||(area==='local'&&(changes.sessions||changes.config||changes.theme))))request('state').then(refresh).catch(error)});
 draw();
})().catch(console.error);
