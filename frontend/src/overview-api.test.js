import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {apiOrigin,makeOverviewApi} from './overview-api.js';

test('accepts HTTPS and local HTTP only',()=>{assert.equal(apiOrigin('http://127.0.0.1:5000'),'http://127.0.0.1:5000');assert.throws(()=>apiOrigin('http://example.test/'));assert.throws(()=>apiOrigin('https://a:b@example.test/'));});
test('authenticates, resolves the backend book ID, and reads saved overview over HTTP',async()=>{
 let mode='saved';const seen=[];const sample={id:1,title:'Demo book',author:'Demo author'};const row={id:73,isbn:'DEMO-001',title:sample.title,author:sample.author};
 const server=createServer(async(req,res)=>{
  seen.push(req.method+' '+req.url);res.setHeader('content-type','application/json');const reply=(payload,status=200)=>{res.statusCode=status;res.end(JSON.stringify(payload))};
  if(req.url==='/api/auth/admin/login'&&req.method==='POST'){let body='';for await(const c of req)body+=c;return JSON.parse(body).email==='demo@example.test'?reply({token:'fixture-token'}):reply({},401)}
  if(req.headers.authorization!=='Bearer fixture-token')return reply({},401);
  if(req.url.startsWith('/api/books?'))return reply({books:mode==='missing'?[]:[row]});
  if(req.url==='/api/books/73')return reply({book:{...row,overview:mode==='empty'?null:'Saved overview.'}});
  return reply({},404);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const api=makeOverviewApi('http://127.0.0.1:'+server.address().port);const token=await api.signIn('demo@example.test','fixture-password');
  assert.deepEqual(await api.overview(sample,token),{kind:'saved',text:'Saved overview.'});
  assert.deepEqual(seen,['POST /api/auth/admin/login','GET /api/books?q=DEMO-001&limit=20','GET /api/books/73']);
  mode='empty';assert.deepEqual(await api.overview(sample,token),{kind:'empty'});
  mode='missing';assert.deepEqual(await api.overview(sample,token),{kind:'not-found'});
  await assert.rejects(api.overview(sample,'expired'),e=>e.status===401);
 }finally{await new Promise(resolve=>server.close(resolve))}
});

