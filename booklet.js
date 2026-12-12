async function mountBooklet({body,s,esc,req,notice}){
 const urls=[],views=[];
 const ordered=[];
 function walk(parent,depth){
  for(const node of s.nodes.filter(n=>n.parent===parent)){
   ordered.push({node,depth});walk(node.id,depth+1);
  }
 }
 walk(null,0);
 body.innerHTML='<div class="book-actions"><button class="primary" id="print-note">Print / Save as PDF</button><button data-a="page" data-id="Graph">Back to graph</button></div><div class="book"><h2>'+esc(s.name)+'</h2><ol>'+ordered.map(({node})=>'<li><a href="#note-'+node.id+'">'+esc(node.title)+'</a></li>').join('')+'</ol></div>';
 const book=body.querySelector('.book');
 for(const [index,{node,depth}] of ordered.entries()){
  const section=document.createElement('section');section.id='note-'+node.id;section.className='book-section';
  const related=(s.edges||[]).filter(e=>e.from===node.id).map(e=>s.nodes.find(n=>n.id===e.to)).filter(Boolean);
  section.innerHTML='<small>Section '+(index+1)+(depth?' · '+esc(s.nodes.find(n=>n.id===node.parent)?.title):'')+'</small><h3>'+esc(node.title)+'</h3><p class="note-text">'+esc(node.text)+'</p><div class="figures"></div>'+
   (node.url?'<a class="note-source">Source</a>':'')+related.map(n=>'<a class="note-link" href="#note-'+n.id+'">↗ '+esc(n.title)+'</a>').join('')+
   '<button class="edit-note">Edit topic</button><dialog class="note-dialog"><form><label>Title<input name="title" required></label><label>Notes</label>'+noteField+'<label>Add pictures<input type="file" accept="image/*" multiple></label><div class="picture-fields"></div><button type="button" class="cancel">Cancel</button> <button class="primary">Save</button></form></dialog>';
  if(node.html)section.querySelector('.note-text').outerHTML='<div class="note-text"></div>';
  book.append(section);
  if(node.html){const view=showNote(section.querySelector('.note-text'),node);views.push(view);await view.ready}
  const source=section.querySelector('.note-source');if(source&&/^https?:\/\//i.test(node.url))source.href=node.url;
  for(const media of node.media||[]){
   if(!/^https?:\/\//i.test(media.url))continue;
   const link=document.createElement('a');link.className='note-link';link.href=media.url;link.textContent=media.caption||'Open media';section.querySelector('.figures').after(link);
  }
  const dialog=section.querySelector('dialog'),form=dialog.querySelector('form');
  async function showPictures(){
   const figures=section.querySelector('.figures');figures.replaceChildren();
   for(const media of node.media||[]){
    if(media.kind!=='img'||!/^https?:\/\//i.test(media.url))continue;
    const image=new Image();image.src=media.url;image.alt=media.caption||node.title;figures.append(image);
   }
   for(const picture of [...((node.asset||node.image)?[{id:node.asset||node.image}]:[]),...(node.pictures||[]),...(node.media||[]).filter(item=>item.asset&&item.kind==='img').map(item=>({id:item.asset,caption:item.caption}))]){
    const value=await imageStore('get',picture.id);
    const blob=typeof value==='string'&&value.startsWith('data:image/')?await (await fetch(value)).blob():value;
    if(!(blob instanceof Blob)||!blob.type.startsWith('image/'))continue;
    const figure=document.createElement('figure'),image=new Image(),caption=document.createElement('figcaption');
    const url=URL.createObjectURL(blob);urls.push(url);image.src=url;image.alt=picture.caption||node.title;
    caption.textContent=picture.caption||'';figure.append(image,caption);figures.append(figure);
   }
  }
  let noteValue;
  const edit=()=>{
   form.reset();form.elements.title.value=node.title;noteValue=mountRichNote(form,node,notice);
   form.querySelector('.picture-fields').innerHTML=(node.pictures||[]).map(p=>'<label>Caption<input data-caption="'+p.id+'" value="'+esc(p.caption)+'"></label><label><input type="checkbox" value="'+p.id+'"> Remove picture</label>').join('');
   if(!dialog.open)dialog.showModal();
  };
  section.querySelector('.edit-note').onclick=edit;
  section.ondblclick=e=>{if(!e.target.closest('dialog,a,button'))edit()};
  dialog.onclose=()=>noteValue?.dispose();
  form.querySelector('.cancel').onclick=()=>dialog.close();
  form.onsubmit=async e=>{
   e.preventDefault();const added=[],submit=form.querySelector('[type=submit],button.primary');submit.disabled=true;let saved=false;
   try{
    for(const file of form.querySelector('[type=file]').files){
     if(!file.type.startsWith('image/'))throw Error('Choose an image file.');
     const id=crypto.randomUUID();await imageStore('put',file,id);added.push({id,caption:file.name});
    }
    const removed=[...form.querySelectorAll(':checked')].map(el=>el.value);
    const captions=Object.fromEntries([...form.querySelectorAll('[data-caption]')].map(el=>[el.dataset.caption,el.value]));
    const state=await req('noteEdit',{id:node.id,title:form.elements.title.value,...noteValue(),added,removed,captions});
    saved=true;dialog.close();const offset=scrollY;
    await mountBooklet({body,s:state.s,esc,req,notice});urls.forEach(URL.revokeObjectURL);views.forEach(v=>v.dispose());window.scrollTo(0,offset);
   }catch(error){if(!saved)await cleanDraftPictures(added);notice(error.message)}finally{submit.disabled=false}
  };
  await showPictures();
 }
 body.querySelector('#print-note').onclick=async()=>{
  await Promise.allSettled([...book.querySelectorAll('img')].map(image=>image.decode()));
  window.print();
 };
}

async function cleanDraftPictures(pictures){await Promise.allSettled(pictures.map(p=>imageStore('delete',p.id)))}
