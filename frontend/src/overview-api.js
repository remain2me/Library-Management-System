const loopback=new Set(['127.0.0.1','localhost','[::1]']);
export function apiOrigin(raw){
 const u=new URL(raw);
 if(u.username||u.password||u.pathname!=='/'||u.search||u.hash||!(u.protocol==='https:'||(u.protocol==='http:'&&loopback.has(u.hostname)))) throw Error('Configure an HTTPS API origin or a local HTTP origin.');
 return u.origin;
}
export function makeOverviewApi(origin,{fetcher=fetch}={}){
 const base=apiOrigin(origin);
 async function request(path,{token,body,signal}={}){
  const res=await fetcher(base+path,{method:body?'POST':'GET',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined,signal,redirect:'error',credentials:'omit',cache:'no-store'});
  if(!res.ok){const e=Error(res.status===401?'Sign-in failed or expired.':res.status===403?'This account cannot access the API.':'The API returned an error ('+res.status+').');e.status=res.status;throw e}
  return res.json();
 }
 return {
  async signIn(email,password,signal){const data=await request('/api/auth/admin/login',{body:{email,password},signal});if(typeof data.token!=='string'||!data.token)throw Error('The API did not return a session.');return data.token},
  async overview(book,token,signal){
   if(!token)throw Error('A backend session is required.');
   const isbn='DEMO-'+String(book.id).padStart(3,'0');
   const query=new URLSearchParams({q:isbn,limit:'20'});
   const listing=await request('/api/books?'+query,{token,signal});
   const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.trim().toLowerCase()===b.trim().toLowerCase();
   const item=Array.isArray(listing.books)&&listing.books.find(x=>equal(x.isbn,isbn)&&equal(x.title,book.title)&&equal(x.author,book.author));
   if(!item||!Number.isSafeInteger(item.id)||item.id<1)return {kind:'not-found'};
   const {book:match}=await request('/api/books/'+item.id,{token,signal});
   if(!match||match.id!==item.id||!equal(match.isbn,isbn)||!equal(match.title,book.title)||!equal(match.author,book.author))return {kind:'not-found'};
   const text=typeof match.overview==='string'?match.overview.trim():'';
   return text?{kind:'saved',text}:{kind:'empty'};
  }
 };
}

