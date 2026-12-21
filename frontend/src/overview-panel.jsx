import React,{useEffect,useState} from 'react';
import {makeOverviewApi} from './overview-api.js';
import {bookPreview} from './model.js';
const origin=import.meta.env.VITE_LMS_API_ORIGIN||(typeof location!=='undefined'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)?'http://127.0.0.1:5000':'');
let api=null;if(origin){try{api=makeOverviewApi(origin)}catch{/* invalid configuration stays off */}}
const message=e=>e instanceof TypeError?'Could not reach the LMS backend. Check that the configured API is running.':e.message;
export function OverviewPanel({book,token,setToken}){
 const [connect,setConnect]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState(''),[result,setResult]=useState(null),[attempt,setAttempt]=useState(0);
 const sample=bookPreview(book);
 useEffect(()=>{
   if(!token||!api)return;
   const ctrl=new AbortController();
   api.overview(book,token,ctrl.signal).then(value=>{if(!ctrl.signal.aborted)setResult(value)}).catch(e=>{
    if(ctrl.signal.aborted)return;
    if(e.status===401){setToken(null);setConnect(true)}
    setError(message(e));setResult({kind:'error'});
   });
   return()=>ctrl.abort();
 },[book.id,token,attempt]);
 async function login(e){
   e.preventDefault();if(loading||!api)return;
   const form=e.currentTarget;const values=new FormData(form);setError('');setResult(null);setLoading(true);
   try{const newToken=await api.signIn(String(values.get('email')),String(values.get('password')),AbortSignal.timeout(8000));setToken(newToken);setConnect(false)}
   catch(e){setError(message(e))}
   finally{form.reset();setLoading(false)}
 }
 return <section className="book-preview overview-box" aria-busy={loading||!!token&&!result} aria-live="polite">
  <h3>{token?'Library overview':sample.label}</h3>
  <p className="quiet small">{book.year} · {book.category} · {book.totalCopies} demo copies</p>
  {!token&&<p>{sample.text}</p>}
  {token&&(!result?<p className="overview-loading">Loading the saved overview…</p>:result.kind==='saved'?<p>{result.text}</p>:result.kind==='empty'?<p>No overview has been saved for this book yet.</p>:result.kind==='not-found'?<p>This demo title was not found in the connected catalog.</p>:null)}
  {error&&<p className="error" role="alert">{error}</p>}
  {api&&!token&&<button type="button" className="ghost overview-action" aria-expanded={connect} onClick={()=>{setConnect(x=>!x);setError('')}}>{connect?'Cancel backend sign-in':'Connect to overview API'}</button>}
  {api&&!token&&connect&&<form className="login-form" onSubmit={login}><p className="quiet small">Use an authorized backend test admin account. This is separate from the demo login. Account details go only to the configured LMS API.</p><label>Backend admin email<input name="email" type="email" autoComplete="off" required/></label><label>Backend admin password<input name="password" type="password" autoComplete="off" required/></label><button className="primary" disabled={loading}>{loading?'Connecting…':'Connect and load overview'}</button></form>}
  {token&&<div className="actions overview-action">{result?.kind==='error'&&<button type="button" className="ghost" onClick={()=>{setError('');setResult(null);setAttempt(x=>x+1)}}>Retry overview</button>}<button type="button" className="ghost" onClick={()=>{setToken(null);setResult(null);setError('')}}>Disconnect API</button></div>}
 </section>;
}

