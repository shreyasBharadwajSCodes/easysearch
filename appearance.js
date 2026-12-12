// Theme tokens are scoped to the extension page or its isolated sidebar host.
const colorNames=['Iris','Sky','Lagoon','Jade','Lime','Amber','Tangerine','Coral','Rose','Orchid','Plum','Indigo'];
const palettes={
 dark:['#ae9aff','#71adff','#59d8e5','#65dab3','#b8dc68','#f1cc6b','#ffad72','#ff9084','#f58bb6','#e494ee','#c398e9','#8d9cff'],
 light:['#6744c5','#2866af','#07788b','#177a59','#557124','#92670a','#a75518','#bb493e','#ad4374','#99429e','#8051a1','#4b58b0']
};
const paperPalette=['#f2e7ce','#fff8e5','#fff1ce','#302039','#624b64','#8b7080','#f5cadb','#a12553'];
const inkPalette=['#232035','#302942','#413550','#fff0d8','#e4c4d5','#816c87','#603952','#ffaac8'];
const themeNames={dark:'Ink Dark',light:'Paper Light',contrast:'High Contrast',solar:'Solar Light',indigo:'Indigo Dark'};
const editorPalettes={
 contrast:['#08090c','#10131a','#202734','#ffffff','#d9e4fa','#aab7ce','#253f60','#88dcff'],
 solar:['#fdf6e3','#fffaf0','#eee8d5','#263c47','#445963','#829598','#dbeadf','#17645b'],
 indigo:['#161925','#1d2132','#292e45','#f1f2ff','#c3c8e6','#69739d','#323b63','#aebaff']
};
const editorFonts={system:'system-ui',mono:'ui-monospace, monospace',serif:'Georgia, serif',sans:'Arial, sans-serif'};
function nextTheme(theme){
 const modes=Object.keys(themeNames);return modes[(modes.indexOf(theme)+1)%modes.length];
}
function applyAppearance(target,mode){
 const light=['light','solar'].includes(mode);
 const values=editorPalettes[mode]||(light?paperPalette:inkPalette);
 for(const [i,name] of ['bg','surface','raised','ink','muted','line','tint','accent'].entries())target.style.setProperty('--es-'+name,values[i]);
 palettes[light?'light':'dark'].forEach((v,i)=>target.style.setProperty('--es-c'+i,v));
 target.style.setProperty('--es-tone','radial-gradient(color-mix(in srgb,var(--es-ink) 12%,transparent) .65px,transparent .9px)');
 target.style.setProperty('--es-sketch','2px 3px 0 color-mix(in srgb,var(--es-ink) 80%,transparent)');
 for(const [i,name] of [[3,'ink'],[4,'muted'],[5,'line'],[7,'accent']])target.style.setProperty('--es-print-'+name,paperPalette[i]);
 target.style.colorScheme=light?'light':'dark';
}
function tabMarkup(state,esc,action){
 const labels=new Map([...state.config.providers.map(p=>[p.id,p.name]),...(state.s.links||[]).map(p=>[p.id,p.title])]);
 return state.tabs.map((p,i)=>{
  const providerLabel=p.id==='Context'?'Saved items':p.id?.startsWith('Home:')?'Home':labels.get(p.id)||p.id||'Workspace';
  const base=state.s.links?.find(l=>l.id===p.id)?.base||p.id;
  let title=providerLabel;
  if(base==='Google'&&/^https?:/.test(p.url)){
   const u=new URL(p.url),isGoogle=/^(?:www\.)?google\.(?:com|[a-z]{2}|(?:com|co)\.[a-z]{2})$/.test(u.hostname);
   const query=isGoogle&&u.pathname==='/search'?u.searchParams.get('q')?.trim():'';
   if(query)title=query;
   else if(!isGoogle||!['/','/webhp','/search'].includes(u.pathname))
    title=p.title&&p.title!==p.url?p.title:u.hostname;
   if(title!==providerLabel&&base!==p.id)title+=' · '+providerLabel;
  }
  const label=esc(state.s.tabNames?.[p.id]||title);
  return '<span class="live-tab '+(p.id===state.current?'current':'')+'" style="--mark:var(--es-c'+(i%12)+')"><button data-'+action+'="focusTab" data-id="'+p.tabId+'" title="'+label+'">'+label+'</button><button class="close-tab" data-'+action+'="closeTab" data-id="'+p.tabId+'" aria-label="Close '+label+'" title="Close '+label+'">×</button></span>';
 }).join('');
}

const mangaControls=`
 button{font-weight:650;border-radius:3px 7px 4px 6px}
 button:hover{outline:1px solid var(--es-ink);outline-offset:-1px}
 button:focus-visible{outline:2px solid var(--es-accent);outline-offset:2px}
`;

const iconPaths={
 add:'<path d="M12 5v14M5 12h14"/>',
 minus:'<path d="M5 12h14"/>',
 play:'<path d="m8 5 12 7-12 7z"/>',
 move:'<path d="M12 20V4m-5 5 5-5 5 5"/>',
 sidebar:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M9 5v14"/>',
 pdf:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h8"/>',

 search:'<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
 more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
 image:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1"/><path d="m3 16 5-4 4 4 4-5 5 5"/>',
 source:'<path d="M13 5h6v6m0-6-8 8m7 0v6H5V6h6"/>',
 link:'<path d="m10 13 4-4m-7 2-2 2a4 4 0 0 0 6 6l2-2m-2-10 2-2a4 4 0 0 1 6 6l-2 2"/>',
 edit:'<path d="m14 6 4 4M4 20l5-1L20 8l-4-4L5 15z"/>',
 tree:'<circle cx="12" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M12 7v5m-7 5v-5h14v5"/>',
 trash:'<path d="M4 6h16M9 6V3h6v3M6 6l1 14h10l1-14M10 10v6m4-6v6"/>',
 download:'<path d="M12 3v12m-4-4 4 4 4-4M5 16v5h14v-5"/>'
};
function uiIcon(name){
 return '<svg class="es-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+iconPaths[name]+'</svg>';
}
function drawSearchLogo(root=document){
 root.querySelectorAll('[data-search-logo]').forEach(el=>{el.innerHTML=uiIcon('search')});
}

