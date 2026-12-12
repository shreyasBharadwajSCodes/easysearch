// Session storage survives service-worker suspension and clears on browser restart.
const tabKey=id=>'workspace:'+id;
async function binding(id){
 const value=(await chrome.storage.session.get(tabKey(id)))[tabKey(id)];
 return typeof value==='string'?{sid:value}:value;
}
async function bind(id,sid,provider,win){
 await chrome.storage.session.set({[tabKey(id)]:{sid,provider,win}});
}
async function activatePage(source,s,provider,url,navigate){
 const entries=await chrome.storage.session.get(null);
 const match=Object.entries(entries).find(([k,b])=>k.startsWith('workspace:')&&b.sid===s.id&&b.provider===provider&&b.win===source.windowId);
 let tab=match&&await chrome.tabs.get(Number(match[0].slice(10))).catch(()=>null);
 if(tab){
  const options={active:true};
  if(navigate&&tab.url!==url)options.url=url;
  await chrome.tabs.update(tab.id,options);
  if(tab.groupId>=0)await chrome.tabGroups.update(tab.groupId,{collapsed:false}).catch(()=>{});
  return;
 }
 tab=await chrome.tabs.create({windowId:source.windowId,index:source.index+1,url,active:true});
 await bind(tab.id,s.id,provider,source.windowId);
 const peers=(await openPages(s.id,source.windowId)).filter(p=>p.tabId!==tab.id);
 const peer=peers.length?await chrome.tabs.get(peers[0].tabId).catch(()=>null):null;
 const groupId=await chrome.tabs.group(peer?.groupId>=0?{tabIds:[tab.id],groupId:peer.groupId}:{tabIds:peer?[peer.id,tab.id]:[tab.id]});
 await chrome.tabGroups.update(groupId,{title:s.name,collapsed:false});

}

async function openPages(sessionId,windowId){
 const [bindings,tabs]=await Promise.all([chrome.storage.session.get(null),chrome.tabs.query({windowId})]);
 return tabs.filter(t=>bindings[tabKey(t.id)]?.sid===sessionId)
  .map(t=>({tabId:t.id,id:bindings[tabKey(t.id)].provider,active:t.active,url:t.url,title:t.title}));
}

async function adoptGroupedTab(id,tab){
 if(tab.groupId<0)return;
 const peers=await chrome.tabs.query({groupId:tab.groupId});
 const bindings=await chrome.storage.session.get(null);
 const owner=peers.filter(p=>p.id!==id).map(p=>bindings[tabKey(p.id)]).find(b=>b?.sid);
 const previous=bindings[tabKey(id)];
 if(!owner||previous?.sid===owner.sid)return;
 await bind(id,owner.sid,crypto.randomUUID(),tab.windowId);
}
