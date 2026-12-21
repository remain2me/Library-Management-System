export function copyRows(book) {
 return book.copyRows ?? Array.from({length:book.totalCopies},(_,i)=>({id:i+1,status:i<book.copies?'available':'on-loan'}));
}
export function changeCatalog(list,action,profiles,now=Date.now()){
 const bad=error=>({list,error});
 const ok=(list,message)=>({list,message});
 const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
 const current=list.find(b=>b.id===action.id);
 const held=id=>Object.values(profiles).flatMap(p=>p.reservations).filter(r=>r.bookId===id&&r.kind==='hold'&&r.expiresAt>now).length;
 if(action.type==='add'||action.type==='edit'){
  const title=clean(action.title,160),author=clean(action.author,120),category=clean(action.category,80);
  const year=Number(action.year);
  if(!title||!author||!category||!Number.isInteger(year)||year<1||year>2100)return bad('Enter a title, author, subject and a valid publication year.');
  if(list.some(b=>b.id!==action.id&&b.title.toLowerCase()===title.toLowerCase()&&b.author.toLowerCase()===author.toLowerCase()))return bad('That title and author are already in the catalog. Add a copy instead.');
  const info={title,author,category,year,tag:String(action.id).padStart(2,'0')+' / '+category,about:'Published '+year+' / '+category+'.'};
  if(action.type==='add'){
   const count=Number(action.count);
   if(!Number.isSafeInteger(action.id)||current||!Number.isInteger(count)||count<0||count>50)return bad('Enter a copy count from 0 to 50.');
   return ok([...list,{id:action.id,...info,totalCopies:count,copies:count,tone:'teal'}],'Book added to the demo catalog.');
  }
  if(!current)return bad('That book is no longer in the catalog.');
  const changed=current.title!==title||current.author!==author;
  return ok(list.map(b=>b.id===action.id?{...b,...info,...(changed?{overview:'',hideSeedOverview:true}:{})}:b),'Book updated.');
 }
 if(!current)return bad('That book is no longer in the catalog.');
 if(action.type==='delete'){
  const referenced=Object.values(profiles).some(p=>p.loans.some(l=>l.id===current.id)||p.reservations.some(r=>r.bookId===current.id&&(r.kind==='queued'||r.expiresAt>now)));
  if(referenced||copyRows(current).some(c=>c.status==='on-loan'))return bad('Cannot delete a book with a loan, hold or active request.');
  return ok(list.filter(b=>b.id!==current.id),'Book deleted from the demo catalog.');
 }
 let rows=copyRows(current);
 if(action.type==='add-copy'){
  if(rows.length>=50)return bad('The demo supports up to 50 copies per title.');
  rows=[...rows,{id:Math.max(current.lastCopyId??0,...rows.map(r=>r.id),0)+1,status:'available'}];
 }else if(action.type==='copy-status'){
  if(!rows.some(c=>c.id===action.copyId)||!['available','on-loan','maintenance'].includes(action.status))return bad('Choose a valid copy and status.');
  rows=rows.map(c=>c.id===action.copyId?{...c,status:action.status}:c);
 }else if(action.type==='remove-copy'){
  const copy=rows.find(c=>c.id===action.copyId);
  if(!copy||copy.status==='on-loan')return bad('An on-loan copy cannot be removed.');
  rows=rows.filter(c=>c.id!==action.copyId);
 }else return bad('Unknown catalog action.');
 const copies=rows.filter(c=>c.status==='available').length;
 if(copies<held(current.id))return bad('Keep enough available copies for active pickup holds.');
 const lastCopyId=Math.max(current.lastCopyId??0,...copyRows(current).map(r=>r.id),...rows.map(r=>r.id),0);
 return ok(list.map(b=>b.id===current.id?{...b,copyRows:rows,lastCopyId,totalCopies:rows.length,copies}:b),'Copies updated.');
}
