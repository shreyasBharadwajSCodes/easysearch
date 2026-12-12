// This one-time reset belongs to the requested unpacked installation only.
// Chromium derives an unpacked extension's ID from its absolute project path.
async function resetRequestedWorkspace(){
 if(chrome.runtime.id!=='hmolidhhncbgdncfmjhnaiaknfjmopjp')return;
 if((await chrome.storage.local.get('resetFor050')).resetFor050)return;
 await imageStore('clear');
 const keys=Object.keys(await chrome.storage.session.get(null)).filter(k=>k.startsWith('workspace:'));
 if(keys.length)await chrome.storage.session.remove(keys);
 await chrome.storage.local.set({sessions:[],last:null,resetFor050:true});
}
function sessionAssets(s){
 return [...s.nodes,...s.context].flatMap(item=>[item.asset||item.image,...(item.pictures||[]).map(p=>p.id),...(item.media||[]).map(m=>m.asset),...inlineAssetIds(item)]).filter(Boolean);
}
async function cleanAssets(candidates,sessions){
 const retained=new Set(sessions.flatMap(s=>[...sessionAssets(s),...deletedAssets(s)]));
 await Promise.all([...new Set(candidates)].filter(id=>id&&!retained.has(id)).map(id=>imageStore('delete',id)));
}
async function deleteResearchSession(s,sessions){
 const remaining=sessions.filter(other=>other.id!==s.id);
 if(!remaining.length)remaining.push(session('My research'));
 const next=remaining[0];
 const bindings=await chrome.storage.session.get(null);
 const keys=Object.entries(bindings).filter(([k,b])=>k.startsWith('workspace:')&&(b.sid||b)===s.id).map(([k])=>k);
 // Retire the bindings before publishing the new session list so late tab
 // updates cannot put the deleted session back into the workspace.
 if(keys.length)await chrome.storage.session.remove(keys);
 await chrome.storage.local.set({sessions:remaining,last:next.id});
 await cleanAssets([...sessionAssets(s),...deletedAssets(s)],remaining);
 return next;
}

function undoableDelete(s,kind,items,extra={}){
 if(items.length)s.undo={kind,items,...extra,until:Date.now()+12000};
}
function restoreDeletion(s){
 const u=s.undo;
 if(!u||u.until<=Date.now())throw Error('The undo window has expired.');
 if(u.kind==='nodes'&&!s.nodes.some(node=>node.id===u.parent))throw Error('The parent topic has already been deleted.');
 for(const {index,value} of u.items)s[u.kind].splice(Math.min(index,s[u.kind].length),0,value);
 if(u.kind==='nodes'){
  const ids=new Set(s.nodes.map(n=>n.id));
  (s.edges??=[]).push(...u.edges.filter(e=>ids.has(e.from)&&ids.has(e.to)&&!s.edges.some(x=>x.from===e.from&&x.to===e.to)));s.topic=u.root||u.items[0].value.id;
 }
 delete s.undo;
}
function deletedAssets(s){
 const u=s.undo;
 return u&&u.kind!=='history'?sessionAssets({nodes:u.items.map(i=>i.value),context:[]}):[];
}
