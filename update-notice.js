(()=>{
 const version=chrome.runtime.getManifest().version;
 const notice=document.createElement('aside');
 notice.className='extension-update';
 notice.hidden=true;
 const message=document.createElement('span');
 message.setAttribute('role','status');
 const action=document.createElement('button');
 action.type='button';
 notice.append(message,action);
 document.querySelector('main').prepend(notice);

 function render(update){
  notice.hidden=update?.forVersion!==version;
  if(notice.hidden)return;
  const pending=update.version!==version;
  message.textContent=pending?'EasySearch '+update.version+' is ready to install.':'EasySearch updated to '+version+'.';
  action.textContent=pending?'Update now':'Dismiss';
  action.disabled=false;
  action.onclick=async()=>{
   if(pending&&!confirm('Save any open edits before updating. Reload EasySearch now?'))return;
   action.disabled=true;
   try{
    const op=pending?'applyExtensionUpdate':'dismissExtensionUpdate';
    const response=await chrome.runtime.sendMessage({op,version:update.version});
    if(!response?.ok)throw Error(response?.error||'Could not change the update notice.');
   }catch(error){
    message.textContent=error.message;
    action.disabled=false;
   }
  };
 }
 chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&changes.extensionUpdate)render(changes.extensionUpdate.newValue);
 });
 chrome.storage.local.get('extensionUpdate').then(({extensionUpdate})=>render(extensionUpdate)).catch(console.error);
})();
