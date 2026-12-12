const noteTags=new Set('A B STRONG I EM U S STRIKE H1 H2 H3 H4 P DIV SPAN BR UL OL LI BLOCKQUOTE PRE CODE TABLE THEAD TBODY TFOOT TR TD TH IMG FIGURE FIGCAPTION SECTION FONT'.split(' '));
const noteToolbar='<div class="note-tools" aria-label="Formatting"><select data-format="fontName" aria-label="Note font"><option value="">Font</option><option>Arial</option><option>Georgia</option><option>Verdana</option><option>Courier New</option></select><select data-format="fontSize" aria-label="Note size"><option value="">Size</option>'+[12,14,16,18,24,32,48].map((n,i)=>'<option value="'+(i+1)+'">'+n+' px</option>').join('')+'</select><select data-format="formatBlock" aria-label="Text style"><option value="">Style</option><option value="p">Paragraph</option><option value="h2">Heading</option><option value="h3">Subheading</option></select>'+[['bold','B','Bold'],['italic','I','Italic'],['underline','U','Underline'],['strikeThrough','S','Strikethrough'],['insertUnorderedList','List','List'],['removeFormat','Clear','Clear formatting'],['undo','↶','Undo'],['redo','↷','Redo']].map(([cmd,mark,label])=>'<button type="button" data-note="'+cmd+'" title="'+label+'" aria-label="'+label+'">'+mark+'</button>').join('')+'<select data-insert aria-label="Insert"><option value="">Insert</option><option value="image">Image</option><option value="link">Link</option><option value="table">Table</option><option value="row">Table row</option><option value="column">Table column</option><option value="file">File</option></select><input hidden type="file" class="inline-file" multiple></div>';
const noteField=noteToolbar+'<div class="rich-note" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Notes"></div>';
function cleanNote(html,pasting=false){
 const input=new DOMParser().parseFromString(html,'text/html'),output=document.createElement('div');
 function take(node,parent){
  if(node.nodeType===3){parent.append(document.createTextNode(node.textContent));return}
  if(node.nodeType!==1||['SCRIPT','STYLE','IFRAME','OBJECT','SVG','NOSCRIPT'].includes(node.tagName))return;
  if(!noteTags.has(node.tagName)){for(const child of node.childNodes)take(child,parent);return}
  const element=document.createElement(node.tagName==='FONT'?'span':node.tagName==='SECTION'&&(pasting||!node.hasAttribute('data-capture'))?'div':node.tagName);
  const attrs={IMG:['src','alt','width','data-note-asset'],A:['href','data-note-asset'],SECTION:['data-capture'],TD:['colspan','rowspan'],TH:['colspan','rowspan']};
  for(const attr of attrs[node.tagName]||[]){
   const value=node.getAttribute(attr);if(!value||attr==='src'&&!pasting&&node.hasAttribute('data-note-asset'))continue;
   if(['src','href'].includes(attr)&&!/^https?:\/\//i.test(value)&&!(attr==='src'&&/^data:image\/(png|jpeg|gif|webp);base64,/i.test(value)))continue;
   if(attr.startsWith('data-')&&(pasting||!/^[a-f\d-]{36}$/i.test(value)))continue;
   if(['colspan','rowspan','width'].includes(attr)&&(!/^\d{1,4}$/.test(value)||Number(value)>1600))continue;
   element.setAttribute(attr,value);
  }
  const family=(node.style.fontFamily||node.getAttribute('face')||'').split(',')[0].replace(/['"]/g,'').trim();
  if(['Arial','Georgia','Verdana','Courier New','system-ui','monospace','serif','sans-serif'].includes(family))element.style.fontFamily=family;
  const size=parseFloat(node.style.fontSize)*(node.style.fontSize.endsWith('pt')?4/3:1)||[0,12,14,16,18,24,32,48][Number(node.getAttribute('size'))];
  if(size>=8&&size<=72&&(!node.style.fontSize||/^(\d*\.)?\d+(px|pt)$/.test(node.style.fontSize)))element.style.fontSize=Math.round(size)+'px';
  for(const [prop,pattern] of [['fontWeight',/^(bold|[5-9]00)$/],['fontStyle',/^italic$/],['textDecorationLine',/^(line-through|underline)( (line-through|underline))?$/]]){
   if(pattern.test(node.style[prop]))element.style[prop]=node.style[prop];
  }
  if(node.tagName==='IMG'&&!element.hasAttribute('src')&&!element.hasAttribute('data-note-asset'))return;
  if(node.tagName==='A'){element.target='_blank';element.rel='noopener'}
  for(const child of node.childNodes)take(child,element);
  parent.append(element);
 }
 for(const node of input.body.childNodes)take(node,output);
 return output.innerHTML;
}
async function resolveNoteAssets(surface,urls){
 for(const el of surface.querySelectorAll('[data-note-asset]')){
  const value=await imageStore('get',el.dataset.noteAsset);if(!el.isConnected)continue;
  const url=value instanceof Blob?URL.createObjectURL(value):typeof value==='string'&&value.startsWith('data:image/')?value:'';
  if(!url)continue;
  if(value instanceof Blob)urls.push(url);
  if(el.localName==='img')el.src=url;
  else{el.href=url;el.download=el.textContent}
 }
}
function showNote(surface,topic){
 const urls=[];
 if(topic?.html)surface.innerHTML=cleanNote(topic.html);else surface.textContent=topic?.text||'';
 const ready=resolveNoteAssets(surface,urls);
 return {ready,dispose(){urls.forEach(URL.revokeObjectURL)}};
}
function readFileURL(file){
 return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file)});
}
function mountRichNote(form,topic,report){
 const edit=form.querySelector('.rich-note'),tools=form.querySelector('.note-tools'),picker=tools.querySelector('.inline-file');
 const view=showNote(edit,topic);view.ready.catch(e=>report(e.message));
 let range;
 function remember(){
  const selection=getSelection();
  if(selection.rangeCount&&edit.contains(selection.getRangeAt(0).commonAncestorContainer))range=selection.getRangeAt(0).cloneRange();
 }
 function restore(){
  edit.focus();const sel=getSelection();
  if(range&&edit.contains(range.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(range)}
  else{sel.selectAllChildren(edit);sel.collapseToEnd()}
 }
 const execute=(command,value)=>{restore();document.execCommand(command,false,value);updateMarks()};
 async function insertFiles(files){
  try{
   for(const file of files){
    if(!/^image\/(png|jpeg|gif|webp)$/.test(file.type)){
     const attachments=form.querySelector('[name=mediaFiles]');
     if(!attachments||file.size+Array.from(attachments.files).reduce((n,f)=>n+f.size,0)>24*1024**2){report('Use Attachments for files up to 24 MB per save.');continue}
     const transfer=new DataTransfer();for(const existing of attachments.files)transfer.items.add(existing);transfer.items.add(file);attachments.files=transfer.files;continue;
    }
    if(file.size>2*1024**2){report('Use Attachments for images larger than 2 MB.');continue}
    const image=document.createElement('img');image.alt=file.name||'Image';image.src=await readFileURL(file);
    execute('insertHTML',image.outerHTML);
   }
  }catch(error){report(error.message)}
 }
 function updateMarks(){
  remember();
  for(const button of tools.querySelectorAll('[data-note]')){
   if(['bold','italic','underline','strikeThrough','insertUnorderedList'].includes(button.dataset.note))
    button.setAttribute('aria-pressed',String(document.queryCommandState(button.dataset.note)));
  }
 }
 edit.addEventListener('keyup',updateMarks);edit.addEventListener('mouseup',updateMarks);
 edit.onpaste=event=>{
  event.preventDefault();remember();
  const data=event.clipboardData,html=data.getData('text/html'),text=data.getData('text/plain');
  if(html){
   const safe=cleanNote(html,true);execute('insertHTML',safe);
   if(/<img[ >]/i.test(safe))return;
  }else if(text)execute('insertText',text);
  if(data.files.length)insertFiles([...data.files]);
 };
 edit.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()};
 edit.ondrop=e=>{
  if(!e.dataTransfer.files.length)return;
  e.preventDefault();const point=document.caretPositionFromPoint?.(e.clientX,e.clientY);
  if(point&&edit.contains(point.offsetNode)){range=document.createRange();range.setStart(point.offsetNode,point.offset);range.collapse(true)}
  else remember();
  insertFiles([...e.dataTransfer.files]);
 };
 edit.oncontextmenu=e=>{
  const img=e.target.closest('img');if(!img||!edit.contains(img))return;
  e.preventDefault();
  const alt=prompt('Image alt text',img.alt);if(alt===null)return;img.alt=alt;
  const width=prompt('Image width in pixels (blank for original)',img.getAttribute('width')||'');
  if(width!==null){if(/^\d{1,4}$/.test(width)&&Number(width)<=1600)img.width=Number(width);else if(!width)img.removeAttribute('width')}
  const caption=prompt('Caption',img.closest('figure')?.querySelector('figcaption')?.textContent||'');
  if(caption!==null){
   let figure=img.closest('figure');if(!figure){figure=document.createElement('figure');img.before(figure);figure.append(img)}
   figure.querySelector('figcaption')?.remove();const label=document.createElement('figcaption');label.textContent=caption;figure.append(label);
  }
 };
 edit.onkeydown=e=>{
  if(e.target.localName!=='img')return;
  if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();e.target.remove()}
  if(e.altKey&&['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();
   const node=e.target.closest('figure')||e.target,sibling=e.key==='ArrowUp'?node.previousElementSibling:node.nextElementSibling;
   if(sibling){if(e.key==='ArrowUp')sibling.before(node);else sibling.after(node);e.target.focus()}
  }
 };
 function makeImagesFocusable(){for(const img of edit.querySelectorAll('img'))if(!img.hasAttribute('tabindex'))img.tabIndex=0}
 const observer=new MutationObserver(makeImagesFocusable);observer.observe(edit,{childList:true,subtree:true});makeImagesFocusable();
 picker.onchange=()=>{insertFiles([...picker.files]);picker.value=''};
 tools.onpointerdown=e=>{remember();if(e.target.closest('button'))e.preventDefault()};
 tools.onclick=e=>{const command=e.target.closest('[data-note]')?.dataset.note;if(command)execute(command)};
 tools.onchange=e=>{
  const value=e.target.value;if(!value)return;
  if(e.target.dataset.format)execute(e.target.dataset.format,value);
  else if(e.target.hasAttribute('data-insert')){
   if(value==='image'||value==='file'){picker.accept=value==='image'?'image/*':'';picker.click()}
   if(value==='link'){
    const url=prompt('Web link');
    if(url&&/^https?:\/\//i.test(url)){
     if(range&&!range.collapsed)execute('createLink',url);
     else{const link=document.createElement('a');link.href=url;link.textContent=url;execute('insertHTML',link.outerHTML)}
    }
   }
   if(value==='row'||value==='column'){
    const cell=(range?.startContainer.nodeType===1?range.startContainer:range?.startContainer.parentElement)?.closest('td,th');
    if(!cell){report('Place the caret inside a table.');e.target.selectedIndex=0;return}
    const row=cell.parentElement,table=row.closest('table');
    if(value==='row'){
     const next=document.createElement('tr');
     for(const previous of row.cells){const td=document.createElement('td');td.append(document.createElement('br'));next.append(td)}
     row.after(next);
    }else for(const line of table.rows){
     const next=document.createElement(line.cells[cell.cellIndex]?.localName||'td');
     next.append(document.createElement('br'));
     const target=line.cells[cell.cellIndex];if(target)target.after(next);else line.append(next);
    }
   }
   if(value==='table')execute('insertHTML','<table><tbody><tr><th>Heading</th><th>Heading</th></tr><tr><td>Data</td><td>Data</td></tr></tbody></table><p><br></p>');
  }
  e.target.selectedIndex=0;
 };
 const initial=cleanNote(edit.innerHTML);
 const read=()=>{
  const html=cleanNote(edit.innerHTML),same=html===initial;
  return {text:same?topic?.text||'':edit.innerText,html:same&&topic?.html?topic.html:html,baseHtml:topic?.html||'',baseText:topic?.text||''};
 };
 read.dispose=()=>{observer.disconnect();view.dispose()};
 read.dirty=()=>cleanNote(edit.innerHTML)!==initial;
 return read;
}
