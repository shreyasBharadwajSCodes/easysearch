(async()=>{
const page=location.search.slice(1),body=document.querySelector('#body');
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(a,label,id='',cls='')=>'<button type="button" data-a="'+a+'" data-id="'+esc(id)+'" class="'+cls+'">'+esc(label)+'</button>';
const opt=(id,label,selected)=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(label)+'</option>';
async function req(op,args={}){const r=await chrome.runtime.sendMessage({op,...args});if(r?.error||!r?.state)throw Error(r?.error||'Open this page from the research workspace.');return r.state}
let noticeTimer;
function notice(text,duration){
 const output=document.querySelector('body > output');
 clearTimeout(noticeTimer);
 output.textContent=text;
 if(duration)noticeTimer=setTimeout(()=>{output.textContent=''},duration);
}
let state=await req('state'),urls=[],generation=0,clipboardMenu,menuTrigger;
drawSearchLogo();
const pages=['Graph','Context','Prompts','Settings'];
document.querySelector('nav').innerHTML=pages.map(x=>btn('page',x==='Context'?'Saved items':x,x,x===page?'active':'')).join('');
document.querySelector('h1').textContent=page==='Graph'?'Learning graph':page==='Context'?'Saved items':page==='Booklet'?'Learning booklet':page==='Prompts'?'Prompts':'Settings';
document.title=document.querySelector('h1').textContent+' · EasySearch';
async function prompts(){
 const {savedPrompts=[]}=await chrome.storage.local.get('savedPrompts');
 body.innerHTML='<div class="tools"><label>Search prompts <input id="prompt-filter" type="search"></label><button id="prompt-new">New prompt</button></div><div id="prompt-list"></div>';
 const filter=body.querySelector('#prompt-filter'),list=body.querySelector('#prompt-list');
 function render(){
  const matches=savedPrompts.filter(p=>(p.name+' '+p.body).toLowerCase().includes(filter.value.trim().toLowerCase()));
  list.replaceChildren();
  if(!matches.length)list.textContent=savedPrompts.length?'No matching prompts.':'No saved prompts.';
  for(const prompt of matches){
   const item=document.createElement('article');
   item.innerHTML='<h3>'+esc(prompt.name)+'</h3><p>'+esc(prompt.body)+'</p><small>'+esc(prompt.shortcut||'')+'</small><div class="row">'+
    ['Copy prompt','Edit','Delete'].map(label=>'<button type="button">'+esc(label)+'</button>').join('')+'</div>';
   const [copy,edit,remove]=item.querySelectorAll('button');
   copy.onclick=()=>navigator.clipboard.writeText(prompt.body).then(()=>notice('Prompt copied'),e=>notice(e.message));
   edit.onclick=()=>editor(prompt);
   remove.onclick=async()=>{if(!confirm('Delete “'+prompt.name+'”?'))return;try{await req('deletePrompt',{id:prompt.id});prompts()}catch(e){notice(e.message)}};
   list.append(item);
  }
 }
 function editor(prompt={}){
  const dialog=document.createElement('dialog');dialog.className='note-dialog';
  dialog.innerHTML='<form><label>Name<input name="name" required></label><label>Prompt<textarea name="body" required></textarea></label><div class="row"><output class="binding"></output><button type="button" class="record">Record shortcut</button><button type="button" class="clear">Clear shortcut</button></div><p class="prompt-error" role="alert"></p><button type="button" class="cancel">Cancel</button> <button class="primary">Save</button></form>';
  document.body.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
  const form=dialog.querySelector('form'),binding=dialog.querySelector('.binding'),record=dialog.querySelector('.record');
  form.elements.name.value=prompt.name||'';form.elements.body.value=prompt.body||'';
  let shortcut=prompt.shortcut||'',recording=false;
  const show=()=>{dialog.toggleAttribute('data-recording',recording);binding.textContent=shortcut||'Unassigned';record.textContent=recording?'Press shortcut…':shortcut?'Change shortcut':'Record shortcut'};
  record.onclick=()=>{recording=true;show()};
  dialog.querySelector('.clear').onclick=()=>{shortcut='';recording=false;show()};
  dialog.querySelector('.cancel').onclick=()=>dialog.close();
  dialog.addEventListener('keydown',e=>{
   const key=e?.key;
   if(!recording||typeof key!=='string')return;
   if(key==='Escape'){e.preventDefault();recording=false;show();return}
   if(!/^[a-z0-9]$/i.test(key))return;
   e.preventDefault();e.stopPropagation();
   const mods=[e.ctrlKey&&'CTRL',e.altKey&&'ALT',e.shiftKey&&'SHIFT',e.metaKey&&'META'].filter(Boolean);
   if(mods.length){shortcut=[...mods,key.toUpperCase()].join('+');recording=false;show()}
  });
  form.onsubmit=async e=>{
   e.preventDefault();
   const body=form.elements.body.value;
   const registered=shortcut&&shortcut!==prompt.shortcut;
   try{await req('savePrompt',{id:prompt.id,name:form.elements.name.value,body,shortcut})}
   catch(error){dialog.querySelector('.prompt-error').textContent=error.message;return}
   dialog.close();
   if(registered){
    try{
     await navigator.clipboard.writeText(body);
     notice('Prompt copied to clipboard',4000);
    }catch{
     notice('Shortcut saved. Use Copy prompt to copy it to the clipboard.',6000);
    }
   }
   await prompts().catch(error=>notice(error.message));
  };
  show();
 }
 filter.oninput=render;body.querySelector('#prompt-new').onclick=()=>editor();render();
}
function settings(){
 const cfg=structuredClone(state.config);
 body.innerHTML='<form id="font-settings"><h2>Appearance</h2><div class="row"><label>Theme<select name="theme"></select></label><label>Font<select name="family"><option value="system">System</option><option value="mono">Monospace</option><option value="serif">Serif</option><option value="sans">Sans serif</option></select></label><label>Font size<input type="number" name="size" min="12" max="24" value="15" required></label></div><button>Save appearance</button></form><form id="settings"><h2>Search and assistants</h2><div id="providers"></div>'+btn('providerAdd','＋ Register tab')+'<h2>Keyboard shortcuts</h2><div id="defaults"></div><button class="primary">Save settings</button></form><section class="tools"><h2>Research sessions</h2>'+btn('clearSessions','Clear all sessions')+'</section>';
 const fonts=body.querySelector('#font-settings');
 fonts.elements.theme.innerHTML=Object.entries(themeNames).map(([id,label])=>opt(id,label,state.theme)).join('');
 fonts.elements.theme.onchange=()=>applyAppearance(document.documentElement,fonts.elements.theme.value);
 chrome.storage.local.get('font').then(({font})=>{if(font){fonts.elements.family.value=font.family;fonts.elements.size.value=font.size}});
 fonts.onsubmit=async e=>{e.preventDefault();try{await req('font',{family:fonts.elements.family.value,size:Number(fonts.elements.size.value)});state=await req('theme',{value:fonts.elements.theme.value});chromeUI();notice('Appearance saved')}catch(error){notice(error.message)}};
 const list=document.querySelector('#providers');
 function row(p){
  list.insertAdjacentHTML('beforeend','<div class="provider-row" data-id="'+esc(p.id)+'"><input aria-label="Provider name" placeholder="Tab name" required value="'+esc(p.name)+'"><select aria-label="Type">'+opt('llm','AI assistant',p.kind)+opt('search','Search',p.kind)+opt('website','Website',p.kind)+'</select><input aria-label="Provider URL" placeholder="URL · use {query} for search" required value="'+esc(p.url)+'">'+btn('providerDelete','Remove')+'</div>');
 }
 function read(){return [...list.children].map(el=>({id:el.dataset.id,name:el.children[0].value.trim(),kind:el.children[1].value,url:el.children[2].value.trim()}))}
 function defaults(){
  document.querySelector('#defaults').innerHTML=['llm','search'].map(k=>'<div class="row"><label>Default '+(k==='llm'?'LLM':'search engine')+'<select name="'+k+'">'+read().filter(p=>p.kind===k).map(p=>opt(p.id,p.name,cfg[k])).join('')+'</select></label><label>Shortcut<input required name="'+k+'Key" value="'+esc(cfg[k+'Key'])+'"></label><button type="button" data-record="'+k+'">Record</button></div>').join('');
 }
 cfg.providers.forEach(row);defaults();
 const form=document.querySelector('#settings');
 form.oninput=e=>{if(e.target.name)cfg[e.target.name]=e.target.value};
 list.onchange=defaults;
 form.onclick=e=>{const a=e.target.dataset.a;if(a==='providerAdd'){row({id:crypto.randomUUID(),name:'',url:'',kind:'website'});defaults();list.lastChild.firstChild.focus()}if(a==='providerDelete'){e.target.parentElement.remove();defaults()}};
 form.insertAdjacentHTML('beforeend','<p class="settings-error" role="alert"></p>');
 let recording;
 form.addEventListener('click',e=>{
  const mode=e.target.dataset.record;
  if(mode){recording=mode;form.dataset.recording='';e.target.textContent='Press shortcut…';e.target.focus()}
 });
 form.addEventListener('keydown',e=>{
  const key=e?.key;
  if(!recording||typeof key!=='string')return;
  if(key==='Escape'){e.preventDefault();delete form.dataset.recording;recording=null;defaults();return}
  const mods=[e.ctrlKey&&'CTRL',e.altKey&&'ALT',e.shiftKey&&'SHIFT',e.metaKey&&'META'].filter(Boolean);
  if(!mods.length||!/^\w$/i.test(key))return;
  e.preventDefault();cfg[recording+'Key']=[...mods,key.toUpperCase()].join('+');recording=null;delete form.dataset.recording;defaults();
 });
 form.onsubmit=async e=>{e.preventDefault();try{await req('settings',{config:{providers:read(),...Object.fromEntries(new FormData(form))}});form.querySelector('.settings-error').textContent='';notice('Settings saved')}catch(err){form.querySelector('.settings-error').textContent=err.message}};
}
let topicQuery='',savedQuery='',savedType='';
function topicPath(node){
 const parts=[];
 for(let item=node;item;item=state.s.nodes.find(n=>n.id===item.parent))parts.unshift(item.title);
 return parts.join(' › ');
}
function mountTopicSearch(container,board){
 const search=document.createElement('div');search.className='topic-search';
 search.innerHTML='<div class="topic-search-row"><label>Find topic <input type="search" aria-controls="topic-results" aria-expanded="false"></label><button type="button" hidden>Clear search</button></div><div id="topic-results" aria-label="Matching topics" hidden></div>';
 container.prepend(search);
 const field=search.querySelector('input'),clear=search.querySelector('button'),results=search.querySelector('#topic-results');
 let index=-1;
 field.value=topicQuery;
 function render(){
  topicQuery=field.value;
  const q=field.value.trim().toLowerCase();
  results.replaceChildren();results.hidden=!q;field.setAttribute('aria-expanded',String(!!q));clear.hidden=!q;index=-1;
  if(!q)return;
  const match=n=>n.title.toLowerCase().includes(q);
  const nodes=state.s.nodes.filter(n=>match(n)||(n.text||'').toLowerCase().includes(q)).sort((a,b)=>Number(match(b))-Number(match(a)));
  if(!nodes.length){results.textContent='No matching topics.';return}
  for(const node of nodes){
   const button=document.createElement('button');button.type='button';
   const path=document.createElement('strong');path.textContent=topicPath(node);button.append(path);
   const text=node.text||'',at=text.toLowerCase().indexOf(q);
   if(at>=0){const excerpt=document.createElement('small');excerpt.textContent=text.slice(Math.max(0,at-24),at+q.length+48);button.append(excerpt)}
   button.onclick=async()=>{
    const draft=document.querySelector('.graph-editor');
    if(draft?.dataset.topic!==node.id&&draft?.dirty?.()&&!confirm('Discard unsaved changes to this note?'))return;
    if(draft?.dataset.topic!==node.id)draft?.close();
    try{
     topicQuery='';state=await req('topic',{id:node.id});graph(board);
     const tile=board.querySelector('[data-node="'+CSS.escape(node.id)+'"]');
     if(tile){
      const box=board.getBoundingClientRect(),rect=tile.getBoundingClientRect();
      board.scrollTo({left:board.scrollLeft+rect.left-box.left-box.width/2+rect.width/2,top:board.scrollTop+rect.top-box.top-box.height/2+rect.height/2});
      tile.querySelector('button').focus({preventScroll:true});
     }
     if(!document.querySelector('.graph-editor'))nodeEditor(node.id,false,false);
    }catch(error){notice(error.message)}
   };
   results.append(button);
  }
 }
 field.oninput=render;field.onfocus=render;
 clear.onclick=()=>{field.value='';render();field.focus()};
 search.onkeydown=e=>{
  if(e.key==='Escape'&&!results.hidden){e.preventDefault();e.stopPropagation();field.focus();results.hidden=true;field.setAttribute('aria-expanded','false');return}
  if(!['ArrowUp','ArrowDown','Enter'].includes(e.key)||results.hidden)return;
  const options=[...results.querySelectorAll('button')];if(!options.length)return;
  if(e.key==='Enter'){if(e.target===field){e.preventDefault();options[Math.max(0,index)].click()}return}
  e.preventDefault();index=(index+(e.key==='ArrowDown'?1:index<0?0:-1)+options.length)%options.length;options[index].focus();
 };
 if(topicQuery)render();
}
let closeTopicMenu;
let mode=null,zoom=1,scrollX=0,scrollY=0;
function drawCaptureReview(){
 const review=state.s.captureReview;
 const current=document.querySelector('.capture-review');
 if(current?.dataset.capture===review?.captureId)return;
 current?.remove();
 if(!review||review.until<=Date.now())return;
 const panel=document.createElement('section');panel.className='capture-review tools';panel.dataset.capture=review.captureId;
 const label=document.createElement('strong');label.textContent='Append capture';panel.append(label);
 const options=review.topics.filter(topic=>state.s.nodes.some(n=>n.id===topic.id));
 const dismiss=document.createElement('button');dismiss.textContent='Cancel';dismiss.onclick=()=>req('dismissNativeAppend',{captureId:review.captureId}).then(next=>{state=next;drawCaptureReview()},e=>notice(e.message));
 captureChoices({session:state.s.id,topics:options},async destination=>{
  state=await req('finishNativeAppend',{...destination,captureId:review.captureId});
  drawCaptureReview();notice('Added to '+options.find(topic=>topic.id===destination.note).title+' · Undo available');chromeUI();
 },panel);
 panel.append(dismiss);body.before(panel);
}
function graph(previousBoard){
 drawCaptureReview();
 const s=state.s,n=s.nodes.find(x=>x.id===s.topic);
 const markup='<div class="canvas-tools"><div>'+iconButton('addChild','Add child',n.id,'add')+iconButton('editNode','Edit topic',n.id,'edit')+iconButton('toContext','Copy topic to Saved items',n.id,'copy')+(n.parent?iconButton('move','Change parent',n.id,'move'):'')+iconButton('connect','Connect to topic',n.id,'link')+'</div><div>'+iconButton('zoomOut','Zoom out','','minus')+'<small>'+Math.round(zoom*100)+'%</small>'+iconButton('zoomIn','Zoom in','','add')+btn('fit','Fit')+btn('centerTopic','Find selected')+btn('page','Open booklet ↗','Booklet','primary')+'</div></div>'+
 (mode?'<div class="hint">'+(mode.action==='move'?'Choose a new parent':'Choose a topic to connect')+' '+btn('cancelMode','Cancel')+'</div>':'')+'<div class="board" aria-label="Learning graph"></div>';
 if(previousBoard){
  const template=document.createElement('template');template.innerHTML=markup;
  body.querySelector('.canvas-tools').replaceWith(template.content.firstElementChild);
  mountTopicSearch(body.querySelector('.canvas-tools'),previousBoard);
  for(const tile of previousBoard.querySelectorAll('.tile'))tile.classList.toggle('chosen',tile.dataset.node===s.topic);
  return;
 }
 body.innerHTML=markup;
 const board=body.querySelector('.board');
 mountTopicSearch(body.querySelector('.canvas-tools'),board);
 mountCanvas({board,s,esc,zoom,connect:!!mode,
  select:async id=>{
   try{
    if(mode?.action==='move'){
     state=await req('moveNode',{id:mode.id,parent:id});
    }else if(mode)state=await req('graphEdit',{action:'connect',id:mode.id,to:id});
    else {
     const draft=document.querySelector('.graph-editor');
     if(draft?.dataset.topic!==id&&draft?.dirty?.()){
      if(!confirm('Discard unsaved changes to this note?'))return;
      draft.close();
     }
     state=await req('topic',{id});
     graph(board);if(document.querySelector('.graph-editor')?.dataset.topic!==id)nodeEditor(id,false,false);return;
    }
    mode=null;graph();
   }catch(e){notice(e.message)}
  },
  position:async(id,p)=>{try{state=await req('graphEdit',{action:'position',id,...p});graph()}catch(e){notice(e.message)}},
  addChild:id=>nodeEditor(id,true),edit:id=>nodeEditor(id,false),
  topicMenu:(event,trigger,id)=>{
   closeTopicMenu?.();
   const topic=state.s.nodes.find(n=>n.id===id);if(!topic)return;
   closeTopicMenu=showTopicMenu(document.body,event,trigger,topic,async(action,n)=>{
    try{
     if(action==='source')await req('link',{url:n.url,title:n.title});
     if(action==='edit'||action==='add')nodeEditor(n.id,action==='add');
     if(action==='delete'&&confirm('Delete this branch?')){state=await req('treeEdit',{action:'delete',id:n.id});graph();chromeUI()}
    }catch(error){notice(error.message)}
   },()=>{closeTopicMenu=null});
  }
 });
 board.scrollTo(scrollX,scrollY);board.onscroll=()=>{scrollX=board.scrollLeft;scrollY=board.scrollTop};
}
async function showTopicMedia(container,node,objectUrls){
 const attachments=[];
 for(const item of node.media||[]){
  if(!item.asset){attachments.push(item);continue}
  const blob=await imageStore('get',item.asset);if(!container.isConnected)return;
  if(blob instanceof Blob){const url=URL.createObjectURL(blob);objectUrls.push(url);attachments.push({...item,url})}
 }
 const asset=node.asset||node.image;
 for(const picture of [...(asset?[{id:asset}]:[]),...(node.pictures||[])]){
  const value=await imageStore('get',picture.id);
  if(!container.isConnected)return;
  if(value instanceof Blob){
   const url=URL.createObjectURL(value);objectUrls.push(url);
   const kind=value.type.split('/')[0];attachments.push({kind:kind==='image'?'img':kind,url,caption:picture.caption});
  }else if(typeof value==='string'&&value.startsWith('data:image/'))attachments.push({kind:'img',url:value,caption:picture.caption});
 }
 if(node.video)attachments.push({kind:'video',url:node.video});
 for(const {kind,url,caption,open} of attachments){
  const watch=youtubeLink(url);
  const figure=document.createElement('figure');
  if(kind==='img'&&!open){
   const img=new Image();img.src=url;img.alt=caption||node.title||'Saved image';img.loading='lazy';figure.append(img);
  }else{
   const link=document.createElement('a');link.className='video-play';link.href=watch||url;link.target='_blank';link.rel='noopener';
   link.innerHTML=uiIcon(kind==='video'||kind==='audio'?'play':'source');
   link.append(watch?'Watch on YouTube':kind==='video'||kind==='audio'?'View media':'Open link');figure.append(link);
  }
  if(!watch&&!open&&(url.startsWith('blob:')||['img','video','audio'].includes(kind)&&/^https?:/.test(url))){
   const download=document.createElement('button');download.type='button';download.className='icon-action';
   download.title='Download attachment';download.setAttribute('aria-label',download.title);download.innerHTML=uiIcon('download');
   download.onclick=()=>{
    if(url.startsWith('blob:')){
     const link=document.createElement('a');link.href=url;link.download=caption||'attachment';link.click();
    }else chrome.downloads.download({url,saveAs:true}).catch(error=>notice(error.message));
   };
   figure.append(download);
  }
  if(caption){const label=document.createElement('figcaption');label.textContent=caption;figure.append(label)}
  if(figure.childElementCount)container.append(figure);
 }
}
function nodeEditor(id,add,focus=true){
 const s=state.s,n=s.nodes.find(x=>x.id===id);
 if(!n)return;
 const blocked=new Set([id]);for(const parent of blocked)for(const x of s.nodes)if(x.parent===parent)blocked.add(x.id);
 const previous=document.querySelector('.graph-editor');
 if(previous?.dirty?.()&&!confirm('Discard unsaved changes to this note?'))return;
 previous?.close();
 const dlg=document.createElement('section');dlg.className='graph-editor note-dialog';dlg.dataset.topic=id;
 const colour=n.color??s.nodes.indexOf(n)%colorNames.length;
 const parents=s.nodes.filter(x=>!blocked.has(x.id));
 const parentField=!add&&n.parent?'<select name="parent">'+parents.map(x=>opt(x.id,x.title,n.parent)).join('')+'</select>':
  '<input readonly value="'+esc(add?n.title:'None (root topic)')+'">';
 const palette=colorNames.map((name,i)=>'<button type="button" title="'+name+'" aria-label="'+name+'" aria-pressed="'+(colour===i)+'" data-color="'+i+'" style="--mark:var(--es-c'+i+')">'+(colour===i?'✓':'')+'</button>').join('');
 const related=add?'':(s.edges||[]).filter(e=>e.from===id||e.to===id).map(e=>
  '<div class="relation">'+esc(s.nodes.find(x=>x.id===(e.from===id?e.to:e.from))?.title)+btn('unlink','Unlink',e.from+'/'+e.to)+'</div>').join('');
 const source=!add&&/^https?:\/\//i.test(n.url)?'<a href="'+esc(n.url)+'" target="_blank" rel="noopener">Open source ↗</a>':'';
 dlg.innerHTML='<form><h2>'+(add?'Add child':'Edit topic')+'</h2><label>Topic<input name="title" required value="'+esc(add?'':n.title)+'"></label>'+
  '<label>Parent'+parentField+'</label>'+
  (!add?'<details class="topic-colour"><summary>Colour <span class="current-swatch" style="--mark:var(--es-c'+colour+')"></span><span class="current-colour">'+colorNames[colour]+'</span></summary><div class="swatches" aria-label="Topic colours">'+palette+'</div></details>':'')+
  '<fieldset class="topic-links"><legend>Links</legend>'+source+related+topicLinkField+'</fieldset>'+
  '<label>Notes</label>'+noteField+topicFileFields+
  '<div class="topic-media"></div><div class="row">'+(!add&&n.parent?btn('delete','Delete branch',id):'')+
  '<button type="button" class="cancel">Cancel</button><button class="primary">'+(add?'Add child':'Save')+'</button></div></form>';
 body.after(dlg);body.parentElement.classList.add('has-graph-editor');if(!add)listTopicAttachments(dlg.querySelector('form'),n);
 const noteValue=mountRichNote(dlg.querySelector('form'),add?null:n,notice);
 const originalTitle=dlg.querySelector('[name=title]').value;
 dlg.base={html:n.html,text:n.text};
 dlg.dirty=()=>noteValue.dirty()||dlg.querySelector('[name=title]').value!==originalTitle||!!dlg.querySelector('[name=mediaFiles]').files.length||!!dlg.querySelector('[name=mediaLinks]').value;
 if(focus){dlg.querySelector('input').focus();dlg.scrollIntoView({block:'nearest'})}
 const mediaUrls=[];
 if(!add)showTopicMedia(dlg.querySelector('.topic-media'),n,mediaUrls).catch(err=>notice(err.message));
 dlg.close=()=>{noteValue.dispose();dlg.remove();body.parentElement.classList.remove('has-graph-editor');mediaUrls.forEach(URL.revokeObjectURL)};dlg.querySelector('.cancel').onclick=()=>dlg.close();
 const colourControl=dlg.querySelector('.topic-colour');
 colourControl?.querySelector('.swatches').addEventListener('click',async event=>{
  const swatch=event.target.closest('[data-color]');if(!swatch)return;
  const color=Number(swatch.dataset.color);
  try{
   state=await req('graphEdit',{action:'color',id,color});
   colourControl.querySelector('.current-swatch').style.setProperty('--mark','var(--es-c'+color+')');
   colourControl.querySelector('.current-colour').textContent=colorNames[color];
   for(const b of colourControl.querySelectorAll('[data-color]')){
    b.textContent=b===swatch?'✓':'';b.setAttribute('aria-pressed',String(b===swatch));
   }
   colourControl.open=false;colourControl.querySelector('summary').focus();graph();
  }catch(error){notice(error.message)}
 });
 dlg.querySelector('form').onsubmit=async e=>{e.preventDefault();try{state=await req('treeEdit',{id,action:add?'add':'update',title:e.target.elements.title.value,...noteValue(),parent:e.target.elements.parent?.value,...await readTopicAttachments(e.target)});dlg.close();mode=null;graph()}catch(err){notice(err.message)}};
}
const savedNoteViews=[];
async function context(){
 for(const view of savedNoteViews.splice(0))view.dispose();
 closeClipboardMenu();
 const rev=++generation;urls.forEach(URL.revokeObjectURL);urls=[];
 body.innerHTML='<div class="tools saved-filters"><label>Search saved items<input type="search" id="saved-filter"></label><label>Type<select id="saved-type"><option value="">All</option><option value="text">Text</option><option value="link">Links</option><option value="image">Images</option><option value="video">Video</option><option value="audio">Audio</option><option value="file">Files</option></select></label><button id="saved-clear">Clear filters</button><small id="saved-count" role="status"></small></div><details class="import-media"><summary>Import media</summary><div class="tools"><label>Import images or videos<input type="file" multiple accept="image/*,video/*"></label><form id="remote"><input required type="url" placeholder="Direct image or video URL" aria-label="Media URL"><button>Import URL</button></form></div></details><div id="entries"></div>';
 async function store(blob,label,source){
  if(!/^(image|video)\//.test(blob.type))throw Error('Choose a direct image or video file.');
  const id=crypto.randomUUID();await imageStore('put',blob,id);
  try{state=await req('mediaRecord',{id,label,source})}catch(err){await imageStore('delete',id);throw err}
 }
 document.querySelector('[type=file]').onchange=async e=>{
  const files=[...e.target.files],failures=[];let saved=0;
  for(const file of files){
   try{await store(file,file.name,'');saved++}
   catch(error){failures.push(file.name+' ('+error.message+')')}
  }
  await context();
  notice((saved?saved+' saved. ':'')+(failures.length?'Choose these files again to retry: '+failures.join(', '):''));
 };
 document.querySelector('#remote').onsubmit=async e=>{
  e.preventDefault();
  let url;
  try{
   url=new URL(e.target.querySelector('input').value);
   if(!['https:','http:'].includes(url.protocol))throw Error('Enter an HTTP(S) URL');
   notice('Importing media…');
   const res=await fetch(url,{credentials:'omit'});if(!res.ok)throw Error('Media download failed');
   await store(await res.blob(),url.pathname.split('/').pop()||url.hostname,url.href);
   await context();notice('Media saved');
  }catch(error){
   notice(error.message);
   if(url&&['https:','http:'].includes(url.protocol)&&confirm('Save a link to this media?')){
    try{state=await req('captureURL',{value:url.href});await context();notice('Link saved')}
    catch(linkError){notice(linkError.message)}
   }
  }
 };
 const search=body.querySelector('#saved-filter'),type=body.querySelector('#saved-type'),count=body.querySelector('#saved-count');
 search.value=savedQuery;type.value=savedType;
 const empty=document.createElement('p');empty.id='saved-empty';
 function filter(){
  savedQuery=search.value;savedType=type.value;
  const query=savedQuery.trim().toLowerCase();
  let hits=0;
  for(const card of entries.querySelectorAll('article[data-clip]')){
   card.hidden=!!(savedType&&!card.dataset.kind.split(' ').includes(savedType)||!card.dataset.search.includes(query));
   if(!card.hidden)hits++;
  }
  count.textContent=hits+' of '+state.s.context.length;
  empty.textContent=hits?'':state.s.context.length?'No matching saved items.':'Nothing saved yet.';
  empty.hidden=hits>0;
 }
 search.oninput=filter;type.onchange=filter;
 body.querySelector('#saved-clear').onclick=()=>{search.value='';type.value='';filter();search.focus()};
 const entries=document.querySelector('#entries');
 entries.append(empty);filter();
 for(const x of state.s.context){
  const article=document.createElement('article');article.dataset.clip=x.id;
  article.dataset.search=[x.title,x.text,x.url,x.source,...(x.pictures||[]).map(p=>p.caption),...(x.media||[]).flatMap(p=>[p.caption,p.url])].filter(Boolean).join(' ').toLowerCase();
  const kind=new Set();
  if(x.text||x.html)kind.add('text');
  if(x.url||x.media?.some(m=>m.kind==='link'))kind.add('link');
  if(x.image||x.pictures?.length||x.html?.includes('<img'))kind.add('image');
  if(x.video||[x.url,x.text].some(youtubeLink))kind.add('video');
  if(x.asset){const mime=x.mime?.split('/')[0];kind.add(['audio','video','image'].includes(mime)?mime:'file')}
  for(const media of x.media||[])kind.add(media.kind==='img'?'image':media.kind);
  article.dataset.kind=[...kind].join(' ');
  entries.append(article);filter();
  const value=x.image||x.asset?await imageStore('get',x.image||x.asset):null;
  if(rev!==generation)return;
  let src=x.video||'';
  if(value instanceof Blob){src=URL.createObjectURL(value);urls.push(src)}else if(typeof value==='string')src=value;
  const video=x.video||x.mime?.startsWith('video/');
  const watch=youtubeLink(x.video)||youtubeLink(x.url)||youtubeLink(x.text);
  article.innerHTML='<button type="button" class="clipboard-more" data-a="clipboardMenu" aria-haspopup="menu" aria-expanded="false" aria-label="Saved item actions" title="Saved item actions">'+uiIcon('more')+'</button>'+
   (x.source?'<small>'+esc(x.source)+'</small>':'')+(x.title?'<h3>'+esc(x.title)+'</h3>':'')+'<div class="saved-note">'+esc(x.text)+'</div>'+
   (watch?'<a class="video-play" href="'+esc(watch)+'" target="_blank" rel="noopener" title="Watch on YouTube">'+uiIcon('play')+'<span>YouTube</span></a>':src?(video?'<video controls preload="none" src="'+esc(src)+'"></video>':'<img src="'+esc(src)+'" alt="'+esc(x.text)+'">'):'');
  if(value){article.dataset.download=src;article.dataset.filename=x.image?x.text+'.png':x.text}

  if(x.html){const note=article.querySelector('.saved-note'),view=showNote(note,x);await view.ready; if(rev!==generation){view.dispose();return} savedNoteViews.push(view)}
  if(x.media?.length){const media=document.createElement('div');media.className='topic-media';article.append(media);await showTopicMedia(media,{media:x.media},urls)}
  for(const picture of x.pictures||[]){
   const blob=await imageStore('get',picture.id);
   if(rev!==generation)return;
   if(!(blob instanceof Blob))continue;
   const url=URL.createObjectURL(blob);urls.push(url);
   const figure=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
   img.src=url;img.alt=picture.caption||'Saved picture';caption.textContent=picture.caption||'';
   figure.append(img,caption);article.append(figure);
  }
  const quick=document.createElement('div');quick.className='row saved-actions';
  if(x.text)quick.innerHTML+=iconButton('copy','Copy text',esc(x.id),'copy');
  if(article.querySelector('img'))quick.innerHTML+=iconButton('copyClipImage','Copy image',esc(x.id),'image');
  quick.innerHTML+=btn('toTree','Add to topic…',x.id);
  article.append(quick);
 }
}
function closeClipboardMenu(restore=false){
 if(!clipboardMenu)return;
 clipboardMenu.remove();clipboardMenu=null;
 menuTrigger.setAttribute('aria-expanded','false');
 if(restore)menuTrigger.focus({preventScroll:true});
}
function openClipboardMenu(article,rect){
 closeClipboardMenu();
 const item=state.s.context.find(x=>x.id===article.dataset.clip);if(!item)return;
 const actions=[];
 if(item.text)actions.push(['copy','Copy text','copy',item.id]);
 if(article.querySelector('img'))actions.push(['copyClipImage','Copy image','image',item.id]);
 const watch=youtubeLink(item.video)||youtubeLink(item.url)||youtubeLink(item.text);
 if(watch)actions.push(['watch','Watch on YouTube','play',watch]);
 if(item.url)actions.push(['source','Open source','source',item.url],['saveURL','Save source link','link',item.url]);
 actions.push(['editContext','Edit','edit',item.id],['toTree','Add to learning tree','tree',item.id]);
 if(article.dataset.download)actions.push(['downloadClip','Download','download',item.id]);
 actions.push(['deleteContext','Delete','trash',item.id]);
 menuTrigger=article.querySelector('.clipboard-more');
 menuTrigger.setAttribute('aria-expanded','true');
 clipboardMenu=document.createElement('div');clipboardMenu.className='clipboard-menu';
 clipboardMenu.setAttribute('role','menu');clipboardMenu.setAttribute('aria-label','Saved item actions');
 for(const [action,label,icon,id] of actions){
  const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitem');
  button.dataset.a=action;button.dataset.id=id;button.innerHTML=uiIcon(icon);
  button.append(document.createTextNode(label));clipboardMenu.append(button);
 }
 clipboardMenu.onkeydown=e=>{
  const items=[...clipboardMenu.children],index=items.indexOf(document.activeElement);
  const key=e.key;
  if(key==='Escape'){e.preventDefault();closeClipboardMenu(true);return}
  if(key==='Tab'){closeClipboardMenu(true);return}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(key))return;
  e.preventDefault();
  const next=key==='Home'?0:key==='End'?items.length-1:(index+(key==='ArrowDown'?1:-1)+items.length)%items.length;
  items[next].focus({preventScroll:true});
 };
 document.body.append(clipboardMenu);placeMenu(clipboardMenu,rect);
 clipboardMenu.firstElementChild.focus({preventScroll:true});
}
document.addEventListener('contextmenu',e=>{
 const item=e.target.closest('article[data-clip]');if(!item)return;
 e.preventDefault();
 const rect=e.clientX||e.clientY?{left:e.clientX,top:e.clientY,bottom:e.clientY}:item.querySelector('.clipboard-more').getBoundingClientRect();
 openClipboardMenu(item,rect);
},true);
document.addEventListener('pointerdown',e=>{
 if(clipboardMenu&&!clipboardMenu.contains(e.target)&&e.target!==menuTrigger&&!menuTrigger.contains(e.target))closeClipboardMenu();
});
window.addEventListener('resize',()=>closeClipboardMenu(true));

function contextEditor(id,toTree){
 const item=state.s.context.find(x=>x.id===id);if(!item)return;
 const dialog=document.createElement('dialog');dialog.className='note-dialog';
 const fields=toTree?'<label>Parent topic<select name="parent">'+state.s.nodes.map(n=>opt(n.id,n.title,state.s.topic)).join('')+'</select></label>':
  '<label>Notes</label>'+noteField+'<label>Link<input type="url" name="url" value="'+esc(item.url)+'"></label><label>Attach or replace picture<input type="file" name="picture" accept="image/*"></label>'+
  (item.asset||item.image||item.video||item.pictures?.length?'<label><span><input type="checkbox" name="removeMedia"> Remove attached media</span></label>':'');
 dialog.innerHTML='<form><h2>'+(toTree?'Add to learning tree':'Edit saved item')+'</h2>'+fields+'<button type="button" class="cancel">Cancel</button> <button class="primary">'+(toTree?'Add':'Save')+'</button></form>';
 document.body.append(dialog);dialog.showModal();
 const form=dialog.querySelector('form');const noteValue=toTree?null:mountRichNote(form,item,notice);
 dialog.onclose=()=>{noteValue?.dispose();dialog.remove()};form.querySelector('.cancel').onclick=()=>dialog.close();
 form.onsubmit=async e=>{
  e.preventDefault();let picture,saved=false;
  const submit=form.querySelector('.primary');submit.disabled=true;
  try{
   if(toTree)state=await req('transferNote',{target:'tree',id,parent:form.elements.parent.value});
   else{
    const file=form.elements.picture.files[0];
    if(file){if(!file.type.startsWith('image/'))throw Error('Choose an image file.');picture=crypto.randomUUID();await imageStore('put',file,picture)}
    state=await req('editContext',{id,...noteValue(),url:form.elements.url.value,picture,removeMedia:!!form.elements.removeMedia?.checked});
   }
   saved=true;dialog.close();await context();notice(toTree?'Added to learning tree':'Saved item updated');
  }catch(err){if(picture&&!saved)await imageStore('delete',picture);notice(err.message)}
  finally{submit.disabled=false}
 };
}
function chromeUI(){
 const undoArea=document.querySelector('#undo-area');
 renderUndo(undoArea,state.s.undo,async()=>{
  try{state=await req('undo');draw();if(page==='Graph')nodeEditor(state.s.topic,false)}catch(error){notice(error.message)}
 });

 if(state.s.appendUndo?.until>Date.now()){
  const undo=document.createElement('button');undo.textContent='Undo append';undoArea.append(undo);
  undo.onclick=async()=>{try{state=await req('undoAppend');draw();if(page==='Graph'&&!document.querySelector('.graph-editor')?.dirty?.()){document.querySelector('.graph-editor')?.close();nodeEditor(state.s.topic,false,false)}}catch(error){notice(error.message)}};
  setTimeout(()=>undo.remove(),state.s.appendUndo.until-Date.now());
 }
 document.querySelector('#mode').textContent=themeNames[state.theme]||'Theme';
 document.querySelector('#tabbar').innerHTML=tabMarkup(state,esc,'a')+'<details><summary>＋ Tab</summary><div>'+btn('home','Home')+state.config.providers.map(p=>btn('newTab',p.name,p.id)).join('')+btn('openPDF','Open PDF…')+btn('page','Register tabs…','Settings')+'</div></details>';
}
function draw(){chromeUI();document.querySelector('#session').textContent=state.s.name;if(page==='Graph')graph();else if(page==='Booklet')mountBooklet({body,s:state.s,esc,req,notice,refresh:async()=>{state=await req('state');draw()}}).catch(e=>notice(e.message));else if(page==='Settings')settings();else if(page==='Prompts')prompts().catch(e=>notice(e.message));else context().catch(e=>notice(e.message))}
document.addEventListener('dblclick',e=>{
 const item=e.target.closest('article[data-clip]');
 if(item&&!e.target.closest('button,a,video')){closeClipboardMenu();contextEditor(item.dataset.clip,false)}
});
document.addEventListener('contextmenu',async e=>{
 const b=e.target.closest('[data-a=focusTab]');if(!b)return;
 const t=state.tabs.find(x=>x.tabId===Number(b.dataset.id));if(!t||!state.s.urls[t.id])return;
 e.preventDefault();const name=prompt('Tab name (leave blank for automatic naming)',state.s.tabNames?.[t.id]||'');
 if(name!==null){state=await req('renameTab',{id:t.id,name});chromeUI()}
});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-a]');if(!b)return;
 const a=b.dataset.a,id=b.dataset.id;
 if(a==='clipboardMenu'){
  if(clipboardMenu&&menuTrigger===b)closeClipboardMenu(true);
  else openClipboardMenu(b.closest('article'),b.getBoundingClientRect());
  return;
 }
 const fromMenu=clipboardMenu?.contains(b);
 const article=fromMenu?menuTrigger.closest('article'):b.closest('article[data-clip]');
 if(fromMenu)closeClipboardMenu(true);
 try{
  if(a==='focusTab'||a==='closeTab'){state=await req(a,{tabId:Number(id)});chromeUI()}
  if(a==='openPDF'){document.querySelector('details').open=false;await req('openPDF')}
  if(a==='newTab'){document.querySelector('details').open=false;await req('newTab',{base:id})}
  if(a==='theme'){state=await req('theme',{value:nextTheme(state.theme)});chromeUI()}
  if(a==='clearSessions'&&confirm('Clear all EasySearch sessions, including saved media, topics and history?')){await chrome.runtime.sendMessage({op:'clearSessions'});return}
  if(a==='toTree'||a==='editContext')contextEditor(id,a==='toTree');
  if(a==='toContext'){state=await req('transferNote',{target:'context',id});notice('Copied to Saved items')}
  if(a==='deleteContext'&&confirm('Remove this saved item?')){state=await req('deleteContext',{id});await context();chromeUI();notice('Saved item deleted')}
  if(a==='saveURL'){await req('captureURL',{value:id});notice('URL saved to clipboard')}
  if(a==='addChild'||a==='editNode')nodeEditor(id,a==='addChild');
  if(a==='cancelMode'){mode=null;graph()}
  if(a==='move'||a==='connect'){
   if(a==='move'&&!state.s.nodes.find(n=>n.id===id)?.parent){notice('Select a child topic to move.');return}
   mode=mode?.action===a?null:{action:a,id};graph();
  }
  if(a==='fit'){
   const board=body.querySelector('.board'),sheet=board.querySelector('.sheet');
   zoom=Math.min(1.8,Math.max(.25,Math.min(board.clientWidth/Math.max(1,sheet.offsetWidth),board.clientHeight/Math.max(1,sheet.offsetHeight))));
   scrollX=0;scrollY=0;graph();
  }
  if(a==='centerTopic'){
   const board=body.querySelector('.board'),tile=board.querySelector('.tile.chosen');
   if(tile){const a=board.getBoundingClientRect(),b=tile.getBoundingClientRect();
    board.scrollTo({left:board.scrollLeft+b.left-a.left-a.width/2+b.width/2,top:board.scrollTop+b.top-a.top-a.height/2+b.height/2});
    tile.querySelector('button').focus({preventScroll:true});
   }
  }
  if(a==='zoomIn'||a==='zoomOut'){zoom=Math.min(1.8,Math.max(.4,zoom+(a==='zoomIn'?.2:-.2)));graph()}
  if(a==='unlink'){const [from,to]=id.split('/');state=await req('graphEdit',{action:'disconnect',id:from,to});b.closest('.relation')?.remove();graph()}
  if(a==='page')await req('library',{page:id});
  if(a==='help'){showKeyboardHelp(state.config);return}
  if(a==='home'){document.querySelector('#tabbar details').open=false;await req('openHome')}
  if(a==='watch')await req('link',{url:id,title:'YouTube'});
  if(a==='source')await req('link',{url:id,title:new URL(id).hostname});
  if(a==='delete'&&confirm('Delete this topic and all its children?')){state=await req('treeEdit',{action:'delete',id});b.closest('dialog,.graph-editor')?.close();draw()}
  if(a==='copy'){const item=state.s.context.find(x=>x.id===id);if(item){await navigator.clipboard.writeText(item.text);notice('Copied')}}
  if(a==='copyClipImage'&&article){
   const img=article.querySelector('img');
   const png=img.decode().then(()=>new Promise((resolve,reject)=>{
    const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
    c.getContext('2d').drawImage(img,0,0);c.toBlob(blob=>blob?resolve(blob):reject(Error('Image unavailable')));
   }));
   await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);notice('Copied');
  }
  if(a==='downloadClip'&&article){
   const a=document.createElement('a');a.href=article.dataset.download;a.download=article.dataset.filename;a.click();
  }
 }catch(err){notice(err.message)}
});
chrome.storage.onChanged.addListener(async(changes,area)=>{
 if(changes.sessions&&!changes.sessions.newValue?.some(s=>s.id===state.s.id)){location.replace(chrome.runtime.getURL('index.html'));return}
 if(area==='session'||changes.theme||changes.sessions){try{const next=await req('state');const changed=next.s.topic!==state.s.topic;state=next;chromeUI();if(page==='Graph')drawCaptureReview();if(page==='Graph'){
  const editor=document.querySelector('.graph-editor'),topic=state.s.nodes.find(n=>n.id===state.s.topic);
  if(topic&&editor&&!editor.dirty?.()&&(changed&&editor.dataset.topic!==topic.id||editor.dataset.topic===topic.id&&(editor.base?.html!==topic.html||editor.base?.text!==topic.text))){
   graph();nodeEditor(topic.id,false,false);
  }
 }}catch{if(area==='session')location.replace(chrome.runtime.getURL('index.html'))}}
});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&mode){mode=null;graph()}});
document.addEventListener('toggle',e=>{const d=e.target;if(d.matches?.('#tabbar details')&&d.open)placeMenu(d.querySelector('div'),d.querySelector('summary').getBoundingClientRect())},true);
document.addEventListener('pointerdown',e=>{const d=document.querySelector('#tabbar details');if(d&&!d.contains(e.target))d.open=false});
window.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelector('#tabbar details').open=false});
window.addEventListener('keydown',e=>{
 if(e.target.matches('input,textarea,select,[contenteditable]'))return;
 const field=body.querySelector('.topic-search input,#saved-filter,#prompt-filter');
 if(e.key==='?'&&!document.querySelector('dialog[open]')){e.preventDefault();showKeyboardHelp(state.config)}
 if(e.key==='/'&&field){e.preventDefault();field.focus()}
 if(e.key==='F2'&&page==='Graph'){e.preventDefault();const tile=e.target.closest('[data-node]');nodeEditor(tile?.dataset.node||state.s.topic,false)}
});
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){
  const form=e.target.closest('.graph-editor form,dialog form');
  if(form){e.preventDefault();form.requestSubmit()}
 }
});
window.addEventListener('focus',async()=>{if(document.querySelector('dialog[open],.graph-editor')||page==='Settings'||(page==='Graph'&&document.activeElement?.closest('form')))return;state=await req('state');draw()});
draw();
if(page==='Graph')nodeEditor(state.s.topic,false);
})().catch(e=>document.querySelector('output').textContent=e.message);
