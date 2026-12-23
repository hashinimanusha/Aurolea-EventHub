'use strict';
const DEMO=location.protocol==='file:'||new URLSearchParams(location.search).get('demo')==='1';
const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'LKR '+Number(n||0).toLocaleString('en-LK',{maximumFractionDigits:2});
const dateText=d=>new Date(d+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const cats=['Music','Technology','Food','Workshop','Lifestyle','Other'];
const symbols={Music:'♫',Technology:'⌘',Food:'✺',Workshop:'✎',Lifestyle:'☀',Other:'✳'};
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
let session=DEMO?null:store.get('eb-pro-session'), events=[], bookings=[], category='All', search='', locationFilter='All', sort='date', adminTab='overview', renderId=0, pendingBooking=null;
const seed=[['Music under the stars','Music','Colombo','2027-01-15',2500,100,'An evening of live music and local artists.'],['Future Tech Expo','Technology','Ratmalana','2027-01-20',1000,50,'Explore software, robotics and student innovations.'],['Taste of Sri Lanka','Food','Galle','2027-01-25',1500,75,'Discover local flavours and street food.'],['Design & Create','Workshop','Colombo','2027-02-06',1800,30,'A hands-on creative workshop for beginners.'],['Sunset Yoga','Lifestyle','Tangalle','2027-02-13',1200,40,'A relaxed outdoor wellness session.'],['Campus Coding Day','Technology','Moratuwa','2027-02-20',750,60,'Learn and build with fellow students.']];
const demoUsers=[{user_id:'demo-customer',name:'Demo Customer',email:'customer@example.com',role:'customer',city:'Colombo',phone:'0771234567',age:22},{user_id:'demo-admin',name:'Demo Admin',email:'admin@example.com',role:'admin',city:'Colombo',phone:'0000000000',age:28}];
const uid=()=>globalThis.crypto?.randomUUID?.()||'demo-'+Date.now()+'-'+Math.random().toString(36).slice(2);
function initialDemo(){
 const list=seed.map(([event_name,category,location,date,price,capacity,description],i)=>({event_id:'sample-'+(i+1),event_name,category,location,date,price,capacity,available_tickets:capacity,description,active:true}));
 Object.assign(list[0],Inventory.configure(null,[{category_id:'standard',name:'Regular',price:2500,capacity:70},{category_id:'vip',name:'VIP',price:4000,capacity:30}]));
 return {events:list,users:demoUsers.map(u=>({...u})),bookings:[]};
}
let demo=DEMO?(store.get('aurolea-demo-v4')||initialDemo()):null;
const saveDemo=()=>store.set('aurolea-demo-v4',demo);
async function demoSign(role){session={user:demo.users.find(u=>u.role===role),token:'demo'};toast('Demo '+role+' session started.');await afterSignIn();}
function requireDemo(admin=false){if(!session||admin&&session.user.role!=='admin')throw Error('Sign in with the appropriate demo account.');}
function demoJoined(b){return {...b,event:demo.events.find(e=>e.event_id===b.event_id),customer:demo.users.find(u=>u.user_id===b.user_id)}}
async function demoApi(p,method,b){
 const id=p.split('/').at(-1);
 if(p==='/api/events'&&method==='GET')return demo.events.filter(e=>e.active);
 if(p==='/api/profile'){requireDemo();const u=demo.users.find(x=>x.user_id===session.user.user_id);if(method==='PUT'){Object.assign(u,{name:b.name,phone:b.phone,city:b.city,age:b.age});saveDemo();}return {...u};}
 if(p==='/api/admin/events'){requireDemo(true);return demo.events;}
 if(p==='/api/admin/users'){requireDemo(true);return demo.users;}
 if(p==='/api/admin/stats'){
   requireDemo(true);const active=demo.bookings.filter(b=>b.status==='Confirmed'),byEvent=demo.events.map(e=>({name:e.event_name,tickets:active.filter(b=>b.event_id===e.event_id).reduce((s,b)=>s+b.quantity,0),revenue:active.filter(b=>b.event_id===e.event_id).reduce((s,b)=>s+b.total_amount,0)})).filter(e=>e.tickets);
   function group(len){const rows={};for(const b of active){const key=b.created_at.slice(0,len);rows[key]??={_id:key,revenue:0,tickets:0,bookings:0};rows[key].revenue+=b.total_amount;rows[key].tickets+=b.quantity;rows[key].bookings++;}return Object.values(rows).sort((a,b)=>a._id.localeCompare(b._id));}
   const live=demo.events.filter(e=>e.active);
   return {users:demo.users.filter(u=>u.role==='customer').length,events:live.length,bookings:active.length,revenue:active.reduce((s,b)=>s+b.total_amount,0),byEvent,byMonth:group(7),byDay:group(10),cancelled:demo.bookings.filter(b=>b.status==='Cancelled').length,tickets:active.reduce((n,b)=>n+b.quantity,0),capacity:live.reduce((n,e)=>n+e.capacity,0),available:live.reduce((n,e)=>n+e.available_tickets,0)};
 }
 if(p==='/api/admin/bookings'){requireDemo(true);return demo.bookings.map(demoJoined);}
 if(p==='/api/bookings'&&method==='GET'){requireDemo();return demo.bookings.filter(b=>b.user_id===session.user.user_id).map(demoJoined);}
 if(p==='/api/bookings'&&method==='POST'){
   requireDemo();const e=demo.events.find(e=>e.event_id===b.event_id&&e.active&&e.date>=new Date().toISOString().slice(0,10));
   if(!e)throw Error('Event unavailable.');const r=Inventory.reserve(e,b.category_id,b.quantity);Object.assign(e,r.inventory);
   const booking_id=uid(),amount=r.amount;demo.bookings.unshift({booking_id,user_id:session.user.user_id,event_id:e.event_id,ticket_category_id:r.category_id,ticket_category_name:r.category_name,unit_price:r.unit_price,quantity:b.quantity,total_amount:amount,status:'Confirmed',created_at:new Date().toISOString(),payment:{payment_id:uid(),booking_id,amount,payment_method:b.payment_method,status:'Simulated'},tickets:Array.from({length:b.quantity},()=>({ticket_id:uid(),booking_id,event_id:e.event_id,ticket_category_id:r.category_id,ticket_category_name:r.category_name,status:'Valid'}))});
   saveDemo();return {booking_id};
 }
 if(p.startsWith('/api/bookings/')&&method==='DELETE'){
   requireDemo();const b=demo.bookings.find(b=>b.booking_id===id&&b.status==='Confirmed'&&(session.user.role==='admin'||b.user_id===session.user.user_id));if(!b)throw Error('Booking not found.');
   const e=demo.events.find(e=>e.event_id===b.event_id);Object.assign(e,Inventory.restore(e,b.ticket_category_id,b.quantity));b.status='Cancelled';b.payment.status='Voided';b.tickets.forEach(t=>t.status='Cancelled');saveDemo();return {};
 }
 if(p.startsWith('/api/events')&&method!=='GET'){
   requireDemo(true);if(method==='POST'){demo.events.push({...b,...Inventory.configure(null,b.ticket_categories||[{category_id:'standard',name:'Standard',price:b.price,capacity:b.capacity}]),event_id:uid(),active:true});}
   else{const e=demo.events.find(e=>e.event_id===id);if(!e)throw Error('Event not found.');if(method==='DELETE')e.active=false;else{const inventory=Inventory.configure(e,b.ticket_categories||[{category_id:'standard',name:'Standard',price:b.price,capacity:b.capacity}]);Object.assign(e,b,inventory);}}
   saveDemo();return {};
 }
 throw Error('This feature is available in the connected version.');
}
async function api(p,method='GET',body){if(DEMO)return demoApi(p,method,body);const r=await fetch(p,{method,headers:{'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.token}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await r.json();if(!r.ok){if(r.status===401&&session){session=null;store.set('eb-pro-session',null);nav();}throw Error(data.message||'Request failed.');}return data;}
let toastTimer;function toast(msg){$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3500);}
const btn=(label,action,id='',cls='')=>`<button type="button" class="btn ${cls}" data-action="${action}" data-id="${esc(id)}">${label}</button>`;
const badge=s=>`<span class="status ${esc(String(s).toLowerCase())}">${esc(s)}</span>`;
const field=(label,name,type='text',value='',extra='',full=false)=>`<label class="field ${full?'full':''}">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${extra}></label>`;
// Homepage presentation only. Existing API, account, booking and admin code is preserved.
const homePages=['explore','events','about','contact'];
const categoriesIcons={Music:'♫',Technology:'⌘',Food:'♨',Workshop:'✎',Lifestyle:'☀',Other:'✦'};
function nav(){
  const route=location.hash.slice(1)||'explore';
  const page=route.startsWith('event/')?'events':route;
  const links=[['explore','Home'],['events','Events'],['about','About us'],['contact','Contact']];
  if(session)links.push(['tickets','My tickets']);
  if(session?.user.role==='customer')links.push(['profile','My profile']);
  if(session?.user.role==='admin')links.push(['admin','Admin dashboard']);
  $('#navlinks').innerHTML=links.map(([id,label])=>`<a href="#${id}" class="${page===id?'current':''}" ${page===id?'aria-current="page"':''}>${label}</a>`).join('');
  $('#account').innerHTML=session?`<small class="account-name">${esc(session.user.name)}</small>${btn('Sign out','logout','','outline small')}`:`<button type="button" class="admin-entry" data-action="admin-login">Admin login</button>${btn('Member login','login','','outline small')}${btn('Sign up','register','','small')}`;
}
// Artwork is illustrative category photography, not a photograph of the actual event.
function photoClass(e){
  if(e.category==='Technology'&&/coding|campus|programming/i.test(e.event_name))return 'photo-coding';
  return 'photo-'+String(e.category||'Other').toLowerCase().replace(/[^a-z]/g,'');
}
function hasPoster(e){return typeof e.poster==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(e.poster);}
function eventPhoto(e){return hasPoster(e)?`<img class="event-poster" src="${esc(e.poster)}" alt="Poster for ${esc(e.event_name)}" loading="lazy">`:'<div class="photo" aria-hidden="true"></div>';}
function art(e){
  return `<div class="art ${photoClass(e)}">${eventPhoto(e)}<span class="art-label">${esc(e.category)}</span></div>`;
}
function card(e){
  const sold=e.available_tickets<=0;
  return `<article class="event-card"><a class="event-art-link" href="${eventHash(e.event_id)}" aria-label="View ${esc(e.event_name)}">${art(e)}</a><div class="event-content">
    <div class="event-meta"><span class="date">${esc(dateText(e.date))}</span><span class="event-availability ${sold?'sold-out':''}">${sold?'Sold out':e.available_tickets+' available'}</span></div>
    <h3><a class="event-card-title" href="${eventHash(e.event_id)}">${esc(e.event_name)}</a></h3><p class="muted location-line">⌖ ${esc(e.location)}</p>
    <p class="desc">${esc(e.description)}</p>
    <div class="event-bottom"><div><small>From / ticket</small><div class="price">${money(e.price)}</div></div>${btn(sold?'View event':'Book now','details',e.event_id,'small')}</div>
  </div></article>`;
}
function filterEvents(){
  const q=search.trim().toLowerCase();
  const list=events.filter(e=>(category==='All'||e.category===category)&&(locationFilter==='All'||e.location===locationFilter)&&[e.event_name,e.location,e.description,e.category].join(' ').toLowerCase().includes(q));
  list.sort((a,b)=>sort==='price'?a.price-b.price:a.date.localeCompare(b.date));
  $('#event-count').textContent=list.length+' '+(list.length===1?'event':'events')+' found';
  $('#event-grid').innerHTML=list.length?list.map(card).join(''):'<div class="empty">No events match your search. <button class="btn outline small" data-action="reset-filter">Clear filters</button></div>';
  $('#chips').innerHTML=['All',...cats].map(c=>`<button class="chip ${c===category?'active':''}" aria-pressed="${c===category}" data-action="category" data-id="${c}">${c==='All'?'All events':c}</button>`).join('');
  document.querySelectorAll('.category-tile').forEach(b=>b.classList.toggle('selected',b.dataset.id===category));
  if($('#location-filter'))$('#location-filter').value=locationFilter;
}
function home(){
  const locations=[...new Set(events.map(e=>e.location))].sort();
  const featured=events.filter(e=>e.available_tickets>0).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,2);
  const categories=cats.map(c=>`<button class="category-tile" data-action="category-tile" data-id="${c}"><span class="category-icon" aria-hidden="true">${categoriesIcons[c]}</span><span><b>${c}</b><small>${events.filter(e=>e.category===c).length} events</small></span><span class="category-arrow" aria-hidden="true">↗</span></button>`).join('');
  const featuredCards=featured.map(e=>`<article class="featured-card ${photoClass(e)}">${eventPhoto(e)}<div class="featured-shade"></div><div class="featured-content"><span class="feature-tag">${esc(e.category)}</span><h3>${esc(e.event_name)}</h3><p>${esc(dateText(e.date))} · ${esc(e.location)}</p><div class="featured-bottom"><b>${money(e.price)}</b>${btn('View event ↗','details',e.event_id,'small')}</div></div></article>`).join('');
  return `<div class="wrap home-wrap">
    <section class="hero" id="home">
      <div class="hero-visual photo-music" aria-hidden="true"><div class="photo"></div></div><div class="hero-shade"></div>
      <div class="hero-content"><div class="eyebrow"><span class="hero-dot"></span> DISCOVER EVENTS IN SRI LANKA</div><h1>Life happens<br><em>live.</em></h1><p>From unforgettable concerts to inspiring workshops, find your next experience and book your tickets in one place.</p><form id="hero-search-form" class="hero-search-form" role="search" aria-label="Find an event"><label for="hero-search" class="visually-hidden">Search events by name, location or category</label><div class="hero-search-field"><span class="search-glyph" aria-hidden="true"></span><input id="hero-search" name="query" type="search" placeholder="Search events, cities, categories…" value="${esc(search)}" maxlength="120" autocomplete="off"></div><button type="submit" class="btn hero-search-button">Search events <span aria-hidden="true">→</span></button></form><div class="hero-actions"><button type="button" class="hero-text-action" data-action="scroll">Browse all events ↗</button>${session?'':btn('Create your account','register','','outline small')}</div></div>
      <div class="hero-caption">Illustrative event imagery</div>
    </section>
    <section class="category-section"><div class="section-head"><div><h2>Explore by category</h2><p>Find something that matches your interests.</p></div></div><div class="category-grid">${categories}</div></section>
    ${featured.length?`<section><div class="section-head"><div><h2>Featured events</h2><p>Discover a selection of upcoming events with tickets available.</p></div><button class="text-link" data-action="scroll">View all events ↗</button></div><div class="featured-grid">${featuredCards}</div></section>`:''}
    <section id="browse" class="catalogue-section"><div class="section-head"><div><h2>Upcoming events</h2><p>Search, compare and reserve your next experience.</p></div><small id="event-count" aria-live="polite"></small></div>
      <div class="searchbar"><div class="search-field"><label for="search">Search events</label><input id="search" type="search" placeholder="Event name, keyword or category" value="${esc(search)}"></div><div class="search-field"><label for="location-filter">Location</label><select id="location-filter"><option value="All">All locations</option>${locations.map(l=>`<option value="${esc(l)}" ${l===locationFilter?'selected':''}>${esc(l)}</option>`).join('')}</select></div><div class="search-field"><label for="sort">Sort by</label><select id="sort"><option value="date" ${sort==='date'?'selected':''}>Soonest first</option><option value="price" ${sort==='price'?'selected':''}>Lowest price</option></select></div></div>
      <div class="chips" id="chips"></div><div class="event-grid" id="event-grid"></div>
    </section>
    <section class="about-section" id="about-section"><div><h2>About Aurolea EventHub</h2><p>This university-developed event booking platform makes it easy to browse events, reserve tickets and manage bookings. It brings the customer and administrator experience together using MongoDB and Node.js.</p><a class="text-link" href="#events">Find your next event ↗</a></div><div class="how-grid"><div><span class="how-icon">⌕</span><h3>Discover</h3><p>Search by name, location or category.</p></div><div><span class="how-icon">▣</span><h3>Reserve</h3><p>Select a quantity and confirm your booking.</p></div><div><span class="how-icon">✓</span><h3>Manage</h3><p>View your tickets or cancel in your account.</p></div></div></section>
    <section class="contact-section" id="contact-section"><div><h2>Need booking help?</h2><p>Review your booking history and cancellation options in My tickets. This is a university demonstration; no real payments are collected.</p></div><div class="actions">${session?'<a class="btn" href="#tickets">My tickets</a>':btn('Sign in to manage tickets','login')}${btn('Contact information','contact-info','','outline')}</div></section>
  </div>`;
}
function modal(title,body,kind='standard'){
  const dialog=$('#modal');dialog.dataset.kind=kind;
  $('#modal-body').innerHTML=`<div class="modal-head"><h2 id="modal-title">${title}</h2><button type="button" class="close" aria-label="Close dialog" data-action="close">×</button></div>${body}`;
  if(!dialog.open)dialog.showModal();
}
function closeModal(){if($('#modal').open)$('#modal').close();}
// Role-aware authentication. The server, not the UI, authorizes privileged API calls.
const authPortalRole=mode=>mode==='admin'?'admin':'customer';
async function authenticatePortal(mode,details){
  const result=await api(mode==='signup'?'/api/register':'/api/login','POST',details);
  if(!result?.user||!result.token)throw Error('Authentication did not return a valid session.');
  if(result.user.role!==authPortalRole(mode))throw Error(mode==='admin'?'This account is not an administrator. Use Member login.':'This is an administrator account. Use Admin login.');
  return result;
}
function authModal(mode='member'){
  const signup=mode==='signup',adminMode=mode==='admin';
  const title=signup?'Create a member account':adminMode?'Administrator login':'Member login';
  const desc=signup?'Register to reserve events and access your digital tickets.':adminMode?'Sign in with the administrator account configured for this project.':'Sign in to book your next experience and manage your tickets.';
  const navButton=(label,action,selected)=>`<button type="button" class="auth-tab ${selected?'selected':''}" data-action="${action}" aria-pressed="${selected}">${label}</button>`;
  const tabs=`<div class="auth-tabs" role="group" aria-label="Choose account access">${navButton('Member login','login',!signup&&!adminMode)}${navButton('Sign up','register',signup)}${navButton('Admin login','admin-login',adminMode)}</div>`;
  const demoNote=DEMO?`<div class="auth-demo-note">Offline preview — use the sample ${adminMode?'administrator':'member'} account. No real credentials are required or stored.</div>`:'';
  const sample=DEMO?{name:'Demo Member',email:adminMode?'admin@example.com':'member@example.com',phone:'0771234567',city:'Colombo',age:'22',password:'DemoPassword123!'}:{};
  const registrationFields=signup?field('Full name','name','text',sample.name||'','required maxlength="100" autocomplete="name"',true)+field('Phone number','phone','tel',sample.phone||'','required pattern="\\+?[0-9]{9,15}" maxlength="16" autocomplete="tel"')+field('City','city','text',sample.city||'','required maxlength="100" autocomplete="address-level2"')+field('Age','age','number',sample.age||'','required min="1" max="120" step="1"'):'';
  modal(title,`<div class="auth-layout">
    <aside class="auth-visual ${adminMode?'admin-visual':'member-visual'}"><span class="auth-visual-brand"><span class="brand-logo" aria-hidden="true"></span><span>Aurolea EventHub</span></span><div class="auth-ticket" aria-hidden="true"><span class="auth-ticket-main"><small>AUROLEA EVENTHUB</small><b>${adminMode?'ADMIN ACCESS':'MEMBER PASS'}</b><span>${adminMode?'Management console':'Your next experience'}</span></span><span class="auth-ticket-stub"><span class="brand-logo ticket-logo"></span></span></div><h3>${adminMode?'Your event workspace.':'Your next event is waiting.'}</h3><p>${adminMode?'Manage the catalogue, reservations and reports.':'Book experiences and find all your passes in one place.'}</p></aside>
    <section class="auth-content">${tabs}<p class="auth-description">${desc}</p>${demoNote}
    <form class="form-grid auth-form" data-form="${signup?'register':'login'}" data-auth-mode="${mode}">
      ${registrationFields}
      ${field('Email address','email','email',sample.email||'','required maxlength="254" autocomplete="email"',true)}
      <label class="field full">Password<div class="password-field"><input id="auth-password" name="password" type="password" value="${esc(sample.password||'')}" required minlength="8" autocomplete="${signup?'new-password':'current-password'}"><button type="button" class="password-toggle" data-action="toggle-password" aria-label="Show password">Show</button></div></label>
      ${signup?'<p class="auth-form-note field full">Use a password of at least 8 characters (maximum 72 bytes). Public registration creates member accounts only.</p>':''}
      <p class="error field full" role="alert"></p><button type="submit" class="btn auth-submit">${signup?(DEMO?'Try member sign-up':'Create account'):adminMode?(DEMO?'Continue as demo admin':'Sign in as administrator'):(DEMO?'Continue as demo member':'Sign in as member')} <span aria-hidden="true">→</span></button>
    </form>
    ${adminMode?'<p class="auth-form-note">Administrator accounts are provisioned by the project setup. Public admin sign-up is not available.</p>':signup?'<p class="auth-bottom">Already a member? <button type="button" class="footer-link" data-action="login">Sign in</button></p>':'<p class="auth-bottom">New to Aurolea EventHub? <button type="button" class="footer-link" data-action="register">Create an account</button></p>'}
    </section></div>`,'auth');
}
function togglePassword(button){
  const input=$('#auth-password');if(!input)return;
  const show=input.type==='password';input.type=show?'text':'password';button.textContent=show?'Hide':'Show';button.setAttribute('aria-label',show?'Hide password':'Show password');
}
function submitHeroSearch(){
  const input=$('#hero-search');if(!input||!$('#event-grid'))return;
  search=input.value.trim();category='All';locationFilter='All';
  $('#search').value=search;filterEvents();$('#browse').scrollIntoView({behavior:'smooth',block:'start'});
}
// Opening animation is deliberately brief and non-blocking after completion.
function finishIntro(){
  const intro=$('#opening-intro');if(!intro||intro.hidden)return;
  intro.hidden=true;
}
function initIntro(){
  const intro=$('#opening-intro');if(!intro)return;
  if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches){finishIntro();return;}
  intro.addEventListener('animationend',ev=>{if(ev.target===intro&&ev.animationName==='intro-exit')finishIntro();});
  setTimeout(finishIntro,2150);
}
// Dedicated event route. Uses only values returned by the unchanged events API.
function eventHash(id){return '#event/'+encodeURIComponent(String(id));}
function currentEventId(){
  const route=location.hash.slice(1);
  if(!route.startsWith('event/'))return null;
  try{return decodeURIComponent(route.slice(6));}catch{return '';}
}
function getEvent(id){return events.find(e=>String(e.event_id)===String(id));}
function firstTier(e){const list=Inventory.tiers(e);return list.find(t=>t.available>0)||list[0];}
function chosenTier(e,id){return id?Inventory.tiers(e).find(t=>t.category_id===id):firstTier(e);}
function bookingLimit(e,id){
  if(!e||e.active===false||e.date<new Date().toISOString().slice(0,10))return 0;
  return Math.max(0,Math.min(10,chosenTier(e,id)?.available||0));
}
function details(e){
  if(!e)throw Error('Event not found.');
  const hash=eventHash(e.event_id);
  if(location.hash===hash)render();else location.hash=hash;
}
function eventDetailsPage(e){
  if(!e)return `<div class="wrap detail-wrap"><div class="empty"><h2>Event unavailable</h2><p>This event may have been archived or removed.</p><a href="#events" class="btn" style="margin-top:18px">Browse all events</a></div></div>`;
  const list=Inventory.tiers(e),selected=firstTier(e);
  const available=Math.max(0,Math.floor(Number(e.available_tickets)||0)),limit=bookingLimit(e,selected.category_id);
  const capacity=Math.max(available,Math.floor(Number(e.capacity)||0));
  const fill=capacity>0?Math.round(available/capacity*100):0;
  const past=e.date<new Date().toISOString().slice(0,10);
  const availability=past?'Booking closed':available?'Tickets available':'Sold out';
  const bookingMessage=past?'This event date has passed.':'There are no tickets remaining for this event.';
  return `<div class="wrap detail-wrap">
    <nav class="event-crumb" aria-label="Breadcrumb"><a href="#events">← All events</a><span aria-hidden="true">/</span><span aria-current="page">${esc(e.event_name)}</span></nav>
    <section class="event-hero-detail">
      <div class="detail-hero-copy"><div class="detail-category">${esc(e.category)}</div><h1>${esc(e.event_name)}</h1>
        <div class="detail-meta"><span><span aria-hidden="true">▦</span> ${esc(dateText(e.date))}</span><span><span aria-hidden="true">⌖</span> ${esc(e.location)}</span></div>
        <span class="detail-state ${limit?'open':'closed'}"><span class="state-dot"></span>${availability}</span>
      </div>
      <div class="detail-hero-art ${photoClass(e)}">${eventPhoto(e)}<span class="detail-image-note">${hasPoster(e)?'Event poster':'Illustrative event image'}</span></div>
    </section>
    <div class="detail-columns">
      <div class="detail-main">
        <section class="detail-panel" aria-labelledby="info-title"><h2 id="info-title">About this event</h2><p class="detail-description">${esc(e.description)}</p><div class="detail-divider"></div><div class="detail-facts"><div><small>Event category</small><b>${esc(e.category)}</b></div><div><small>Location</small><b>${esc(e.location)}</b></div><div><small>Event date</small><b>${esc(dateText(e.date))}</b></div></div></section>
        <section class="detail-panel" aria-labelledby="tickets-title"><h2 id="tickets-title">Ticket options</h2><div class="tier-list">${list.map(t=>`<div class="detail-ticket-option ${t.available?'':'tier-sold'}"><div class="detail-ticket-icon" aria-hidden="true">▣</div><div class="detail-ticket-name"><h3>${esc(t.name)}</h3><p>${t.available} / ${t.capacity} available</p></div><strong>${money(t.price)}</strong></div>`).join('')}</div><div class="detail-availability"><div><span>Ticket availability</span><b>${available} / ${capacity}</b></div><progress value="${fill}" max="100" aria-label="Percentage of tickets available">${fill}%</progress></div></section>
        <section class="detail-panel" aria-labelledby="schedule-title"><h2 id="schedule-title">Event schedule</h2><div class="detail-schedule"><div class="detail-schedule-icon" aria-hidden="true">▦</div><div><b>${esc(dateText(e.date))}</b><p>Start time has not been listed.</p></div></div><p class="detail-small">Venue: ${esc(e.location)}</p></section>
        <section class="detail-panel detail-notes"><h2>Booking information</h2><p>Reserve up to 10 tickets per booking, subject to availability. Confirmed reservations appear in My tickets. Payment is simulated in this university project.</p><details><summary>Available offers</summary><p>No discounts are currently configured.</p></details></section>
      </div>
      <aside class="detail-reserve" aria-labelledby="reserve-title"><section class="detail-panel detail-reserve-card">
        <h2 id="reserve-title">Reserve your tickets</h2><p class="detail-small">${esc(e.category)}</p>
        <label class="field detail-tier-label">Ticket category<select id="detail-category" aria-label="Ticket category">${list.map(t=>`<option value="${esc(t.category_id)}" ${t.category_id===selected.category_id?'selected':''} ${t.available?'':'disabled'}>${esc(t.name)} — ${money(t.price)}${t.available?'':' (Sold out)'}</option>`).join('')}</select></label>
        <div class="detail-price"><b id="detail-unit-price">${money(selected.price)}</b><span> / ticket</span></div>
        <div class="detail-divider"></div>
        ${limit>0?`<div class="detail-quantity-row"><label for="detail-quantity">Ticket quantity</label><div class="detail-stepper"><button type="button" aria-label="Decrease ticket quantity" data-action="detail-minus" disabled>−</button><input type="number" id="detail-quantity" aria-label="Ticket quantity" min="1" max="${limit}" value="1" step="1" data-price="${selected.price}"><button type="button" aria-label="Increase ticket quantity" data-action="detail-plus" ${limit===1?'disabled':''}>+</button></div></div><p class="detail-small quantity-hint">Maximum <span id="detail-max">${limit}</span> ticket(s) per booking</p>
        <div class="detail-order-summary"><div><span>Ticket subtotal</span><b id="detail-subtotal">${money(selected.price)}</b></div><div class="detail-order-total"><span>Total</span><b id="detail-total" aria-live="polite">${money(selected.price)}</b></div></div><button id="detail-book-button" type="button" class="btn detail-book-button" data-action="book" data-id="${esc(e.event_id)}">Book now <span aria-hidden="true">→</span></button>`:`<div class="detail-closed"><b>${availability}</b><p>${bookingMessage}</p><a href="#events" class="btn outline">Explore other events</a></div>`}
        <div class="detail-payment-note"><span aria-hidden="true">▣</span><div><b>Demo payment methods</b><p>Card or cash · no money charged</p></div></div>
      </section><div class="detail-assistance"><span>Need help with a reservation?</span><a href="#contact">Booking assistance ↗</a></div></aside>
    </div>
  </div>`;
}
function updateDetailQuantity(){
  const input=$('#detail-quantity');if(!input)return;
  const q=Number(input.value),max=Number(input.max),valid=Number.isInteger(q)&&q>=1&&q<=max&&input.value!=='';
  const total=valid?Number(input.dataset.price)*q:0;
  $('#detail-subtotal').textContent=valid?money(total):'—';
  $('#detail-total').textContent=valid?money(total):'—';
  $('#detail-book-button').disabled=!valid;
  $('[data-action="detail-minus"]').disabled=!valid||q<=1;
  $('[data-action="detail-plus"]').disabled=!valid||q>=max;
  input.setAttribute('aria-invalid',String(!valid));
}
function changeDetailCategory(){
  const e=getEvent(currentEventId()),select=$('#detail-category'),input=$('#detail-quantity');if(!e||!select||!input)return;
  const t=chosenTier(e,select.value);if(!t)return;
  const max=bookingLimit(e,t.category_id);input.max=String(max);input.dataset.price=String(t.price);input.value=String(Math.max(1,Math.min(max,Number(input.value)||1)));
  $('#detail-unit-price').textContent=money(t.price);$('#detail-max').textContent=String(max);updateDetailQuantity();
}
function stepDetailQuantity(delta){
  const input=$('#detail-quantity');if(!input)return;
  const q=Number(input.value);input.value=String(Math.min(Number(input.max),Math.max(1,Number.isFinite(q)?q+delta:1)));updateDetailQuantity();
}
async function afterSignIn(){
  const pending=pendingBooking;pendingBooking=null;
  closeModal();
  const inEvent=currentEventId();
  if(session.user.role==='admin'){location.hash='admin';await render();return;}
  if(pending&&inEvent===String(pending.id)){
    await render();
    if(currentEventId()===String(pending.id)){
      const e=getEvent(pending.id);if(!e||bookingLimit(e,pending.categoryId)<pending.quantity){toast('Ticket availability has changed. Please choose a new quantity.');return;}
      const select=$('#detail-category');if(select){select.value=pending.categoryId;changeDetailCategory();}
      const input=$('#detail-quantity');if(input){input.value=String(pending.quantity);updateDetailQuantity();}
      bookingModal(e,pending.quantity,pending.categoryId);
    }
    return;
  }
  if(!inEvent)location.hash='explore';
  await render();
}
function bookingModal(e,quantity=1,categoryId){
  if(!e)throw Error('Event not found.');const tier=chosenTier(e,categoryId);
  const limit=bookingLimit(e,tier?.category_id);if(!tier||limit<1)throw Error('This ticket category is unavailable.');
  const selected=Number(quantity);if(!Number.isInteger(selected)||selected<1||selected>limit)throw Error('Choose a valid quantity from 1 to '+limit+'.');
  if(!session){pendingBooking={id:e.event_id,quantity:selected,categoryId:tier.category_id};authModal();return;}
  pendingBooking=null;modal('Reserve your tickets',`<p><b>${esc(e.event_name)}</b></p><p class="muted">${esc(dateText(e.date))} · ${esc(e.location)} · ${esc(tier.name)} · ${money(tier.price)} / ticket</p><form class="form-grid" data-form="book" data-id="${esc(e.event_id)}" data-category-id="${esc(tier.category_id)}" data-price="${tier.price}" style="margin-top:18px">${field('Ticket quantity','quantity','number',selected,`required min="1" max="${limit}"`,true)}<label class="field full">Payment method (simulation)<select name="payment_method"><option>Demo card</option><option>Demo cash</option></select></label><div class="summary field full" style="display:flex;flex-direction:row"><span>Total</span><b id="booking-total">${money(tier.price*selected)}</b></div><p class="muted field full">No money is charged. Do not enter real card details.</p><p class="error field full" role="alert"></p><button class="btn">Confirm booking</button></form>`);
}
function ticketsPage(){return `<div class="wrap"><div class="page-head"><div class="eyebrow">Your experiences</div><h1>My tickets</h1><p>View your reservations, digital tickets and payment status.</p></div>${bookings.length?bookings.map(b=>`<section class="panel ticket-card"><div><div class="eyebrow">${esc(b.event?.category||'Event')}</div><h2>${esc(b.event?.event_name||'Event')}</h2><p class="muted">${esc(b.event?.date||'')} · ${esc(b.event?.location||'')}</p><p style="margin:8px 0">${badge(b.status)} ${esc(b.ticket_category_name||'Standard')} · ${b.quantity} ticket(s) · ${money(b.total_amount)} · ${badge(b.payment?.status||'Unknown')}</p><div class="ticket-code"><small>Booking reference</small><br>${esc(b.booking_id)}</div>${b.status==='Confirmed'?(b.tickets||[]).filter(t=>t.status==='Valid').map((t,i)=>`<div class="ticket-download-row"><span>Ticket ${i+1}</span>${btn(DEMO?'View ID':'View QR','qr',t.ticket_id,'outline small')}${btn('Download PDF','ticket-pdf',t.ticket_id,'small')}</div>`).join(''):''}</div><div>${b.status==='Confirmed'?btn('Cancel booking','cancel',b.booking_id,'danger small'):''}</div></section>`).join(''):'<div class="empty">No bookings yet. <a href="#explore" style="color:var(--green);font-weight:700">Explore events →</a></div>'}</div>`;}
function profilePage(u){return `<div class="wrap"><div class="page-head"><h1>My profile</h1><p>Manage your member information. Email is your account identifier.</p></div><div class="panel profile-panel"><div class="profile-head"><span class="profile-avatar">${esc(u.name?.charAt(0)?.toUpperCase()||'M')}</span><div><h2>${esc(u.name)}</h2><p class="muted">${esc(u.email)}</p></div></div><form class="form-grid" data-form="profile">${field('Full name','name','text',u.name,'required maxlength="100"',true)}${field('Phone','phone','tel',u.phone,'required pattern="\\+?[0-9]{9,15}"')}${field('City','city','text',u.city,'required maxlength="100"')}${field('Age','age','number',u.age,'required min="1" max="120" step="1"')}<label class="field">Email (read only)<input type="email" value="${esc(u.email)}" readonly></label><p class="error field full" role="alert"></p><button class="btn" type="submit">Save profile</button></form></div></div>`;}
function downloadBlob(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
async function downloadTicket(id){
 if(DEMO){
  const b=bookings.find(x=>x.status==='Confirmed'&&x.tickets?.some(t=>t.ticket_id===id&&t.status==='Valid'));if(!b)throw Error('Valid ticket not found.');
  const bytes=TicketPDF.make({demo:true,event_name:b.event?.event_name,date:b.event?.date,location:b.event?.location,category:b.ticket_category_name||'Standard',unit_price:b.unit_price??b.total_amount/b.quantity,booking_id:b.booking_id,ticket_id:id});
  downloadBlob(new Blob([bytes],{type:'application/pdf'}),'Aurolea-sample-ticket.pdf');return;
 }
 const r=await fetch('/api/tickets/'+encodeURIComponent(id)+'/pdf',{headers:{Authorization:'Bearer '+session.token}});
 if(!r.ok){let err;try{err=await r.json();}catch{}throw Error(err?.message||'Could not download ticket.');}downloadBlob(await r.blob(),'Aurolea-ticket.pdf');
}
const csvCell=value=>{let t=String(value??'');if(/^[\s]*[=+\-@]/.test(t)||/^[\t\r\n]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"';};
async function exportBookings(){
 const rows=await api('/api/admin/bookings');const output=[['Booking reference','Customer','Event','Category','Quantity','Total LKR','Status','Created'],...rows.map(b=>[b.booking_id,b.customer?.name,b.event?.event_name,b.ticket_category_name||'Standard',b.quantity,b.total_amount,b.status,b.created_at])].map(row=>row.map(csvCell).join(',')).join('\r\n');
 downloadBlob(new Blob(['\uFEFF',output],{type:'text/csv;charset=utf-8'}),'Aurolea-bookings.csv');
}
function table(headers,rows){return `<div class="table-scroll"><table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.length?rows.map(r=>`<tr>${r.map(c=>`<td>${c}</td>`).join('')}</tr>`).join(''):`<tr><td colspan="${headers.length}">No records yet.</td></tr>`}</tbody></table></div>`;}
const adminTabs={overview:'Overview',events:'Events',bookings:'Bookings',users:'Customers',payments:'Payments',tickets:'Tickets'};
function adminShell(content){return `<div class="wrap"><div class="page-head"><div class="eyebrow">Management console</div><h1>Admin dashboard</h1><p>Manage events, reservations and simulated revenue.</p></div><div class="admin-layout"><aside class="sidebar"><h3>Workspace</h3>${Object.entries(adminTabs).map(([k,v])=>`<button data-action="admin-tab" data-id="${k}" class="${k===adminTab?'active':''}">${v}</button>`).join('')}</aside><div>${content}</div></div></div>`;}
function chartRows(rows,labelKey){
 const max=Math.max(1,...rows.map(e=>e.revenue));return rows.length?rows.map(e=>`<div class="barrow"><div class="barlabel"><b>${esc(e[labelKey])}</b><span>${money(e.revenue)}</span></div><div class="track"><div class="fill" style="width:${Math.max(0,e.revenue/max*100)}%"></div></div><small>${e.tickets} tickets</small></div>`).join(''):'<div class="empty chart-empty">No confirmed bookings in this report.</div>';
}
async function adminContent(){
 if(adminTab==='overview'){
  const s=await api('/api/admin/stats'),reserved=Math.max(0,s.capacity-s.available),stock=s.capacity?Math.round(reserved/s.capacity*100):0;
  return `<div class="metrics metrics-v4">${[['Members',s.users],['Active events',s.events],['Confirmed bookings',s.bookings],['Demo revenue',money(s.revenue)],['Valid tickets',s.tickets],['Cancelled bookings',s.cancelled]].map(([k,v])=>`<div class="metric"><small>${k}</small><div class="number">${esc(v)}</div></div>`).join('')}</div>
  <div class="panel report-stock"><div><h3>Active-event occupancy</h3><p class="muted">${reserved} of ${s.capacity} seats reserved · ${s.available} remaining</p></div><b>${stock}%</b><progress max="100" value="${stock}">${stock}%</progress></div>
  <div class="analytics-grid"><section class="panel"><h3>Monthly revenue</h3><p class="muted">Up to 12 latest months · simulated LKR</p>${chartRows(s.byMonth||[],'_id')}</section><section class="panel"><h3>Daily revenue</h3><p class="muted">Up to 14 latest booking dates</p>${chartRows(s.byDay||[],'_id')}</section></div>
  <div class="panel"><h3>Revenue by event</h3><p class="muted">Confirmed bookings · simulated LKR</p>${chartRows(s.byEvent||[],'name')}</div><div class="panel"><h3>Quick actions</h3><div class="actions" style="margin-top:15px">${btn('+ Add event','add-event')}${btn('View bookings','admin-tab','bookings','outline')}${btn('Export bookings CSV','export-bookings','','outline')}</div></div>`;
 }
 if(adminTab==='events'){events=await api('/api/admin/events');return `<div class="panel"><div class="section-head" style="margin-top:0"><h3>Event catalogue</h3>${btn('+ Add event','add-event')}</div>${table(['Event','Date','Ticket categories','Available','Status','Actions'],events.map(e=>[esc(e.event_name),esc(e.date),Inventory.tiers(e).map(t=>`${esc(t.name)} · ${money(t.price)}<br>`).join(''),`${e.available_tickets}/${e.capacity}`,badge(e.active?'Active':'Archived'),btn('Edit','edit-event',e.event_id,'outline small')+' '+(e.active?btn('Archive','archive',e.event_id,'danger small'):'')]))}</div>`;}
 if(adminTab==='users'){const u=await api('/api/admin/users');return `<div class="panel"><h3>Registered accounts</h3>${table(['Name','Email','City','Role'],u.map(x=>[esc(x.name),esc(x.email),esc(x.city),badge(x.role)]))}</div>`;}
 const b=await api('/api/admin/bookings');bookings=b;
 if(adminTab==='payments')return `<div class="panel"><h3>Payment records</h3>${table(['Payment reference','Event','Amount','Method','Status'],b.filter(x=>x.payment).map(x=>[esc(x.payment.payment_id),esc(x.event?.event_name),money(x.payment.amount),esc(x.payment.payment_method),badge(x.payment.status)]))}</div>`;
 if(adminTab==='tickets')return `<div class="panel"><h3>Issued tickets</h3>${table(['Ticket reference','Event','Category','Status','Action'],b.flatMap(x=>(x.tickets||[]).map(t=>[esc(t.ticket_id),esc(x.event?.event_name),esc(x.ticket_category_name||'Standard'),badge(t.status),t.status==='Valid'?btn('PDF','ticket-pdf',t.ticket_id,'outline small'):'—'])))}</div>`;
 return `<div class="panel"><div class="section-head" style="margin-top:0"><h3>Booking records</h3>${btn('Export CSV','export-bookings','','outline small')}</div>${table(['Customer','Event','Category','Qty','Total','Status','Action'],b.map(x=>[esc(x.customer?.name),esc(x.event?.event_name),esc(x.ticket_category_name||'Standard'),x.quantity,money(x.total_amount),badge(x.status),x.status==='Confirmed'?btn('Cancel','cancel',x.booking_id,'danger small'):'—']))}</div>`;
}
function tierRow(t){
 const reserved=Math.max(0,(t.capacity||0)-(t.available??t.capacity??0));
 return `<div class="tier-editor-row" data-category-id="${esc(t.category_id)}"><label class="field">Name<input class="tier-name" value="${esc(t.name)}" required maxlength="40" placeholder="VIP"></label><label class="field">Price (LKR)<input class="tier-price" type="number" value="${esc(t.price??0)}" required min="0" max="10000000" step="1"></label><label class="field">Capacity<input class="tier-capacity" type="number" value="${esc(t.capacity??10)}" required min="${Math.max(1,reserved)}" max="100000" step="1"></label><div class="tier-editor-action"><small>${reserved} reserved</small><button type="button" class="btn danger small" data-action="remove-tier" ${reserved?'disabled':''}>Remove</button></div></div>`;
}
function eventModal(e={}){
 const list=e.event_id?Inventory.tiers(e):[{category_id:'standard',name:'Standard',price:1000,capacity:100}];
 modal(e.event_id?'Edit event':'Create event',`<form class="form-grid" data-form="event" data-id="${esc(e.event_id||'')}">${field('Event name','event_name','text',e.event_name,'required maxlength="100"',true)}<label class="field">Category<select name="category">${cats.map(c=>`<option ${c===e.category?'selected':''}>${c}</option>`).join('')}</select></label>${field('Date','date','date',e.date,'required')}${field('Location','location','text',e.location,'required',true)}<label class="field full">Description<textarea name="description" required maxlength="1000">${esc(e.description)}</textarea></label>
 <div class="field full poster-editor"><label for="poster-file">Event poster (optional, up to 600 KB)</label><div id="poster-preview">${hasPoster(e)?`<img src="${esc(e.poster)}" alt="Current poster">`:'<span class="muted">Category image will be used</span>'}</div><input name="poster_file" id="poster-file" type="file" accept="image/png,image/jpeg,image/webp"><button type="button" class="btn outline small" data-action="remove-poster">Remove poster</button><p class="muted">PNG, JPEG or WebP only.</p></div>
 <div class="field full tier-editor"><h3>Ticket categories</h3><p class="muted">Set independent prices and capacity. Reservations prevent deletion or reducing capacity below the reserved quantity.</p><div id="tier-rows">${list.map(tierRow).join('')}</div><button type="button" class="btn outline small" data-action="add-tier">+ Add ticket category</button></div>
 <p class="error field full" role="alert"></p><button type="submit" class="btn">Save event</button></form>`,'event-editor');
 const form=$('form[data-form="event"]');form.dataset.poster=hasPoster(e)?e.poster:'';
}
function readPoster(file){
 return new Promise((resolve,reject)=>{if(!file)return resolve('');if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>600*1024){reject(Error('Choose a PNG, JPEG or WebP image up to 600 KB.'));return;}const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Could not read poster.'));r.readAsDataURL(file);});
}
async function previewPoster(input){
 const f=input.closest('form');try{if(!input.files[0])return;const data=await readPoster(input.files[0]);if(!f.isConnected)return;f.dataset.poster=data;f.querySelector('#poster-preview').innerHTML=`<img src="${esc(data)}" alt="New poster preview">`;}catch(e){input.value='';toast(e.message);}
}
function readTierRows(form){return Array.from(form.querySelectorAll('.tier-editor-row')).map(row=>({category_id:row.dataset.categoryId,name:row.querySelector('.tier-name').value,price:Number(row.querySelector('.tier-price').value),capacity:Number(row.querySelector('.tier-capacity').value)}));}
async function render(){
  const n=++renderId;nav();
  const page=location.hash.slice(1)||'explore',eventId=currentEventId();
  $('#main').innerHTML='<div class="wrap"><p class="muted">Loading…</p></div>';
  try{
    let html;
    if(page==='admin'&&session?.user.role==='admin'){html=adminShell(await adminContent());}
    else if(page==='tickets'&&session){bookings=await api('/api/bookings');html=ticketsPage();}
    else if(page==='profile'&&session){html=profilePage(await api('/api/profile'));}
    else{events=await api('/api/events');html=eventId!==null?eventDetailsPage(getEvent(eventId)):home();}
    if(n!==renderId)return;
    $('#main').innerHTML=html;
    if(eventId!==null){document.title=(getEvent(eventId)?.event_name||'Event unavailable')+' | Aurolea EventHub';window.scrollTo(0,0);return;}
    document.title='Aurolea EventHub | Discover events in Sri Lanka';
    if($('#event-grid')){filterEvents();const target={events:'#browse',about:'#about-section',contact:'#contact-section'}[page];if(target)$(target)?.scrollIntoView({block:'start'});else if(page==='explore')window.scrollTo(0,0);}
    else window.scrollTo(0,0);
  }catch(e){if(n===renderId)$('#main').innerHTML=`<div class="wrap"><div class="empty">${esc(e.message)} ${btn('Try again','refresh','','outline small')}</div></div>`;}
}
function confirmAction(title,message,action,id){modal(title,`<p>${message}</p><div class="actions" style="margin-top:18px">${btn('Confirm',action,id,'danger')}${btn('Go back','close','','outline')}</div>`);}
document.addEventListener('click',async ev=>{const b=ev.target.closest('[data-action]');if(!b)return;const {action,id}=b.dataset;try{switch(action){case 'scroll':if($('#browse'))$('#browse').scrollIntoView({behavior:'smooth'});else location.hash='events';break;
case 'category-tile':category=id;filterEvents();$('#browse').scrollIntoView({behavior:'smooth'});break;
case 'category':category=id;filterEvents();break;
case 'reset-filter':category='All';locationFilter='All';search='';$('#search').value='';if($('#hero-search'))$('#hero-search').value='';filterEvents();break;
case 'contact-info':modal('Contact information','<p>This is an academic demonstration. No real customer-service email or phone has been configured.</p><p class="muted" style="margin-top:12px">For a booking question, sign in and open My tickets to view or cancel your reservation.</p>');break;
case 'share':{const message='Aurolea EventHub — discover and reserve events in Sri Lanka.';try{if(navigator.share){await navigator.share({title:'Aurolea EventHub',text:message});}else if(navigator.clipboard){await navigator.clipboard.writeText(message);toast('Share text copied.');}else{modal('Share Aurolea EventHub','<p>'+message+'</p><p class="muted">Copy this text to share with your friends.</p>');}}catch(e){if(e.name!=='AbortError')throw e;}break;}case 'login':authModal('member');break;case 'register':authModal('signup');break;case 'admin-login':pendingBooking=null;authModal('admin');break;case 'toggle-password':togglePassword(b);break;case 'skip-intro':finishIntro();break;case 'demo-customer':await demoSign('customer');break;case 'demo-admin':await demoSign('admin');break;case 'logout':pendingBooking=null;session=null;if(!DEMO)store.set('eb-pro-session',null);location.hash='explore';render();break;case 'details':details(getEvent(id));break;case 'detail-minus':stepDetailQuantity(-1);break;case 'detail-plus':stepDetailQuantity(1);break;case 'book':bookingModal(getEvent(id),$('#detail-quantity')?.value||1,$('#detail-category')?.value);break;case 'close':pendingBooking=null;closeModal();break;case 'admin-tab':adminTab=id;render();break;case 'add-event':eventModal();break;case 'add-tier':if(document.querySelectorAll('.tier-editor-row').length>=8)throw Error('Maximum eight categories.');$('#tier-rows').insertAdjacentHTML('beforeend',tierRow({category_id:uid(),name:'',price:0,capacity:10}));break;case 'remove-tier':if(document.querySelectorAll('.tier-editor-row').length<=1)throw Error('Keep at least one category.');b.closest('.tier-editor-row').remove();break;case 'remove-poster':{const f=b.closest('form');f.dataset.poster='';f.querySelector('#poster-file').value='';f.querySelector('#poster-preview').innerHTML='<span class="muted">Category image will be used</span>';break;}case 'ticket-pdf':b.disabled=true;try{await downloadTicket(id);}finally{b.disabled=false;}break;case 'export-bookings':b.disabled=true;try{await exportBookings();}finally{b.disabled=false;}break;case 'edit-event':eventModal(events.find(e=>e.event_id===id));break;case 'archive':confirmAction('Archive event?','The event will be hidden from customers. Existing bookings remain.','archive-confirm',id);break;case 'cancel':confirmAction('Cancel booking?','Your tickets will be invalidated and capacity restored.','cancel-confirm',id);break;case 'archive-confirm':case 'cancel-confirm':b.disabled=true;await api('/api/'+(action==='archive-confirm'?'events/':'bookings/')+encodeURIComponent(id),'DELETE');closeModal();toast(action==='archive-confirm'?'Event archived.':'Booking cancelled.');render();break;case 'qr':if(DEMO){modal('Digital ticket preview',`<p>Ticket reference:</p><div class="ticket-code">${esc(id)}</div><p class="muted">The connected backend generates a scannable QR code. This offline preview displays the ticket ID only.</p>`);}else{const q=await api('/api/tickets/'+encodeURIComponent(id)+'/qr');modal('Digital ticket',`<img class="qr" alt="QR code for ticket" src="${esc(q.image)}"><div class="ticket-code">${esc(id)}</div>`);}break;case 'refresh':render();break;}}catch(e){toast(e.message);b.disabled=false;}});
document.addEventListener('input',ev=>{if(ev.target.id==='search'){search=ev.target.value;if($('#hero-search'))$('#hero-search').value=search;filterEvents();}if(ev.target.id==='detail-quantity')updateDetailQuantity();const f=ev.target.closest('form[data-form="book"]');if(f&&$('#booking-total'))$('#booking-total').textContent=money(Number(f.dataset.price)*Number(f.elements.quantity.value));});document.addEventListener('change',ev=>{if(ev.target.id==='sort'){sort=ev.target.value;filterEvents();}if(ev.target.id==='location-filter'){locationFilter=ev.target.value;filterEvents();}if(ev.target.id==='detail-category')changeDetailCategory();if(ev.target.id==='poster-file')previewPoster(ev.target);});
document.addEventListener('submit',async ev=>{if(ev.target.id==='hero-search-form'){ev.preventDefault();submitHeroSearch();return;}const f=ev.target.closest('form[data-form]');if(!f)return;ev.preventDefault();const b=f.querySelector('button[type="submit"],button:not([type])'),err=f.querySelector('.error');b.disabled=true;err.textContent='';const d=Object.fromEntries(new FormData(f));try{switch(f.dataset.form){case 'register':case 'login':{
  const mode=f.dataset.authMode||(f.dataset.form==='register'?'signup':'member');
  if(DEMO){await demoSign(authPortalRole(mode));return;}
  if(mode==='signup')d.age=Number(d.age);
  session=await authenticatePortal(mode,d);store.set('eb-pro-session',session);toast('Welcome, '+session.user.name);await afterSignIn();return;
}case 'book':await api('/api/bookings','POST',{event_id:f.dataset.id,category_id:f.dataset.categoryId,quantity:Number(d.quantity),payment_method:d.payment_method});location.hash='tickets';toast('Booking confirmed!');break;case 'event':{
  d.ticket_categories=readTierRows(f);d.poster=f.elements.poster_file.files[0]?await readPoster(f.elements.poster_file.files[0]):f.dataset.poster||'';delete d.poster_file;
  await api('/api/events'+(f.dataset.id?'/'+encodeURIComponent(f.dataset.id):''),f.dataset.id?'PUT':'POST',d);adminTab='events';toast('Event saved.');break;
}case 'profile':{d.age=Number(d.age);const user=await api('/api/profile','PUT',d);session.user={...session.user,name:user.name,email:user.email,role:user.role};if(!DEMO)store.set('eb-pro-session',session);toast('Profile saved.');break;}}closeModal();render();}catch(e){err.textContent=e.message;b.disabled=false;}});
document.addEventListener('click',ev=>{const a=ev.target.closest('a[href^="#"]');if(!a||a.hash!==location.hash)return;const target={explore:'#home',events:'#browse',about:'#about-section',contact:'#contact-section'}[a.hash.slice(1)];if(target&&$(target)){ev.preventDefault();$(target).scrollIntoView({behavior:'smooth',block:'start'});}});
$('#modal').addEventListener('cancel',()=>{pendingBooking=null;});
$('#demo-banner').hidden=!DEMO;initIntro();window.addEventListener('hashchange',()=>{if(pendingBooking&&currentEventId()!==String(pendingBooking.id))pendingBooking=null;render();});render();
