// Distances are in unscaled canvas pixels. Manual positions override the tree layout.
function graphLayout(nodes){
 const points=new Map();let row=0;
 function place(n,depth){
  const children=nodes.filter(x=>x.parent===n.id);
  const ys=children.map(x=>place(x,depth+1));
  const y=ys.length?(ys[0]+ys.at(-1))/2:56+row++*106;
  points.set(n.id,n.position||{x:48+depth*256,y});return y;
 }
 place(nodes.find(n=>!n.parent),0);return points;
}
function mountCanvas({board,s,esc,zoom,connect,select,position,addChild,edit,topicMenu}){
 const points=graphLayout(s.nodes);
 const edges=[...s.nodes.filter(n=>n.parent).map(n=>({from:n.parent,to:n.id})),...(s.edges||[]).map(e=>({...e,cross:true}))];
 board.innerHTML='<div class="sheet"><svg class="wires" aria-hidden="true"></svg>'+s.nodes.map((n,i)=>'<div class="tile '+(n.id===s.topic?'chosen':'')+'" data-node="'+n.id+'" style="--mark:var(--es-c'+(n.color??i%12)+')"><button class="node-title" title="'+esc(n.title)+'"><i>◇</i><span class="node-copy"><strong>'+esc(n.title)+'</strong>'+(n.text?'<small>'+esc(n.text.trim().slice(0,160))+'</small>':'')+((n.media?.length||n.pictures?.length||n.asset||n.image||n.video)?'<small class="media-badge" title="Contains media">'+uiIcon(n.video||n.media?.some(m=>m.kind!=='img')?'play':'image')+'</small>':'')+'</span></button><button class="tile-edit" title="Edit topic" aria-label="Edit topic">'+uiIcon('edit')+'</button><button class="port"  title="Add child to '+esc(n.title)+'" aria-label="Add child to '+esc(n.title)+'">＋</button></div>').join('')+'</div>';
 const sheet=board.firstChild,tiles=[...sheet.querySelectorAll('.tile')];
 sheet.style.zoom=zoom;
 function paint(){
  let w=0,h=0;
  for(const tile of tiles){
   const p=points.get(tile.dataset.node);tile.style.left=p.x+'px';tile.style.top=p.y+'px';w=Math.max(w,p.x+250);h=Math.max(h,p.y+130);
  }
  sheet.style.width=w+'px';sheet.style.height=h+'px';
  sheet.querySelector('.wires').innerHTML='<defs>'+['tree','cross'].map(k=>'<marker id="'+k+'" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path fill="var(--es-'+(k==='tree'?'muted':'c2')+')" d="M0 0L7 3L0 6Z"/></marker>').join('')+'</defs>'+edges.map(e=>{
   const a=points.get(e.from),b=points.get(e.to);if(!a||!b)return '';
   const right=b.x>=a.x,x=a.x+(right?184:0),y=a.y+39,end=b.x+(right?-4:188),ey=b.y+39,dx=(right?1:-1)*Math.max(42,Math.abs(end-x)/2);
   return '<path class="'+(e.cross?'cross':'tree')+'" d="M'+x+' '+y+' C'+(x+dx)+' '+y+' '+(end-dx)+' '+ey+' '+end+' '+ey+'" marker-end="url(#'+(e.cross?'cross':'tree')+')"/>';
  }).join('');
 }
 paint();
 for(const tile of tiles){
  const id=tile.dataset.node,button=tile.querySelector('.node-title');
  let moved=false;
  button.onclick=e=>{if(!moved&&(connect||e.detail<=1))select(id);moved=false};
  button.ondblclick=()=>{if(!connect&&!moved)edit(id)};
  button.onpointerdown=e=>{
   if(e.button!==0||connect)return;
   const origin=points.get(id),sx=e.clientX,sy=e.clientY;moved=false;
   button.setPointerCapture(e.pointerId);
   button.onpointermove=event=>{
    const dx=(event.clientX-sx)/zoom,dy=(event.clientY-sy)/zoom;
    if(!moved&&Math.hypot(dx,dy)<4)return;
    moved=true;points.set(id,{x:Math.max(10,origin.x+dx),y:Math.max(10,origin.y+dy)});paint();
   };
   button.onpointerup=()=>{button.onpointermove=null;if(moved)position(id,points.get(id))};
   button.onpointercancel=()=>{button.onpointermove=null;points.set(id,origin);paint()};
  };
  tile.querySelector('.tile-edit').onclick=()=>edit(id);
  tile.addEventListener('contextmenu',event=>topicMenu(event,button,id));
  tile.querySelector('.port').onclick=()=>addChild(id);
 }
}
