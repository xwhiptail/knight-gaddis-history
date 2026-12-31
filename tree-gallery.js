(function(global){
'use strict';
const ESC=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeLink=s=>{try{const u=new URL(s);return /^https?:$/.test(u.protocol)?u.href:''}catch{return ''}};
const validImage=s=>typeof s==='string'&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s);
const validDocument=s=>typeof s==='string'&&(/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/.test(s)||validImage(s));
const yearSpan=p=>p?.livingAdult?'Living adult':[p?.events?.find(e=>e.tag==='BIRT')?.date,p?.events?.find(e=>e.tag==='DEAT')?.date].filter(Boolean).join(' – ');
const initial=p=>p.name.split(' ').map(s=>s[0]).filter(Boolean).slice(0,2).join('');
const parentGroups=(d,id)=>d.families.filter(f=>f.children.includes(id));
function buildTree(d,rootId,mode='ancestors',depth=3,cap=160){
 let map=new Map(d.people.map(p=>[p.id,p])),nodes=[],edges=[],counter=0,slots=0,truncated=false;
 depth=Math.min(5,Math.max(1,Number(depth)||3));
 const root=map.get(rootId);if(!root)return {nodes,edges,slots:0,depth:0,truncated:false};
 function visit(id,level,ancestors,from,edgeConflict){
   const p=map.get(id);if(!p)return null;
   if(nodes.length>=cap){truncated=true;return null}
   const circular=ancestors.has(id),n={key:'node-'+counter++,id,p,level,slot:0,circular,ambiguous:false,more:false};
   nodes.push(n);if(from)edges.push({from:from.key,to:n.key,conflict:edgeConflict||circular});
   const nextPath=new Set(ancestors);nextPath.add(id);
   const fams=mode==='descendants'?d.families.filter(f=>f.husband===id||f.wife===id):parentGroups(d,id);
   const neighbors=mode==='descendants'?fams.flatMap(f=>f.children.map(id=>({id,conflict:parentGroups(d,id).length>1}))):fams.flatMap(f=>[f.husband,f.wife].filter(Boolean).map(id=>({id,conflict:fams.length>1})));
   const found=[...new Map(neighbors.filter(x=>map.has(x.id)).map(x=>[x.id,x])).values()];
   n.ambiguous=mode==='ancestors'&&new Set(fams.map(f=>[f.husband,f.wife].join('|'))).size>1;
   const childSlots=[];
   if(!circular&&level<depth){for(const r of found){const c=visit(r.id,level+1,nextPath,n,r.conflict);if(c)childSlots.push(c.slot)}}
   if(level>=depth&&found.length)n.more=true;
   if(childSlots.length)n.slot=(Math.min(...childSlots)+Math.max(...childSlots))/2;else n.slot=slots++;
   return n;
 }
 visit(rootId,0,new Set(),null,false);
 return {nodes,edges,slots,depth:Math.max(0,...nodes.map(n=>n.level)),truncated};
}
function renderTree(d,rootId,mode,depth,host,onFocus,onPerson){
 if(!d?.people?.length){host.innerHTML='<p>Import a family tree first.</p>';return;}
 const t=buildTree(d,rootId,mode,depth),width=244,gap=70,row=114,top=42,h=94,base=24;
 const x=n=>base+n.level*(width+gap),y=n=>top+n.slot*row,byKey=new Map(t.nodes.map(n=>[n.key,n]));
 const rectWidth=base*2+(t.depth+1)*width+t.depth*gap,rectHeight=Math.max(180,top+Math.max(1,t.slots)*row+10);
 const line=t.edges.map(e=>{const a=byKey.get(e.from),b=byKey.get(e.to),x1=x(a)+width,y1=y(a)+h/2,x2=x(b),y2=y(b)+h/2,mid=(x1+x2)/2;return '<path d="M'+x1+' '+y1+' H'+mid+' V'+y2+' H'+x2+'" fill="none" stroke="'+(e.conflict?'#ae503b':'#9bac98')+'" stroke-width="'+(e.conflict?2.6:1.7)+'" '+(e.conflict?'stroke-dasharray="5 4"':'')+'/>';}).join('');
 const labels=Array.from({length:t.depth+1},(_,i)=>'<div class="tree-generation" style="left:'+ (base+i*(width+gap))+'px;width:'+width+'px">'+(i===0?'Focus person':mode==='ancestors'?(i===1?'Parents':i===2?'Grandparents':i===3?'Great-grandparents':'Generation +'+i):(i===1?'Children':i===2?'Grandchildren':i===3?'Great-grandchildren':'Generation −'+i))+'</div>').join('');
 const cards=t.nodes.map(n=>{const p=n.p,st=d.reviews?.[p.id]?.status||'unreviewed',conflict=n.ambiguous||st==='conflict',photo=d.photos?.[p.id]?.data,avatar=validImage(photo)?'<img src="'+ESC(photo)+'" alt="">':'<span>'+ESC(initial(p))+'</span>';return '<div class="tree-card '+(conflict?'tree-conflict':'')+'" style="left:'+x(n)+'px;top:'+y(n)+'px;width:'+width+'px;height:'+h+'px"><div class="tree-card-main"><div class="tree-avatar">'+avatar+'</div><button type="button" class="tree-name" data-tree-person="'+ESC(p.id)+'" title="'+ESC(p.name)+'" aria-label="'+ESC(p.name)+'">'+ESC(p.name)+'</button></div><div class="tree-life">'+ESC(yearSpan(p)||'Dates not recorded')+'</div><div class="tree-meta"><small>'+ESC(n.circular?'Cycle · stop':n.ambiguous?'Multiple parent families':st==='supported'?'Reviewed claim':st==='probable'?'Probable claim':st==='conflict'?'Conflicting evidence':'Not independently verified')+'</small><button type="button" class="tree-reroot" data-tree-focus="'+ESC(p.id)+'" aria-label="Center tree on '+ESC(p.name)+'">'+(n.more?'Expand':'Focus')+'</button></div></div>';}).join('');
 host.innerHTML='<div class="tree-instructions"><span>'+t.nodes.length+' displayed profiles (repeated ancestors can appear in more than one branch)</span><span><i></i> Recorded link <i class="dashed"></i> Conflict</span></div><div class="tree-scroll" tabindex="0" role="region" aria-label="Scrollable family tree diagram"><div class="tree-canvas" style="width:'+rectWidth+'px;height:'+rectHeight+'px">'+labels+'<svg class="tree-connectors" width="'+rectWidth+'" height="'+rectHeight+'" aria-hidden="true">'+line+'</svg>'+cards+'</div></div>'+(t.truncated?'<p class="note">Tree limited to 160 cards. Focus on a branch to explore more.</p>':'')+'<p class="note">Click a name for its profile. Focus or Expand redraws the tree around that person. Dashed red lines indicate conflicting recorded family assignments, not a proven biological relationship.</p>';
 const scroller=host.querySelector('.tree-scroll'); if(scroller&&t.nodes.length&&scroller.clientHeight)scroller.scrollTop=Math.max(0,y(t.nodes[0])+h/2-scroller.clientHeight/2);
 host.querySelectorAll('[data-tree-focus]').forEach(b=>b.onclick=()=>onFocus(b.dataset.treeFocus));
 host.querySelectorAll('[data-tree-person]').forEach(b=>b.onclick=()=>onPerson(b.dataset.treePerson));
}
const kinds=['Birth certificate','Death certificate','Marriage record','Census','Military record','Probate or land record','Church or baptism record','Photograph','Gravestone','Other evidence'];
function gallery(d,p,host,afterSave){
 d.documents ||= {};const local=Array.isArray(d.documents[p.id])?d.documents[p.id]:[];
 const official=(d.publicEvidence?.[p.id]||[]).map((e,i)=>({id:'independent-'+i,title:e.label,type:e.kind,provenance:e.claim,url:e.url,asset:e.asset,rights:e.rights,independent:true}));
 const legacy=d.photos?.[p.id]?.data?[{title:'Profile portrait',type:'Photograph',provenance:d.photos[p.id].caption,data:d.photos[p.id].data,legacy:true}]:[];
 const all=[...official,...legacy,...local];
 function renderCard(a){
 const u=safeLink(a.url),asset=typeof a.asset==='string'&&/^evidence\/[a-zA-Z0-9_.-]+\.(jpg|jpeg|png|webp)$/.test(a.asset)?a.asset:'';
 const localPhoto=validImage(a.data)?a.data:'',preview=localPhoto||asset;
 return '<div class="doc-card">'+(preview?'<a href="'+ESC(preview)+'" target="_blank" rel="noreferrer" '+(localPhoto?'download="'+ESC(a.title||'document')+'"':'')+'><img loading="lazy" alt="'+ESC(a.title||'Historical evidence')+'" src="'+ESC(preview)+'"></a>':'<div class="doc-cover" aria-hidden="true">'+(a.type==='Photograph'?'PHOTO':'RECORD')+'</div>')+'<div class="doc-copy"><span class="pill '+(a.independent?'supported':'probable')+'">'+ESC(a.type||'Evidence')+'</span><b>'+ESC(a.title||'Untitled evidence')+'</b><p>'+ESC(a.provenance||'No provenance recorded')+'</p>'+(a.rights?'<small>'+ESC(a.rights)+'</small>':'')+'<div class="row">'+(u?'<a href="'+ESC(u)+'" target="_blank" rel="noreferrer">Original source</a>':'')+((validDocument(a.data)&&!localPhoto)?'<a href="'+ESC(a.data)+'" download="'+ESC(a.title||'document')+'.pdf">Download PDF</a>':'')+(!a.independent&&!a.legacy?'<button class="link danger" data-doc-remove="'+ESC(a.id)+'">Remove local item</button>':'')+'</div></div></div>';
 }
 host.innerHTML='<h4>Documents & photos</h4><p class="note">Attach original record images, PDFs, photographs or a source link with provenance. Historical links and verified scans are distinguished from user attachments. Unidentified portraits are not evidence.</p>'+(all.length?'<div class="docs-grid">'+all.map(renderCard).join('')+'</div>':'<p class="note">No documentary image or photograph attached yet. Source citations above may be leads for locating originals.</p>')+'<details class="add-doc"><summary>Add a document or photo</summary><form class="formgrid" id="docform"><label for="doctype">Evidence type</label><select id="doctype">'+kinds.map(k=>'<option>'+ESC(k)+'</option>').join('')+'</select><label for="doctitle">Document or photo title</label><input id="doctitle" type="text" maxlength="180" required placeholder="e.g. Death certificate (year)"><label for="docsource">Source, locator, date and what it proves</label><textarea id="docsource" required rows="3" placeholder="Name the archive, explain identity match, and note any uncertainty."></textarea><label for="docurl">Original record URL (optional)</label><input id="docurl" type="text" placeholder="https://"><label for="docfile">Original file (optional; JPEG, PNG, WebP or PDF, up to 15 MB)</label><input id="docfile" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"><button class="button primary" type="submit">Add to evidence gallery</button><div id="docmessage" role="status" class="note"></div></form></details>';
 const form=host.querySelector('#docform'),msg=host.querySelector('#docmessage');
 form.onsubmit=async ev=>{ev.preventDefault();const title=form.querySelector('#doctitle').value.trim(),type=form.querySelector('#doctype').value,provenance=form.querySelector('#docsource').value.trim(),url=form.querySelector('#docurl').value.trim(),file=form.querySelector('#docfile').files[0];if(!title||!provenance||(!file&&!url)){msg.textContent='Provide a title, provenance and a file or an original-source URL.';return}if(url&&!safeLink(url)){msg.textContent='Enter a valid https or http source link.';return}if(file&&(!['application/pdf','image/jpeg','image/png','image/webp'].includes(file.type)||file.size>15*1024*1024)){msg.textContent='Choose an allowed file up to 15 MB.';return}let data='';if(file){try{data=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.onerror=rej;fr.readAsDataURL(file)})}catch{msg.textContent='Could not read the file.';return}if(!validDocument(data)){msg.textContent='Unrecognized file encoding.';return}}
 let item={id:global.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),title,type,provenance,url,data,added:new Date().toISOString()};(d.documents[p.id] ||= []).push(item);await afterSave('Evidence added locally.');};
 host.querySelectorAll('[data-doc-remove]').forEach(b=>b.onclick=async()=>{if(!confirm('Remove this local attachment? Your original source file is not affected.'))return;d.documents[p.id]=local.filter(item=>item.id!==b.dataset.docRemove);await afterSave('Local attachment removed.');});
}
global.FamilyViews={buildTree,renderTree,gallery};if(typeof module!=='undefined')module.exports=global.FamilyViews;
})(typeof window!=='undefined'?window:globalThis);
