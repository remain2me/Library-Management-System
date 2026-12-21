import React,{useState} from 'react';
import {copyRows} from './catalog-model.js';

const blank={title:'',author:'',category:'',year:'',count:'1'};
const states=[['available','Available'],['on-loan','On loan'],['maintenance','Maintenance']];
export function CatalogManager({books,availability,apply}){
 const [query,setQuery]=useState(''),[mode,setMode]=useState(null),[chosen,choose]=useState(null),[form,setForm]=useState(blank),[error,setError]=useState(''),[confirm,setConfirm]=useState(null);
 const selected=books.find(b=>b.id===chosen);
 const list=books.filter(b=>(b.title+' '+b.author+' '+b.category).toLowerCase().includes(query.trim().toLowerCase()));
 function open(next,id=null,book=blank){setMode(next);choose(id);setForm({...book,count:'1'});setError('');setConfirm(null)}
 function act(a,close=false){const result=apply(a);setError(result.error??'');if(!result.error&&close)open(null);return !result.error;}
 function submit(e){e.preventDefault();act({...form,type:mode,id:chosen},true);}
 return <section className="catalog-manager" aria-label="Manage catalog">
  <p className="quiet">Changes apply to the local demo catalog and reset on refresh. No live records are changed.</p>
  <div className="actions"><button className="primary" type="button" onClick={()=>open('add')}>Add book</button></div>
  {error&&<p className="error" role="alert">{error}</p>}
  {(mode==='add'||mode==='edit')&&<form className="login-form catalog-editor" onSubmit={submit}>
   <h3>{mode==='add'?'Add book':'Update book'}</h3>
   {[['title','Title',160],['author','Author',120],['category','Subject',80]].map(([key,label,max])=><label key={key}>{label}<input required maxLength={max} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
   <label>Publication year<input required type="number" min="1" max="2100" value={form.year} onChange={e=>setForm({...form,year:e.target.value})}/></label>
   {mode==='add'&&<label>Initial copies<input type="number" min="0" max="50" required value={form.count} onChange={e=>setForm({...form,count:e.target.value})}/></label>}
   <div className="actions"><button className="primary" type="submit">{mode==='add'?'Save new book':'Save changes'}</button><button className="ghost" type="button" onClick={()=>open(null)}>Cancel</button></div>
  </form>}
  {mode==='delete'&&selected&&<section className="catalog-editor" aria-label="Confirm deletion"><h3>Delete {selected.title}?</h3><p>This removes the title from the demo catalog.</p><div className="actions"><button className="primary" type="button" onClick={()=>act({type:'delete',id:chosen},true)}>Confirm delete</button><button className="ghost" type="button" onClick={()=>open(null)}>Cancel</button></div></section>}
  {mode==='copies'&&selected&&<section className="catalog-editor" aria-label="Manage copies">
   <h3>Manage copies: {selected.title}</h3><p className="quiet">{availability(selected)} available to reserve out of {selected.totalCopies} total.</p>
   <div className="actions"><button className="primary" type="button" onClick={()=>act({type:'add-copy',id:chosen})}>Add copy</button><button className="ghost" type="button" onClick={()=>open(null)}>Close copies</button></div>
   <div className="rows">{copyRows(selected).map(c=><div className="row catalog-row" key={c.id}>
    <label>Copy #{c.id}<select value={c.status} onChange={e=>act({type:'copy-status',id:chosen,copyId:c.id,status:e.target.value})}>{states.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></label>
    <div className="actions">{confirm===c.id?<><button className="ghost" type="button" onClick={()=>{if(act({type:'remove-copy',id:chosen,copyId:c.id}))setConfirm(null)}}>Confirm remove</button><button className="ghost" type="button" onClick={()=>setConfirm(null)}>Cancel</button></>:<button className="ghost" type="button" disabled={c.status==='on-loan'} onClick={()=>setConfirm(c.id)}>Remove copy</button>}</div>
   </div>)}</div>
  </section>}
  <label className="catalog-search">Find a title to manage<input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
  <div className="rows">{list.length?list.map(b=><div className="row catalog-row" key={b.id}><div><strong>{b.title}</strong><p className="quiet small">{b.author} / {b.category} / {availability(b)} available of {b.totalCopies}</p></div><div className="actions"><button className="ghost" type="button" onClick={()=>open('edit',b.id,b)}>Update book</button><button className="ghost" type="button" onClick={()=>open('copies',b.id)}>Manage copies</button><button className="ghost" type="button" onClick={()=>open('delete',b.id)}>Delete book</button></div></div>):<p className="empty">No matching titles.</p>}</div>
 </section>;
}
