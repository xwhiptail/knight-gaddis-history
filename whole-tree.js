(function(g){
'use strict';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dates=p=>p.livingAdult?'Living adult':['BIRT','DEAT'].map(t=>p.events?.find(e=>e.tag===t)?.date||'').filter(Boolean).join(' – ');
const year=p=>+(String(p.events?.find(e=>e.tag==='BIRT')?.date||'').match(/\b\d{4}\b/)||[9999])[0];
function layout(d){
 const privateBranches=new Set(d.privateContinuations||[]),people=d.people||[], by=new Map(people.map(p=>[p.id,p])), adj=new Map(people.map(p=>[p.id,new Set()])), down=new Map(people.map(p=>[p.id,new Set()])), up=new Map(people.map(p=>[p.id,new Set()])), groups=[], parentCount=new Map();
 for(const f of d.families||[]){
  const parents=[...new Set([f.husband,f.wife].filter(id=>by.has(id)))], children=[...new Set((f.children||[]).filter(id=>by.has(id)))], ids=[...new Set([...parents,...children])];if(ids.length<2)continue;
  for(const id of ids.slice(1)){adj.get(ids[0]).add(id);adj.get(id).add(ids[0])}
  for(const kid of children){parentCount.set(kid,(parentCount.get(kid)||0)+1);for(const par of parents)if(par!==kid){down.get(par).add(kid);up.get(kid).add(par)}}
  groups.push({parents,children});
 }
 const seen=new Set(), components=[];
 for(const p of people){if(seen.has(p.id))continue;let queue=[p.id];seen.add(p.id);for(let i=0;i<queue.length;i++)for(const n of adj.get(queue[i]))if(!seen.has(n)){seen.add(n);queue.push(n)}components.push(queue)}
 components.sort((a,b)=>b.length-a.length);
 const nodes=new Map(), headings=[], cycle=new Set(), rank=new Map(), W=174,H=70,stepX=236,stepY=94,margin=28;
 let top=24,maxX=0;
 for(let k=0;k<components.length;k++){
  const ids=components[k],deg=new Map(ids.map(id=>[id,up.get(id).size])),todo=ids.filter(id=>deg.get(id)===0),done=new Set();
  for(const id of todo)rank.set(id,0);
  // Break unresolved cycles deterministically, without inventing parentage.
  for(let i=0;done.size<ids.length;){
   if(i===todo.length){const id=ids.find(id=>!done.has(id));cycle.add(id);rank.set(id,rank.get(id)||0);todo.push(id)}
   const id=todo[i++];if(done.has(id))continue;done.add(id);
   for(const n of down.get(id)){if(done.has(n)){cycle.add(n);cycle.add(id);continue}rank.set(n,Math.max(rank.get(n)||0,(rank.get(id)||0)+1));deg.set(n,deg.get(n)-1);if(deg.get(n)===0)todo.push(n)}
  }
  const columns=new Map();for(const id of ids){const r=rank.get(id)||0;if(!columns.has(r))columns.set(r,[]);columns.get(r).push(id)}
  const compare=(a,b)=>year(by.get(a))-year(by.get(b))||by.get(a).name.localeCompare(by.get(b).name);
  for(const a of columns.values())a.sort(compare);
  // Keep connected branches near one another across generations.
  for(let pass=0;pass<6;pass++){
   const order=[...columns.keys()].sort((a,b)=>pass%2?b-a:a-b), positions=new Map();
   for(const [r,arr] of columns)arr.forEach((id,i)=>positions.set(id,(i+.5)/arr.length));
   for(const r of order){const a=columns.get(r),score=id=>{const neighbors=[...(pass%2?down:up).get(id)].filter(n=>positions.has(n));return neighbors.length?neighbors.reduce((s,n)=>s+positions.get(n),0)/neighbors.length:positions.get(id)};a.sort((x,y)=>score(x)-score(y)||compare(x,y));a.forEach((id,i)=>positions.set(id,(i+.5)/a.length))}
  }
  const rows=Math.max(...[...columns.values()].map(a=>a.length)),height=rows*stepY;
  headings.push({x:margin,y:top,label:ids.length===1?'Unlinked profile':('Family group '+(k+1)+' · '+ids.length+' profiles')});
  for(const [r,ids] of columns){ids.forEach((id,i)=>{const y=top+24+(height-ids.length*stepY)/2+i*stepY;nodes.set(id,{id,p:by.get(id),x:margin+r*stepX,y,w:W,h:H,privateContinuation:privateBranches.has(id),conflict:parentCount.get(id)>1||cycle.has(id)||d.reviews?.[id]?.status==='conflict'});maxX=Math.max(maxX,margin+r*stepX+W+margin)})}
  top+=height+72;
 }
 const links=[], unique=new Set();
 for(const f of groups){
  if(f.parents.length===2){const a=nodes.get(f.parents[0]),b=nodes.get(f.parents[1]),key=[a.id,b.id].sort().join('|');if(!unique.has(key)){unique.add(key);links.push({a,b,partner:true,conflict:false})}}
  for(const par of f.parents)for(const kid of f.children){if(par===kid)continue;const a=nodes.get(par),b=nodes.get(kid),key=par+'>'+kid;if(!unique.has(key)){unique.add(key);links.push({a,b,partner:false,conflict:parentCount.get(kid)>1||rank.get(kid)<=rank.get(par)||cycle.has(kid)})}}
 }
 return {nodes,links,headings,width:Math.max(300,maxX),height:Math.max(150,top-24)};
}
function render(d,host,onPerson,focusId){
 const l=layout(d), clip=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s;
 const paths=l.links.map(({a,b,partner,conflict})=>{const x=a.x+a.w,y=a.y+a.h/2,xx=b.x,yy=b.y+b.h/2,mid=(x+xx)/2;
  const path=partner?'M'+(a.x+a.w/2)+' '+(a.y+a.h)+' L'+(b.x+b.w/2)+' '+(b.y+b.h):'M'+x+' '+y+' H'+mid+' V'+yy+' H'+xx;
  return '<path class="'+(partner?'all-partner':conflict?'all-conflict':'all-link')+'" d="'+path+'"/>'}).join('');
 const cards=[...l.nodes.values()].map(n=>'<g class="all-person'+(n.conflict?' flagged':'')+(n.privateContinuation?' all-private-continuation':'')+(n.p.livingAdult?' all-living-adult':'')+'" transform="translate('+n.x+' '+n.y+')" tabindex="0" role="button" aria-label="'+esc(n.p.name)+'" data-all-id="'+esc(n.id)+'"><title>'+esc(n.p.name+' '+dates(n.p)+(n.privateContinuation?' · Private branch continues':''))+'</title><rect width="'+n.w+'" height="'+n.h+'" rx="7"/><text x="10" y="21" class="all-name">'+esc(clip(n.p.name,24))+'</text><text x="10" y="39" class="all-date">'+esc(clip(dates(n.p)||'Dates not recorded',26))+'</text>'+(n.privateContinuation?'<text x="10" y="57" class="all-private-label">● Private branch continues</text>':'')+'</g>').join('');
 host.innerHTML='<div class="all-tree-help"><strong>'+l.nodes.size+' people · '+l.headings.length+' linked groups</strong><span>Pan, pinch or scroll to zoom. Select a name for details.</span></div><div class="all-tree-controls"><button type="button" data-all="fit">Fit entire tree</button><button type="button" data-all="out" aria-label="Zoom out">−</button><button type="button" data-all="in" aria-label="Zoom in">+</button><button type="button" data-all="focus">Find selected person</button><button type="button" data-all="full">Full screen</button><span data-all-scale></span></div><div class="all-tree-frame"><svg class="all-tree-svg" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="All family members and recorded relationships">'+l.headings.map(h=>'<text class="all-heading" x="'+h.x+'" y="'+h.y+'">'+esc(h.label)+'</text>').join('')+paths+cards+'</svg></div><p class="note">Green = recorded parent/child link; muted dotted = recorded partnership; red dashed = conflicting or circular relationship. Blue cards = consenting living adults (name and public relationships only); purple label = anonymous private continuation. Children and uncertain-age relatives are not individually shown. Separate groups include profiles disconnected by missing or omitted links.</p>';
 const svg=host.querySelector('svg'),label=host.querySelector('[data-all-scale]'),frame=host.querySelector('.all-tree-frame');let v={x:0,y:0,w:l.width,h:l.height};
 function apply(){svg.setAttribute('viewBox',[v.x,v.y,v.w,v.h].join(' '));label.textContent=Math.round(100*fitScale/v.w)+'% of fit'}
 let fitScale=l.width;
 function fit(){const r=frame.getBoundingClientRect(),aspect=r.width/Math.max(1,r.height);v.w=Math.max(l.width,l.height*aspect);v.h=v.w/aspect;v.x=(l.width-v.w)/2;v.y=(l.height-v.h)/2;fitScale=v.w;apply()}
 function zoom(f,px=.5,py=.5){const nw=Math.max(110,Math.min(fitScale*6,v.w*f)),nh=nw*v.h/v.w;v.x+=(v.w-nw)*px;v.y+=(v.h-nh)*py;v.w=nw;v.h=nh;apply()}
 function locate(id){const n=l.nodes.get(id);if(!n)return;const r=frame.getBoundingClientRect();v.w=Math.min(fitScale,Math.max(270,r.width*1.2));v.h=v.w*r.height/Math.max(1,r.width);v.x=n.x+n.w/2-v.w/2;v.y=n.y+n.h/2-v.h/2;apply();svg.querySelectorAll('.all-selected').forEach(n=>n.classList.remove('all-selected'));[...svg.querySelectorAll('[data-all-id]')].find(x=>x.dataset.allId===id)?.classList.add('all-selected')}
 host.querySelector('[data-all="fit"]').onclick=fit;host.querySelector('[data-all="in"]').onclick=()=>zoom(.7);host.querySelector('[data-all="out"]').onclick=()=>zoom(1.4);host.querySelector('[data-all="focus"]').onclick=()=>locate(typeof focusId==='function'?focusId():focusId);
 host.querySelector('[data-all="full"]').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(host.requestFullscreen)await host.requestFullscreen();else host.classList.toggle('all-expanded');}catch{host.classList.toggle('all-expanded')}requestAnimationFrame(fit)};
 const points=new Map();let moved=false,initial=null;
 svg.addEventListener('pointerdown',e=>{if(points.size===0){moved=false;initial={x:e.clientX,y:e.clientY}}points.set(e.pointerId,{x:e.clientX,y:e.clientY});if(points.size>1)moved=true});
 svg.addEventListener('pointermove',e=>{if(!points.has(e.pointerId))return;const old=points.get(e.pointerId),np={x:e.clientX,y:e.clientY};if(Math.hypot(np.x-initial.x,np.y-initial.y)>5)moved=true;const r=svg.getBoundingClientRect();if(points.size===2){const other=[...points.entries()].find(([id])=>id!==e.pointerId)[1],before=Math.hypot(old.x-other.x,old.y-other.y),after=Math.hypot(np.x-other.x,np.y-other.y);if(after>0&&before>0)zoom(before/after,((np.x+other.x)/2-r.left)/r.width,((np.y+other.y)/2-r.top)/r.height)}else if(moved){v.x-=(np.x-old.x)*v.w/r.width;v.y-=(np.y-old.y)*v.h/r.height;apply()}points.set(e.pointerId,np)});
 const release=e=>points.delete(e.pointerId);svg.addEventListener('pointerup',release);svg.addEventListener('pointercancel',release);svg.addEventListener('pointerleave',release);
 svg.addEventListener('wheel',e=>{e.preventDefault();const r=svg.getBoundingClientRect();zoom(e.deltaY>0?1.16:.86,(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)},{passive:false});
 svg.addEventListener('click',e=>{let n=e.target.closest('[data-all-id]');if(n&&!moved)onPerson(n.dataset.allId)});
 svg.addEventListener('keydown',e=>{let n=e.target.closest('[data-all-id]');if(n&&(e.key==='Enter'||e.key===' ')){e.preventDefault();onPerson(n.dataset.allId)}});
 fit();return {fit,locate,layout:l};
}
g.WholeTree={layout,render};if(typeof module!=='undefined')module.exports=g.WholeTree;
})(typeof window!=='undefined'?window:globalThis);