function iconButton(action,label,id,icon,attr='a'){
 return '<button type="button" class="icon-action" data-'+attr+'="'+action+'" data-id="'+id+'" title="'+label+'" aria-label="'+label+'">'+uiIcon(icon)+'</button>';
}


// Read the shared preference before revealing an extension page. Apply changes
// directly so a delayed session-state response cannot repaint an older theme.
function watchAppearance(target,onTheme=()=>{}){
 let revision=0,mode='dark',font={};
 function apply(){
  applyAppearance(target,mode);
  target.style.setProperty('--es-font',editorFonts[font.family]||editorFonts.system);
  target.style.setProperty('--es-size',(font.size||15)+'px');
  onTheme(mode);
 }
 const listener=(changes,area)=>{
  if(area!=='local'||!changes.theme&&!changes.font)return;
  revision++;
  chrome.storage.local.get(['theme','font']).then(read);
 };
 function read(values){
  mode=themeNames[values.theme]?values.theme:'dark';font=values.font||{};apply();
 }
 chrome.storage.onChanged.addListener(listener);
 chrome.storage.local.get(['theme','font']).then(values=>{if(!revision)read(values)},()=>{if(!revision)apply()});

 return ()=>chrome.storage.onChanged.removeListener(listener);
}
if(location.protocol==='chrome-extension:'&&location.host===chrome.runtime.id){
 const root=document.documentElement;
 root.setAttribute('data-theme-loading','');
 watchAppearance(root,()=>root.removeAttribute('data-theme-loading'));
}

function showTopicMenu(parent,event,trigger,topic,run,onClose=()=>{},graph=false){
 const items=[['Edit topic','edit','edit'],['Add subtopic','add','add']];
 if(graph)items.unshift(['Open learning graph','tree','graph']);
 if(/^https?:\/\//i.test(topic.url))items.unshift(['Open source','source','source']);
 if(topic.parent)items.push(['Delete branch','trash','delete']);
 return showActionsMenu(parent,event,trigger,items,action=>run(action,topic),onClose);
}
function showActionsMenu(parent,event,trigger,items,run,onClose=()=>{}){
 event.preventDefault();
 const menu=document.createElement('div');menu.className='clipboard-menu topic-menu';
 menu.setAttribute('role','menu');menu.setAttribute('aria-label','Actions');
 function close(restore=false){
  listener.abort();menu.remove();onClose();
  if(restore)trigger.focus({preventScroll:true});
 }
 const listener=new AbortController();
 for(const [label,icon,action] of items){
  const button=document.createElement('button');
  button.type='button';button.setAttribute('role','menuitem');
  button.innerHTML=uiIcon(icon);button.append(label);
  button.onclick=()=>{close(true);run(action)};
  menu.append(button);
 }
 menu.onkeydown=e=>{
  if(e.key==='Escape'||e.key==='Tab'){if(e.key==='Escape')e.preventDefault();close(true);return}
  const buttons=[...menu.children];
  const index=buttons.indexOf(e.target);
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();buttons[(index+buttons.length+(e.key==='ArrowDown'?1:-1))%buttons.length].focus();
  }
 };
 parent.append(menu);
 const {clientX:x,clientY:y}=event;
 placeMenu(menu,x||y?{left:x,top:y,bottom:y}:trigger.getBoundingClientRect());
 const options={capture:true,signal:listener.signal};
 if(parent instanceof ShadowRoot){
  // Outside the closed shadow root, the path exposes only the sidebar host.
  document.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(parent.host))close()},options);
  parent.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(menu))close()},options);
 }else document.addEventListener('pointerdown',e=>{if(!e.composedPath().includes(menu))close()},options);
 window.addEventListener('resize',()=>close(),{signal:listener.signal});
 menu.firstElementChild.focus({preventScroll:true});
 return close;
}

function renderUndo(container,undo,run){
 container.replaceChildren();
 if(!undo||undo.until<=Date.now())return;
 const button=document.createElement('button');button.type='button';button.textContent='Undo delete';
 button.onclick=run;container.append(button);
 setTimeout(()=>button.remove(),Math.max(0,undo.until-Date.now()));
}


function showKeyboardHelp(config,parent=document.body){
 const dialog=document.createElement('dialog');dialog.className='note-dialog sidebar-editor';
 const heading=document.createElement('h2');heading.textContent='Keyboard shortcuts';dialog.append(heading);
 const list=document.createElement('dl');
 for(const [label,key] of [
  ['Search selection',config.searchKey],['Send selection to assistant',config.llmKey],['Open search / assistant','Alt+1 / Alt+2'],
  ['Find in current view','/'],['Edit topic','F2'],['Save note','Ctrl/Cmd+Enter'],['PDF pages','← / →'],['Close menu','Escape']
 ]){
  const term=document.createElement('dt'),value=document.createElement('dd');term.textContent=label;value.textContent=key;list.append(term,value);
 }
 const button=document.createElement('button');button.textContent='Close';button.onclick=()=>dialog.close();
 dialog.append(list,button);parent.append(dialog);dialog.onclose=()=>dialog.remove();dialog.showModal();
}
