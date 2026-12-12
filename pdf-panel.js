drawSearchLogo();
const capture=document.querySelector('#capture'),status=document.querySelector('#status');
async function activeTab(){return (await chrome.tabs.query({active:true,currentWindow:true}))[0]}
async function refresh(){
 const tab=await activeTab();
 document.querySelector('#document').textContent=tab?.title||'Current document';
  const source=tab?.url||'',key='pdf-source:'+tab?.id;
 const known=/^(https?|file):/.test(source)&&/\.pdf(?:$|[?#])/i.test(source)||(await chrome.storage.session.get(key))[key]===source.split('#')[0];
 capture.disabled=!known;
 status.textContent=capture.disabled?'Switch to a PDF tab or choose a local file.':'';
}
capture.onclick=async()=>{
 try{
  const tab=await activeTab(),result=await chrome.runtime.sendMessage({op:'capturePanelPDF',tabId:tab.id});
  if(result?.error)throw Error(result.error);
 }catch(error){status.textContent=error.message}
};
chrome.tabs.onActivated.addListener(refresh);
chrome.tabs.onUpdated.addListener((id,info)=>{if(info.url||info.title)refresh()});
refresh();

document.querySelector('#collapse').onclick=async()=>{
 try{
  if(chrome.sidePanel.close){
   const tab=await activeTab();
   await chrome.sidePanel.close({tabId:tab.id});
  }else window.close();
 }catch{window.close()}
};

document.querySelector('#pdf-local').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 const id=crypto.randomUUID();e.target.value='';
 try{
  status.textContent='Opening PDF…';await imageStore('put',file,id);
  const tab=await activeTab(),result=await chrome.runtime.sendMessage({op:'capturePanelPDF',tabId:tab.id,asset:id,name:file.name});
  if(result?.error)throw Error(result.error);
 }catch(error){await imageStore('delete',id);status.textContent=error.message}
};
