// Reserve space for EasySearch without moving the browser viewport. Fixed site
// controls need their own inset because they ignore the root element's margin.
function fitResearchPage(host,home,initiallyCollapsed){
 let collapsed=initiallyCollapsed;
 const html=document.documentElement;
 const style=document.createElement('style');
 const narrow=matchMedia('(max-width: 800px)');
 const rules=new Map();
 let frame=0,scanAll=true;
 const pending=new Set();
 function schedule(all=false){
  scanAll||=all;
  if(!frame)frame=requestAnimationFrame(layout);
 }
 function layout(){
  frame=0;
  const side=collapsed||narrow.matches?0:Math.min(312,Math.round(innerWidth*.26));
  const top=42;
  host.style.setProperty('--es-side',side+'px');
  host.style.setProperty('--es-bar',top+'px');
  // Measure the site's own declarations, never our previous corrections.
  style.disabled=true;
  const width=html.clientWidth,height=innerHeight;
  const available=width-side,vertical=height-top;
  const previous=new Set(rules.keys());
  const candidates=scanAll?[...document.body.querySelectorAll('*')]:[...new Set([...pending,...previous])];
  candidates.push(document.body);
  scanAll=false;pending.clear();
  for(const el of candidates){
   if(!el.isConnected){rules.delete(el);continue}
   if(!(el instanceof HTMLElement)||el===host)continue;
   const css=getComputedStyle(el),rect=el.getBoundingClientRect();
   const fixed=css.position==='fixed'&&!el.offsetParent;
   const decl=[];
   if(fixed){
    // A site can pin its controls from either edge. Keep right/bottom
    // anchors intact and shift only the edges occupied by the workspace.
    const anchors=el.computedStyleMap();
    const left=anchors.get('left').toString()!=='auto',above=anchors.get('top').toString()!=='auto';
    // Preserve a positioned app's own rails and header offsets, too.
    // A right-anchored composer keeps its existing right gutter.
    const leftGap=left?Math.max(0,rect.left):0;
    const rightGap=anchors.get('right').toString()==='auto'?0:Math.max(0,width-rect.right);
    const topGap=above?Math.max(0,rect.top):0;
    const bottomGap=anchors.get('bottom').toString()==='auto'?0:Math.max(0,height-rect.bottom);
    const maxW=Math.max(0,available-leftGap-rightGap),maxH=Math.max(0,vertical-topGap-bottomGap);
    if(left&&side&&rect.left>=0&&rect.left<available)decl.push('left:'+(parseFloat(css.left)+side)+'px');
    if(above&&rect.top>=0&&rect.top<vertical)decl.push('top:'+(parseFloat(css.top)+top)+'px');
    if(rect.width>maxW||rect.height>maxH)decl.push('box-sizing:border-box');
    if(rect.width>maxW&&maxW>0)decl.push('max-width:'+maxW+'px','min-width:0');
    if(rect.height>maxH&&maxH>0)decl.push('max-height:'+maxH+'px','min-height:0');
   }else{
    // Viewport-sized app shells (including 100dvh chat layouts) otherwise
    // extend behind the right/bottom edges. Leave intrinsically long articles alone.
    if(rect.width>=width-1&&rect.width>available&&css.display!=='inline')
     decl.push('box-sizing:border-box','max-width:100%','min-width:0');
    if(Math.abs(rect.height-height)<=1&&rect.height>vertical)
     decl.push('box-sizing:border-box','height:'+vertical+'px','min-height:0');
    if(css.position==='sticky'&&css.top==='0px'&&el.closest('body')&&getComputedStyle(html).overflowY!=='hidden'){
     let scrollParent=el.parentElement;
     while(scrollParent&&scrollParent!==document.body&&!/(auto|scroll|hidden)/.test(getComputedStyle(scrollParent).overflowY))scrollParent=scrollParent.parentElement;
     if(scrollParent===document.body)decl.push('top:'+top+'px');
    }
   }
   if(decl.length){
    const id=rules.get(el)?.id||crypto.randomUUID();
    el.setAttribute('data-easysearch-fit',id);rules.set(el,{id,decl});
   }else if(rules.delete(el))el.removeAttribute('data-easysearch-fit');
  }
  style.textContent='html:root{box-sizing:border-box!important;margin-left:'+side+'px!important;margin-top:'+top+'px!important;width:calc(100% - '+side+'px)!important;min-width:0!important}'+
   [...rules.values()].map(({id,decl})=>'[data-easysearch-fit="'+id+'"]{'+decl.join('!important;')+'!important}').join('\n');
  style.disabled=false;
 }
 document.documentElement.append(style);
 const observer=new MutationObserver(records=>{
  for(const record of records){
   if(record.target===style||record.target===host)continue;
   if(record.type==='attributes')pending.add(record.target);
   for(const el of record.addedNodes)if(el.nodeType===1&&el!==host&&el!==style){pending.add(el);for(const child of el.querySelectorAll('*'))pending.add(child)}
  }
  if(pending.size)schedule();
 });
 if(!home)observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden','open']});
 const resize=()=>schedule(true);
 window.addEventListener('resize',resize);
 layout();
 return {setCollapsed(value){if(value!==collapsed){collapsed=value;schedule(true)}},release(){observer.disconnect();window.removeEventListener('resize',resize);cancelAnimationFrame(frame);style.remove();for(const el of rules.keys())el.removeAttribute('data-easysearch-fit')}};
}
