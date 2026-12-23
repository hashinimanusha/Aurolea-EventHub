const fs=require('fs'), vm=require('vm'), assert=require('node:assert/strict'),crypto=require('node:crypto');
const path=require('node:path');
const after=fs.readFileSync(path.join(__dirname,'..','public','app.js'),'utf8');
const script=after.slice(0,after.indexOf("$('#modal').addEventListener('cancel'"));
function build(demo=true){
  const nodes=new Map(),listeners={},timerFns=[];
  function node(sel){if(!nodes.has(sel))nodes.set(sel,{selector:sel,innerHTML:'',textContent:'',value:'',max:'10',dataset:{price:'2500'},disabled:false,open:false,hidden:false,type:'password',
  classList:{add(){},remove(){},toggle(){}},showModal(){this.open=true},close(){this.open=false},setAttribute(k,v){this[k]=v},scrollIntoView(){this.scrolled=true},addEventListener(k,v){this[k]=v;}});return nodes.get(sel);}
  function query(sel){if(['#event-grid','#hero-search','#search'].includes(sel)&&!node('#main').innerHTML.includes('id="event-grid"'))return null;if(sel==='#detail-quantity'&&!node('#main').innerHTML.includes('id="detail-quantity"'))return null;return node(sel)}
  let responseRole='customer', lastRequest=null, hash='#explore';
  const ctx=vm.createContext({Inventory:require("../public/inventory"),TicketPDF:require("../public/ticket-pdf"),URLSearchParams,console,location:{protocol:demo?'file:':'http:',search:'',get hash(){return hash},set hash(v){hash=v.startsWith('#')?v:'#'+v}},document:{querySelector:query,querySelectorAll:()=>[],addEventListener:(k,fn)=>{(listeners[k]??=[]).push(fn)},title:''},window:{addEventListener(){},scrollTo(){},matchMedia(){return {matches:false}}},localStorage:{getItem(){return null},setItem(){}},navigator:{},setTimeout:fn=>{timerFns.push(fn);return timerFns.length},clearTimeout(){},crypto:crypto.webcrypto,Date,fetch:async (p,opts)=>{lastRequest={p,opts};return {ok:true,json:async()=>({user:{role:responseRole,name:'Test user'},token:'server-token'})}}});
  const run=s=>vm.runInContext(s,ctx);vm.runInContext(script,ctx);
  return {run,ctx,node,listeners,timerFns,role:r=>{responseRole=r},request:()=>lastRequest};
}
(async()=>{
  const {run,ctx,node,timerFns}=build(true);
  await run('render()');
  assert.match(node('#main').innerHTML,/id="hero-search-form"/);
  for(const label of ['Admin login','Member login','Sign up'])assert.match(node('#account').innerHTML,new RegExp(label));
  node('#hero-search').value='tech';run('submitHeroSearch()');assert.equal(node('#event-count').textContent,'2 events found');
  assert.equal(node('#search').value,'tech');assert.ok(node('#browse').scrolled);
  node('#hero-search').value='Galle';run('submitHeroSearch()');assert.equal(node('#event-count').textContent,'2 events found');assert.match(node('#event-grid').innerHTML,/Taste of Sri Lanka/);
  node('#hero-search').value='nothingmatches';run('submitHeroSearch()');assert.match(node('#event-grid').innerHTML,/No events match/);
  node('#hero-search').value='';run('submitHeroSearch()');assert.equal(node('#event-count').textContent,'6 events found');
  run("authModal('member')");assert.match(node('#modal-body').innerHTML,/Member login/);assert.match(node('#modal-body').innerHTML,/data-auth-mode="member"/);assert.equal(node('#modal').dataset.kind,'auth');
  run("authModal('signup')");assert.match(node('#modal-body').innerHTML,/Create a member account/);assert.match(node('#modal-body').innerHTML,/name="phone"/);assert.match(node('#modal-body').innerHTML,/data-auth-mode="signup"/);
  run("authModal('admin')");assert.match(node('#modal-body').innerHTML,/Administrator login/);assert.match(node('#modal-body').innerHTML,/data-auth-mode="admin"/);assert.match(node('#modal-body').innerHTML,/Public admin sign-up is not available/);assert.doesNotMatch(node('#modal-body').innerHTML,/name="phone"/);
  node('#auth-password').type='password';ctx.testButton=node('#test-button');run('togglePassword(testButton)');assert.equal(node('#auth-password').type,'text');run('togglePassword(testButton)');assert.equal(node('#auth-password').type,'password');
  run('initIntro()');assert.equal(node('#opening-intro').hidden,false);timerFns.at(-1)();assert.equal(node('#opening-intro').hidden,true);
  node('#opening-intro').hidden=false;run('finishIntro()');assert.equal(node('#opening-intro').hidden,true);
  run("details(getEvent('sample-1'))");await run('render()');assert.match(node('#main').innerHTML,/About this event/);
  node('#detail-quantity').value='2';run('updateDetailQuantity()');assert.equal(node('#detail-total').textContent,'LKR 5,000');
  run("bookingModal(getEvent('sample-1'),2)");assert.equal(run('pendingBooking.quantity'),2);assert.match(node('#modal-body').innerHTML,/Member login/);
  await run("demoSign('customer')");assert.match(node('#modal-body').innerHTML,/LKR 5,000/);assert.equal(node('#modal').dataset.kind,'standard');
  const booking=await run("demoApi('/api/bookings','POST',{event_id:'sample-1',quantity:2,payment_method:'Demo card'})");assert.equal((await run("demoApi('/api/bookings','GET')"))[0].total_amount,5000);
  await run("demoApi('/api/bookings/"+booking.booking_id+"','DELETE')");await run('render()');assert.match(node('#main').innerHTML,/100 \/ 100/);
  node('#detail-category').value='vip';node('#detail-quantity').value='2';run('changeDetailCategory()');assert.equal(node('#detail-total').textContent,'LKR 8,000');
  const vip=await run("demoApi('/api/bookings','POST',{event_id:'sample-1',category_id:'vip',quantity:2,payment_method:'Demo card'})");
  assert.equal((await run("demoApi('/api/bookings','GET')"))[0].total_amount,8000);
  assert.equal(run("demo.events[0].ticket_categories[1].available"),28);
  await run("demoApi('/api/profile','PUT',{name:'Updated Member',phone:'0771234567',city:'Galle',age:23})");
  assert.equal((await run("demoApi('/api/profile','GET')")).city,'Galle');
  assert.match(run("profilePage(demo.users[0])"),/Updated Member/);
  assert.equal(run("csvCell('=1+1')"),"\"'=1+1\"");
  await run("demoSign('admin')");assert.match(node('#main').innerHTML,/Admin dashboard/);
  assert.match(node('#main').innerHTML,/Monthly revenue/);
  const stats=await run("demoApi('/api/admin/stats','GET')");assert.equal(stats.revenue,8000);assert.equal(stats.tickets,2);assert.equal(stats.cancelled,1);
  await run("demoApi('/api/bookings/"+vip.booking_id+"','DELETE')");
  assert.equal(run("demo.events[0].ticket_categories[1].available"),30);
  const live=build(false);
  const result=await live.run("authenticatePortal('member',{email:'test@example.com',password:'MockPassword1!'})");assert.equal(result.user.role,'customer');assert.equal(live.request().p,'/api/login');
  await assert.rejects(live.run("authenticatePortal('admin',{email:'test@example.com',password:'MockPassword1!'})"),/not an administrator/);
  live.role('admin');await assert.rejects(live.run("authenticatePortal('member',{email:'admin@example.com',password:'MockPassword1!'})"),/administrator account/);
  const adm=await live.run("authenticatePortal('admin',{email:'admin@example.com',password:'MockPassword1!'})");assert.equal(adm.user.role,'admin');
  live.role('customer');await live.run("authenticatePortal('signup',{name:'Test',email:'test@example.com',password:'MockPassword1!'})");assert.equal(live.request().p,'/api/register');assert.equal(JSON.parse(live.request().opts.body).role,undefined);
  console.log('PASS: home search and no results, role-specific login/signup UI, password toggle, intro timer/skip, member booking continuation, booking/cancel, admin navigation, connected API role gating (mocked).');
})().catch(e=>{console.error(e);process.exit(1)})
