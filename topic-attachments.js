const topicLinkField='<label>Web links<textarea name="mediaLinks" rows="2" placeholder="One URL per line"></textarea></label>';
const topicFileFields='<fieldset class="topic-files"><legend>Attachments</legend><label>Local files<input type="file" name="mediaFiles" multiple></label></fieldset>';
const topicAttachmentFields=topicLinkField+topicFileFields;

async function readTopicAttachments(form){
 const links=form.elements.mediaLinks.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const files=[...form.elements.mediaFiles.files];
 if(files.reduce((total,file)=>total+file.size,0)>24*1024**2)throw Error('Attach up to 24 MB of local files per save, or add web links.');
 const attachments=await Promise.all(files.map(file=>new Promise((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve({name:file.name,mime:file.type,data:reader.result.split(',')[1]});
  reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file);
 })));
 return {links,attachments,removedMedia:[...form.querySelectorAll('[name=removeAttachment]:checked')].map(x=>x.value)};
}
function listTopicAttachments(form,topic){
 const files=form.querySelector('.topic-files'),links=form.querySelector('.topic-links');
 for(const item of topic.media||[]){
  const label=document.createElement('label'),row=document.createElement('span'),input=document.createElement('input');
  input.type='checkbox';input.name='removeAttachment';input.value=item.id||item.url;
    if(item.url){
   const link=document.createElement('a');link.href=item.url;link.target='_blank';link.rel='noopener';
   link.textContent=item.caption||'Open attachment';label.append(link);
  }
  row.append(input,' Remove '+(item.caption||item.url||'attachment'));label.append(row);(item.url&&links?links:files).append(label);
 }
}
