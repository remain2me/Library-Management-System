import {seedBooks} from './seed-books.js';
export const roles=[
 {key:'student',name:'Student',symbol:'✦',label:'Student ID',id:'STU-1001',desc:'Your books and reservations',tabs:['Overview','My loans','Reservations','History','Notifications','Fines','For you','Profile']},
 {key:'faculty',name:'Faculty',symbol:'✎',label:'Faculty ID',id:'FAC-1001',desc:'Teaching and research',tabs:['Overview','My loans','Reservations','History','Notifications','Fines','For you','Profile']},
 {key:'librarian',name:'Librarian',symbol:'▤',label:'Librarian ID',id:'LIB-1001',desc:'Daily library operations',tabs:['Overview','Student verification','Catalog & copies','Issue & return','Reservation queue','Fines','Book overviews','Reports']},
 {key:'admin',name:'Admin',symbol:'⚙',label:'Email',id:'admin@example.test',desc:'Accounts and policy',tabs:['Overview','User accounts','Roles & permissions','Library policies','Analytics','Audit log']}
];
const tones=['clay','teal','purple','gold','navy','green'];
const simulatedOnLoan=new Set([3,9]);
export const books=seedBooks.map(([title,author,category,year,totalCopies],i)=>({
 id:i+1,title,author,category,year,totalCopies,copies:simulatedOnLoan.has(i+1)?0:totalCopies,
 tone:tones[i%tones.length],tag:String(i+1).padStart(2,'0')+' / '+category,
 about:'Published '+year+' · '+category+'. This seed entry has no book overview yet.'
}));
export const policies={
 regular:{label:'Regular student',description:'Regular student lending policy'},
 phd:{label:'PhD student',description:'PhD student lending policy'},
 faculty:{label:'Faculty',description:'Faculty lending policy'}
};
export function verifyStudent(actor,profile,kind){
 if(actor!=='librarian'||!['regular','phd'].includes(kind)||profile.studentType!=='pending')return null;
 return {...profile,studentType:kind,messages:['Demo librarian verified your account as '+policies[kind].label+'.',...profile.messages]};
}
export function canRequestRenewal(role,profile,loan){return ['student','faculty'].includes(role)&&profile?.studentType!=='pending'&&!!loan&&!loan.renewed;}
export const demoPassword='demo1234';
export function findBooks(query='',category='All',available=false,catalog=books){
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return catalog.filter(b=>(category==='All'||b.category===category)&&(!available||b.copies>0)&&words.every(w=>(b.title+' '+b.author+' '+b.category+' '+b.about).toLowerCase().includes(w)));
}
export function checkLogin(role,id,password){return !!roles.find(r=>r.key===role&&r.id.toLowerCase()===id.trim().toLowerCase())&&password===demoPassword;}
export const HOLD_MS=24*60*60*1000;
export function activeReservation(r,now=Date.now()){return r.kind==='queued'||(r.kind==='hold'&&r.expiresAt>now);}
export function copiesLeft(book,profiles,now=Date.now()){
 return Math.max(0,book.copies-Object.values(profiles).flatMap(p=>p.reservations).filter(r=>r.bookId===book.id&&r.kind==='hold'&&activeReservation(r,now)).length);
}
export function reservationDecision(role,book,reservations,studentType,now=Date.now()){
 if(!role)return 'login';
 if(!['student','faculty'].includes(role))return 'borrower-only';
 if(role==='student'&&studentType==='pending')return 'verification';
 if(!book)return 'not-found';
 if(reservations.some(r=>r.bookId===book.id&&activeReservation(r,now)))return 'duplicate';
 return book.copies>0?'hold':'queue';
}
export function reserveDemo(profiles,role,book,now=Date.now()){
 const p=profiles[role];
 const decision=reservationDecision(role,book&&{...book,copies:copiesLeft(book,profiles,now)},p?.reservations??[],p?.studentType,now);
 if(decision!=='hold'&&decision!=='queue')return {profiles,decision};
 const row={bookId:book.id,kind:decision==='hold'?'hold':'queued',createdAt:now,expiresAt:decision==='hold'?now+HOLD_MS:null};
 const event={text:(decision==='hold'?'Pickup hold placed for ':'Joined the demo waitlist for ')+book.title+'.',at:now};
 return {decision,profiles:{...profiles,[role]:{...p,reservations:[row,...p.reservations],messages:[event.text,...p.messages],history:[event,...p.history]}}};
}
const sampleOverviews={
 1:'A concise introduction to C, covering types, control flow, functions, pointers and the standard library, with short examples and exercises.',
 2:'A guide to making code easier to read and maintain through clearer names, smaller functions and refactoring.',
 3:'An introduction to algorithm design and analysis, from sorting and data structures to graphs and dynamic programming.',
 6:'A broad textbook on artificial intelligence, including search, reasoning, planning and machine learning.',
 8:'An introduction to database design, SQL, relational models and transactions.',
 9:'A layered introduction to computer networks, from data transmission to internet protocols and network applications.',
 20:'An introduction to big questions about space, time, black holes and the universe.'
};
export function bookPreview(book){
 const stored=typeof book?.overview==='string'?book.overview.trim():'';
 if(stored)return {label:'Library overview',text:stored};
 const sample=book?.hideSeedOverview?null:sampleOverviews[book?.id];
 return sample?{label:'Sample overview for the demo',text:sample}:{label:'Catalog preview',text:'No book overview is available yet. Browse the title, author, subject and publication year below.'};
}
export function newProfile(role){
 return {studentType:role==='student'?'pending':null,reservations:[],history:[],loans:role==='student'?[{id:1,due:'Demo due date: 24 Dec',renewed:false},{id:20,due:'Demo due date: 27 Dec',renewed:false}]:role==='faculty'?[{id:17,due:'Demo due date: 30 Dec',renewed:false}]:[],messages:['Welcome to the Campus Library preview.']};
}

