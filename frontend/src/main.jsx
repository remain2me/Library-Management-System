import {OverviewPanel} from './overview-panel.jsx';
import {CatalogManager} from './catalog-manager.jsx';
import {changeCatalog} from './catalog-model.js';
import React, {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {books,roles,findBooks,newProfile,reservationDecision,checkLogin,demoPassword,policies,verifyStudent,canRequestRenewal,copiesLeft,reserveDemo,activeReservation} from './model.js';
import './style.css';


const staffScreens={
 'Catalog & copies':['Manage titles','Manage physical copies','Check copy condition'],
 'Issue & return':['Issue a book','Record a return','Review renewals'],
 'Reservation queue':['Waiting list','Ready for collection','Expired holds'],
 'Fines':['Open fines','Review adjustments'],
 'Book overviews':['Draft an overview','Review generated overviews'],
 'Reports':['Inventory report','Circulation report'],
 'User accounts':['Student accounts','Faculty accounts','Librarian accounts'],
 'Roles & permissions':['Review roles','Review privileges'],
 'Library policies':['Loan periods','Reservation limits','Fine rules'],
 'Analytics':['Catalog activity','Loan activity','Reservation activity'],
 'Audit log':['Account changes','Policy changes']
};
function Cover({b,small=false}){return <div aria-hidden="true" className={'cover '+b.tone+(small?' mini':'')}><span>{b.tag}</span><strong>{b.title}</strong><i>✳</i></div>}
function Modal({children,onClose,label}){
 const ref=useRef(null);
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return()=>{if(dialog.open)dialog.close()}},[]);
 return <dialog ref={ref} aria-label={label} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===ref.current)onClose()}}><section className="dialog-inner"><button className="close ghost" type="button" aria-label="Close" onClick={onClose}>×</button>{children}</section></dialog>;
}
function Login({onClose,onSignIn,gated}){
 const [role,pick]=useState(null),[id,setId]=useState(''),[password,setPassword]=useState(''),[error,setError]=useState('');
 const selected=roles.find(r=>r.key===role);
 const change=k=>{pick(k);setId('');setPassword('');setError('')};
 function submit(e){e.preventDefault();if(!selected)return;if(!checkLogin(role,id,password)){setError('These details do not match this demo role. Use the demo details below.');return}onSignIn(role)}
 return <Modal onClose={onClose} label="Sign in to Campus Library"><div className="eyebrow">CAMPUS LIBRARY / SIGN IN</div>
 <h2>Who’s signing in?</h2><p className="quiet">{gated?'Sign in as a student or faculty member to reserve this book.':'Choose the role you use at your library.'}</p>
 <div className="role-grid">{roles.map(r=><button type="button" className="role-pick" key={r.key} aria-pressed={r.key===role} onClick={()=>change(r.key)}><span className="circle" aria-hidden="true">{r.symbol}</span><strong>{r.name}</strong><small>{r.desc}</small></button>)}</div>
 {selected&&<form className="login-form" key={selected.key} onSubmit={submit}><h3>{selected.name} sign-in</h3><label>{selected.label}<input key={selected.label} type={selected.key==='admin'?'email':'text'} autoComplete="off" value={id} onChange={e=>{setId(e.target.value);setError('')}} required placeholder={selected.label}/></label><label>Password<input type="password" autoComplete="off" value={password} onChange={e=>{setPassword(e.target.value);setError('')}} required placeholder="Demo password"/></label>{error&&<p role="alert" className="error">{error}</p>}<p className="quiet small">Preview only. Don’t enter real credentials.</p><div className="actions"><button className="primary" type="submit">Log in</button><button className="ghost" type="button" onClick={()=>{setId(selected.id);setPassword(demoPassword);setError('')}}>Use demo details</button></div></form>}</Modal>;
}
function Catalog({onDetails,items,subjects,query,setQuery,category,setCategory,available,setAvailable}){
 return <section id="catalog" className="section"><div className="eyebrow">01 / LIBRARY CATALOG</div><h2>Find your next read.</h2><div className="searchline"><label className="search"><span aria-hidden="true">⌕</span><input aria-label="Search books" placeholder="Search by title, author or subject" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/>{query&&<button type='button' className='search-clear' aria-label='Clear search' onClick={()=>setQuery('')}>×</button>}</label><label className="check"><input type="checkbox" checked={available} onChange={e=>setAvailable(e.target.checked)}/>Available only</label></div><div className="filters" aria-label="Filter by subject">{['All',...subjects].map(c=><button key={c} className="chip" type="button" aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}</button>)}</div>
 <p className="quiet small" role="status">{items.length} {items.length===1?'title':'titles'} · Local demo catalog · Simulated availability</p>
 {items.length?<div className="book-grid">{items.map(b=><article className="book" key={b.id}><button type="button" className="book-button" onClick={()=>onDetails(b)} aria-label={'View '+b.title}><Cover b={b}/></button><div className="book-info"><span className={b.copies?'badge':'badge wait'}>{b.copies?b.copies+' available':'All copies on loan'}</span><h3><button className="text-button" onClick={()=>onDetails(b)}>{b.title}</button></h3><p className="quiet small">{b.author}</p></div></article>)}</div>:<p className="empty">No matching books. Try another search or clear a filter.</p>}</section>;
}
function Dashboard({role,profile,student,tab,setTab,onCatalog,doRenew,doCancel,notify,onVerify,now,inventory,bookById,applyCatalog,availability}){
 const def=roles.find(r=>r.key===role), borrower=['student','faculty'].includes(role);
 const shortcuts=borrower?['My loans','Reservations','For you']:role==='librarian'?['Student verification','Catalog & copies','Issue & return','Reservation queue','Book overviews']:['User accounts','Library policies','Analytics','Audit log'];
 const label=t=>t==='For you'?'Recommendations':t; const active=profile.reservations.filter(r=>activeReservation(r,now));
 const itemList=(rows,render,empty)=><div className="rows">{rows.length?rows.map(render):<p className="empty">{empty}</p>}</div>;
 return <section className="workspace"><aside className="side"><p className="eyebrow">{def.name} PORTAL</p>{def.tabs.map(t=><button key={t} type="button" aria-current={tab===t?'page':undefined} className="side-button" onClick={()=>setTab(t)}>{label(t)}</button>)}<button className="side-button" onClick={onCatalog}>Browse public catalog ↗</button></aside><section className="dash view-enter" key={role+':'+tab}><div className="eyebrow">WORKSPACE / {def.name.toUpperCase()}</div><h2>{tab==='Overview'?def.name+' dashboard':label(tab)}</h2>
 {role==='student'&&<div className={'verification '+(profile.studentType==='pending'?'pending':'')}><strong>{profile.studentType==='pending'?'Pending librarian verification':policies[profile.studentType].label+' · Verified'}</strong><p>{profile.studentType==='pending'?'Visit the librarian to verify whether you are a Regular or PhD student. Browse now; reservations and renewals unlock after verification.':policies[profile.studentType].description+' applies. Loan periods and limits are not configured in this preview.'}</p></div>}{role==='faculty'&&<div className='verification'><strong>Faculty lending policy</strong><p>Faculty policy is separate; loan periods and limits are not configured in this preview.</p></div>}{tab==='Overview'&&<><p className="quiet">{borrower?'See your library activity and find your next read.':'Explore your tools below. Data and actions here are for demonstration.'}</p>{borrower&&<div className="stats"><div><strong>{profile.loans.length}</strong><span>Current loans</span></div><div><strong>{active.length}</strong><span>Active reservations</span></div><div><strong>₹0</strong><span>Demo fines</span></div></div>}<div className="shortcut-grid">{shortcuts.map(t=><button className="shortcut" key={t} onClick={()=>setTab(t)}>{label(t)} <span>↗</span></button>)}</div>{borrower&&<><h3>Due dates</h3>{itemList(profile.loans,l=><div className="row" key={l.id}><span>{bookById(l.id).title}</span><small>{l.due}</small></div>,'No current loans.')}</>}</>}
 {borrower&&tab==='My loans'&&itemList(profile.loans,l=><div className="row" key={l.id}><div><strong>{bookById(l.id).title}</strong><p className="quiet small">{l.due}</p></div><button className="ghost" type="button" disabled={!canRequestRenewal(role,profile,l)} onClick={()=>doRenew(l.id)}>{l.renewed?'Renewed':'Request renewal'}</button></div>,'No current loans.')}
 {borrower&&tab==='Reservations'&&<><p className="quiet">Available copies can be held at the library desk for 24 hours. Unavailable titles go onto the waitlist.</p>{itemList(profile.reservations,r=>{
 const expired=!activeReservation(r,now);
 return <div className="row" key={r.bookId+':'+r.createdAt}><div><strong>{bookById(r.bookId).title}</strong><p><span className={expired||r.kind==='queued'?'badge wait':'badge'}>{expired?'Expired':r.kind==='hold'?'Reserved for pickup':'Waitlisted'}</span></p>{r.expiresAt&&<p className="quiet small">Pickup deadline: {new Date(r.expiresAt).toLocaleString()} · Library desk</p>}</div>{!expired&&<button className="ghost" onClick={()=>doCancel(r.bookId)}>{r.kind==='hold'?'Release hold':'Leave waitlist'}</button>}</div>
 },'No reservations yet. Browse the catalog to hold a copy or join the waitlist.')}</>}
 {borrower&&tab==='Notifications'&&itemList(profile.messages,(m,i)=><div className="row" key={i}>{m}</div>,'No notifications.')}
 {borrower&&tab==='History'&&itemList(profile.history,(event,i)=><div className='row' key={i}><span>{event.text}</span><small>{new Date(event.at).toLocaleString()}</small></div>,'No activity recorded yet.')}
 {borrower&&tab==='Fines'&&<div className="row"><strong>Current balance</strong><span>₹0 · demo</span></div>}
 {borrower&&tab==='Profile'&&<div className="row"><strong>{def.label}</strong><span>{def.id} · demo account</span></div>}
 {borrower&&tab==='For you'&&<><p className="quiet">Sample recommendations. No AI service is connected.</p><div className="rows">{[3,5].map(id=>inventory.find(b=>b.id===id)).filter(Boolean).map(b=><div className="row" key={b.id}><strong>{b.title}</strong><small>{b.author}</small></div>)}</div></>}
 {role==='librarian'&&tab==='Student verification'&&<><p className='quiet'>Confirm the student type in person before assigning a lending policy. This only updates the demo session.</p><div className='row'><div><strong>{roles[0].id} · Demo student</strong><p className='quiet small'>{student.studentType==='pending'?'Awaiting verification':policies[student.studentType].label+' · Verified'}</p></div>{student.studentType==='pending'&&<div className='actions'><button className='ghost' onClick={()=>onVerify('regular')}>Verify as Regular</button><button className='primary' onClick={()=>onVerify('phd')}>Verify as PhD</button></div>}</div></>}{role==='librarian'&&tab==='Catalog & copies'&&<CatalogManager books={inventory} availability={availability} apply={applyCatalog}/>}
 {!borrower&&tab!=='Overview'&&tab!=='Student verification'&&!(role==='librarian'&&tab==='Catalog & copies')&&<><p className="quiet">Interface preview. No live staff data is connected.</p><div className="shortcut-grid">{(staffScreens[tab]||[]).map(a=><button className="shortcut" key={a} onClick={()=>notify(a+' is a preview action. No records were changed.')}>{a} <span>↗</span></button>)}</div></>}
 </section></section>;
}
function App(){
 const [overviewToken,setOverviewToken]=useState(null);
 const [role,setRole]=useState(null),[page,setPage]=useState('public'),[tab,setTab]=useState('Overview'),[now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(timer)},[]);
 const [login,setLogin]=useState(false),[detail,setDetail]=useState(null),[intent,setIntent]=useState(null),[notice,notify]=useState('');
 const [query,setQuery]=useState(''),[category,setCategory]=useState('All'),[available,setAvailable]=useState(false);
 const [profiles,setProfiles]=useState(()=>Object.fromEntries(roles.map(r=>[r.key,newProfile(r.key)])));
 const signed=roles.find(r=>r.key===role),profile=profiles[role];
 const [inventory,setInventory]=useState(()=>books);
 const nextId=useRef(Math.max(0,...books.map(b=>b.id))+1);
 const bookById=id=>inventory.find(b=>b.id===id);
 const displayBook=id=>bookById(id)??{id,title:'Removed library title'};
 const availability=b=>copiesLeft(b,profiles,now);
 const subjects=[...new Set(inventory.map(b=>b.category))];
 const catalog=inventory.map(b=>({...b,copies:availability(b)}));
 function applyCatalog(action){
  if(role!=='librarian')return {error:'Only the demo librarian can manage the catalog.'};
  const result=changeCatalog(inventory,action.type==='add'?{...action,id:nextId.current}:action,profiles,Date.now());
  if(!result.error){if(action.type==='add')nextId.current++;setInventory(result.list);if(category!=='All'&&!result.list.some(b=>b.category===category))setCategory('All');notify(result.message);}
  return result;
 }
 function home(toCatalog=false){setPage('public');if(toCatalog)requestAnimationFrame(()=>document.getElementById('catalog')?.scrollIntoView({block:'start'}));else window.scrollTo({top:0,behavior:'instant'})}
 function dashboard(t='Overview'){setPage('dashboard');setTab(t);setDetail(null);window.scrollTo(0,0)}
 function update(k,fn){setProfiles(prev=>({...prev,[k]:fn(prev[k])}))}
 function reserve(k,b){
  if(!b){notify('This book is no longer in the demo catalog.');return}
  const result=reserveDemo(profiles,k,b);
  if(result.decision==='login'){setIntent(b.id);setDetail(null);setLogin(true);return}
  if(result.decision==='verification'){dashboard();notify('A librarian needs to verify your student type first.');return}
  if(result.decision==='hold'||result.decision==='queue'){
   setProfiles(prev=>reserveDemo(prev,k,b).profiles);setNow(Date.now());dashboard('Reservations');
   notify(result.decision==='hold'?'Copy held for 24 hours. Collect it at the library desk.':'Added to the demo waitlist.');return;
  }
  if(result.decision==='duplicate')setDetail(null);
  notify(result.decision==='duplicate'?'You already have an active reservation for this title.':'Reservations are for student and faculty accounts.');
 }
 function signIn(k){setRole(k);setLogin(false);const pending=intent;setIntent(null);dashboard();if(pending)reserve(k,bookById(pending))}
 function signOut(){setRole(null);setPage('public');setDetail(null);setIntent(null);notify('Signed out of the demo.');window.scrollTo(0,0)}
 function verify(kind){if(!verifyStudent(role,profiles.student,kind))return;update('student',x=>verifyStudent(role,x,kind)||x);notify('Demo student verified as '+policies[kind].label+'.')}
 function renew(id){if(!canRequestRenewal(role,profile,profile?.loans.find(l=>l.id===id)))return;update(role,x=>({...x,loans:x.loans.map(l=>l.id===id?{...l,due:'Demo renewal recorded',renewed:true}:l),messages:['Demo renewal recorded for '+bookById(id).title+'.',...x.messages]}));notify('Demo renewal recorded.')}
 function cancel(id){const msg='Reservation cancelled for '+bookById(id).title+'.';update(role,x=>({...x,reservations:x.reservations.filter(r=>r.bookId!==id||!activeReservation(r)),messages:[msg,...x.messages],history:[{text:msg,at:Date.now()},...x.history]}));notify('Demo reservation cancelled.');}
 return <><a className="skip" href="#main">Skip to content</a><header><div className="top"><button className="brand" onClick={()=>home()}><span aria-hidden="true">▤</span> Campus Library</button><nav aria-label="Main menu"><button className="ghost" onClick={()=>home(true)}>Catalog</button>{signed?<><button className="ghost" onClick={()=>dashboard()}>Dashboard</button><button className="primary" onClick={signOut}>Sign out</button></>:<button className="primary" onClick={()=>setLogin(true)}>Sign in ↗</button>}</nav></div></header><main id="main">
 {page==='dashboard'&&signed?<Dashboard inventory={inventory} bookById={displayBook} applyCatalog={applyCatalog} availability={availability} role={role} profile={profile} student={profiles.student} now={now} onVerify={verify} tab={tab} setTab={setTab} onCatalog={()=>home(true)} doRenew={renew} doCancel={cancel} notify={notify}/>:<><section className="hero"><div className="hero-text"><p className="eyebrow">THE DIGITAL FRONT DOOR</p><h1>A little more<br/>room to read.</h1><p>Explore the library collection, see what’s available, and sign in when you’re ready to make it yours.</p><div className="actions"><button className="primary" onClick={()=>home(true)}>Browse the catalog ↓</button><button className="ghost" onClick={()=>signed?dashboard():setLogin(true)}>{signed?'Open dashboard':'Sign in to your library'}</button></div></div><div className="art" aria-hidden="true"><span className="orbit"></span><div className="spine one">DESIGN</div><div className="spine two">THE LIBRARY</div><div className="spine three">ALGORITHMS</div><span className="spark">✦</span></div></section><Catalog subjects={subjects} items={findBooks(query,category,available,catalog)} query={query} setQuery={setQuery} category={category} setCategory={setCategory} available={available} setAvailable={setAvailable} onDetails={setDetail}/><section className="about section"><div className="eyebrow">02 / ABOUT</div><h2>One library, four ways in.</h2><p>Browse as a guest. Students and faculty sign in for loans and reservations; librarians and administrators use separate workspaces for their own responsibilities.</p></section></>}
 </main><footer><span>Campus Library</span><span>UI preview · Sample data · No real accounts</span></footer>
 {notice&&<div className="toast" role="status">{notice}<button aria-label="Dismiss message" onClick={()=>notify('')}>×</button></div>}
 {login&&<Login onClose={()=>{setLogin(false);setIntent(null)}} onSignIn={signIn} gated={!!intent}/>}
 {detail&&<Modal onClose={()=>setDetail(null)} label={detail.title}><div className="detail"><Cover b={detail} small/><div><p className="eyebrow">{detail.category}</p><h2>{detail.title}</h2><p className="quiet">{detail.author}</p><OverviewPanel book={detail} token={overviewToken} setToken={setOverviewToken}/><span className={detail.copies?'badge':'badge wait'}>{detail.copies?detail.copies+' copies available':'All copies on loan'}</span><div className="actions detail-actions">{!signed||['student','faculty'].includes(role)?<button className="primary" onClick={()=>reserve(role,bookById(detail.id))}>{!signed?'Sign in to reserve':detail.copies?'Hold for 24 hours':'Join waitlist'}</button>:<p className="quiet">Only borrower accounts can reserve titles.</p>}{detail.copies>0&&<p className="quiet small">Collect from the library desk within 24 hours of placing a hold.</p>}</div></div></div></Modal>}
 </>;
}
createRoot(document.getElementById('root')).render(<App/>);


