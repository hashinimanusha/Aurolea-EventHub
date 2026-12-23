const express=require('express'), bcrypt=require('bcryptjs'), jwt=require('jsonwebtoken'), QRCode=require('qrcode');
const {randomUUID}=require('crypto'), path=require('path');
const {client,db}=require('./db');
const Inventory=require('./public/inventory');
const TicketPDF=require('./public/ticket-pdf');
const app=express(), secret=process.env.JWT_SECRET||'';
const c=n=>db.collection(n), wrap=fn=>(req,res,next)=>Promise.resolve(fn(req,res,next)).catch(next);
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const clean=u=>({user_id:u.user_id,name:u.name,email:u.email,role:u.role});
const token=u=>jwt.sign({sub:u.user_id},secret,{expiresIn:'4h',algorithm:'HS256'});
const text=(v,max=200)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=max;
app.disable('x-powered-by');app.use(express.json({limit:'1200kb'}));app.use(express.static(path.join(__dirname,'public')));
const auth=wrap(async(req,res,next)=>{let claims;try{claims=jwt.verify((req.headers.authorization||'').replace(/^Bearer /,''),secret,{algorithms:['HS256']});}catch{fail(401,'Please sign in again.');}req.user=await c('user').findOne({user_id:claims.sub});if(!req.user)fail(401,'Account not found.');next();});
const admin=(req,res,next)=>req.user.role==='admin'?next():next(Object.assign(new Error('Administrator access required.'),{status:403}));
// Registration and authentication. Passwords are never returned to the browser.
app.post('/api/register',wrap(async(req,res)=>{let {name,email,phone,city,age,password}=req.body;email=typeof email==='string'?email.trim().toLowerCase():'';if(!text(name,100)||!/^\S+@\S+\.\S+$/.test(email)||email.length>254||!/^\+?[0-9]{9,15}$/.test(phone||'')||!text(city,100)||!Number.isInteger(age)||age<1||age>120||typeof password!=='string'||password.length<8||Buffer.byteLength(password)>72)fail(400,'Enter valid details and a password of 8–72 bytes.');const u={user_id:randomUUID(),name:name.trim(),email,phone,city:city.trim(),age,password_hash:await bcrypt.hash(password,12),role:'customer'};await c('user').insertOne(u);res.status(201).json({user:clean(u),token:token(u)});}));
app.post('/api/login',wrap(async(req,res)=>{const email=typeof req.body.email==='string'?req.body.email.trim().toLowerCase():'';const u=await c('user').findOne({email});if(!u||typeof req.body.password!=='string'||Buffer.byteLength(req.body.password)>72||!await bcrypt.compare(req.body.password,u.password_hash))fail(401,'Incorrect email or password.');res.json({user:clean(u),token:token(u)});}));
const profile=u=>({...clean(u),phone:u.phone,city:u.city,age:u.age});
app.get('/api/profile',auth,wrap(async(req,res)=>res.json(profile(req.user))));
app.put('/api/profile',auth,wrap(async(req,res)=>{
  const {name,phone,city,age}=req.body;
  if(!text(name,100)||typeof phone!=='string'||!/^\+?[0-9]{9,15}$/.test(phone)||!text(city,100)||!Number.isInteger(age)||age<1||age>120)fail(400,'Enter a valid name, phone, city and age.');
  const u=await c('user').findOneAndUpdate({user_id:req.user.user_id},{$set:{name:name.trim(),phone,city:city.trim(),age}},{returnDocument:'after'});
  if(!u)fail(404,'Account not found.');res.json(profile(u));
}));
app.get('/api/events',wrap(async(req,res)=>res.json(await c('events').find({active:true}).sort({date:1}).toArray())));
app.get('/api/admin/events',auth,admin,wrap(async(req,res)=>res.json(await c('events').find().sort({date:1}).toArray())));
// Poster data is embedded in the event for this small classroom project. Only raster images are allowed.
function posterData(value){
  if(value===undefined)return undefined;
  if(value==='')return '';
  if(typeof value!=='string'||value.length>820000)fail(400,'Use a PNG, JPEG or WebP image of at most 600 KB.');
  const match=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if(!match)fail(400,'Poster must be a PNG, JPEG or WebP image.');
  const bytes=Buffer.from(match[2],'base64');
  if(bytes.length>600*1024||bytes.length<12||bytes.toString('base64')!==match[2])fail(400,'Invalid poster image.');
  const ok=match[1]==='png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):match[1]==='jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
  if(!ok)fail(400,'Poster content does not match its image type.');
  return value;
}
function eventData(b){
  const {event_name,category,date,location,description}=b;
  if(!text(event_name,100)||!['Music','Technology','Food','Workshop','Lifestyle','Other'].includes(category)||!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date||!text(location,100)||!text(description,1000))fail(400,'Invalid event details. Select a valid date and category.');
  const poster=posterData(b.poster);
  return {event_name:event_name.trim(),category,date,location:location.trim(),description:description.trim(),...(poster!==undefined?{poster}:{})};
}
function categoryConfig(existing,b){
  let input=b.ticket_categories;
  if(input===undefined){
    const old=existing?Inventory.tiers(existing):[];
    if(old.length>1)fail(400,'Use the updated admin form to manage multiple ticket categories.');
    input=[{category_id:old[0]?.category_id||Inventory.STANDARD,name:old[0]?.name||'Standard',price:b.price,capacity:b.capacity}];
  }
  try{return Inventory.configure(existing,input);}catch(e){fail(existing?409:400,e.message);}
}
app.post('/api/events',auth,admin,wrap(async(req,res)=>{
  const fields=eventData(req.body),inventory=categoryConfig(null,req.body);
  await c('events').insertOne({...fields,...inventory,event_id:randomUUID(),active:true});res.status(201).json({message:'Event created.'});
}));
app.put('/api/events/:id',auth,admin,wrap(async(req,res)=>{
  const fields=eventData(req.body),event_id=req.params.id;
  // A transaction prevents an admin capacity edit from overwriting a concurrent reservation.
  await client.withSession(s=>s.withTransaction(async()=>{
    const e=await c('events').findOne({event_id},{session:s});
    if(!e)fail(404,'Event not found.');
    const inventory=categoryConfig(e,req.body);
    await c('events').updateOne({event_id},{$set:{...fields,...inventory}},{session:s});
  }));res.json({message:'Event updated.'});
}));
// Archive instead of destroying historical references.
app.delete('/api/events/:id',auth,admin,wrap(async(req,res)=>{const r=await c('events').updateOne({event_id:req.params.id},{$set:{active:false}});if(!r.matchedCount)fail(404,'Event not found.');res.json({message:'Event archived.'});}));
// All four writes are atomic on a MongoDB replica set.
app.post('/api/bookings',auth,wrap(async(req,res)=>{
  const {event_id,category_id,quantity,payment_method}=req.body;
  if(!text(event_id)||category_id!==undefined&&!text(category_id,80)||!Number.isInteger(quantity)||quantity<1||quantity>10||!['Demo card','Demo cash'].includes(payment_method))fail(400,'Select a category, 1–10 tickets and a demo payment method.');
  const booking_id=randomUUID();
  await client.withSession(s=>s.withTransaction(async()=>{
    const e=await c('events').findOne({event_id,active:true,date:{$gte:new Date().toISOString().slice(0,10)}},{session:s});
    if(!e)fail(409,'Event unavailable or expired.');
    let reserved;try{reserved=Inventory.reserve(e,category_id,quantity);}catch(err){fail(409,err.message);}
    const {inventory,amount,category_name,unit_price}=reserved,id=reserved.category_id;
    await c('events').updateOne({event_id},{$set:inventory},{session:s});
    await c('booking').insertOne({booking_id,user_id:req.user.user_id,event_id,ticket_category_id:id,ticket_category_name:category_name,unit_price,quantity,total_amount:amount,status:'Confirmed',created_at:new Date()},{session:s});
    await c('payment').insertOne({payment_id:randomUUID(),booking_id,amount,payment_method,status:'Simulated'},{session:s});
    await c('tickets').insertMany(Array.from({length:quantity},()=>({ticket_id:randomUUID(),booking_id,event_id,ticket_category_id:id,ticket_category_name:category_name,status:'Valid'})),{session:s});
  }));res.status(201).json({booking_id,message:'Booking confirmed.'});
}));
const bookingPipeline=match=>[{$match:match},{$sort:{created_at:-1}},{$lookup:{from:'events',localField:'event_id',foreignField:'event_id',as:'event',pipeline:[{$project:{poster:0}}]}},{$lookup:{from:'payment',localField:'booking_id',foreignField:'booking_id',as:'payment'}},{$lookup:{from:'tickets',localField:'booking_id',foreignField:'booking_id',as:'tickets'}},{$lookup:{from:'user',localField:'user_id',foreignField:'user_id',as:'customer',pipeline:[{$project:{_id:0,name:1,email:1}}]}},{$set:{event:{$first:'$event'},payment:{$first:'$payment'},customer:{$first:'$customer'}}}];
app.get('/api/bookings',auth,wrap(async(req,res)=>res.json(await c('booking').aggregate(bookingPipeline({user_id:req.user.user_id})).toArray())));
app.get('/api/admin/bookings',auth,admin,wrap(async(req,res)=>res.json(await c('booking').aggregate(bookingPipeline({})).toArray())));
app.delete('/api/bookings/:id',auth,wrap(async(req,res)=>{
  const filter={booking_id:req.params.id,status:'Confirmed',...(req.user.role==='admin'?{}:{user_id:req.user.user_id})};
  await client.withSession(s=>s.withTransaction(async()=>{
    const b=await c('booking').findOneAndUpdate(filter,{$set:{status:'Cancelled'}},{session:s,returnDocument:'before'});
    if(!b)fail(404,'Active booking not found.');
    const e=await c('events').findOne({event_id:b.event_id},{session:s});
    if(!e)fail(409,'Event inventory is missing. No cancellation was saved.');
    let inventory;try{inventory=Inventory.restore(e,b.ticket_category_id,b.quantity);}catch(err){fail(409,err.message);}
    await c('events').updateOne({event_id:b.event_id},{$set:inventory},{session:s});
    await c('payment').updateOne({booking_id:b.booking_id},{$set:{status:'Voided'}},{session:s});
    await c('tickets').updateMany({booking_id:b.booking_id},{$set:{status:'Cancelled'}},{session:s});
  }));res.json({message:'Booking cancelled.'});
}));
async function owningTicket(req){
  const t=await c('tickets').findOne({ticket_id:req.params.id,status:'Valid'});
  if(!t)fail(404,'Valid ticket not found.');
  const b=await c('booking').findOne({booking_id:t.booking_id,status:'Confirmed'});
  if(!b||(req.user.role!=='admin'&&b.user_id!==req.user.user_id))fail(404,'Ticket not found.');
  return {t,b};
}
app.get('/api/tickets/:id/qr',auth,wrap(async(req,res)=>{
  const {t}=await owningTicket(req);res.json({image:await QRCode.toDataURL('Aurolea EventHub ticket: '+t.ticket_id,{width:220,margin:2})});
}));
app.get('/api/tickets/:id/pdf',auth,wrap(async(req,res)=>{
  const {t,b}=await owningTicket(req),e=await c('events').findOne({event_id:t.event_id});
  if(!e)fail(404,'Event not found.');
  const matrix=QRCode.create('Aurolea EventHub ticket: '+t.ticket_id,{errorCorrectionLevel:'M'}).modules;
  const pdf=TicketPDF.make({event_name:e.event_name,date:e.date,location:e.location,category:b.ticket_category_name||'Standard',unit_price:b.unit_price??b.total_amount/b.quantity,booking_id:b.booking_id,ticket_id:t.ticket_id},{size:matrix.size,data:matrix.data});
  res.set('Cache-Control','no-store');res.set('Content-Disposition','attachment; filename="Aurolea-ticket.pdf"');res.type('application/pdf').send(Buffer.from(pdf));
}));
app.get('/api/admin/users',auth,admin,wrap(async(req,res)=>res.json(await c('user').find({},{projection:{password_hash:0}}).toArray())));
app.get('/api/admin/stats',auth,admin,wrap(async(req,res)=>{
  // Aggregations count confirmed bookings only; cancelled payments are excluded.
  const period=format=>c('booking').aggregate([{$match:{status:'Confirmed'}},{$group:{_id:{$dateToString:{format,date:'$created_at',timezone:'Asia/Colombo'}},revenue:{$sum:'$total_amount'},tickets:{$sum:'$quantity'},bookings:{$sum:1}}},{$sort:{_id:-1}},{$limit:format==='%Y-%m'?12:14},{$sort:{_id:1}}]).toArray();
  const [users,events,bookings,summary,byEvent,byMonth,byDay,cancelled,ticketSummary,stock]=await Promise.all([
    c('user').countDocuments({role:'customer'}),c('events').countDocuments({active:true}),c('booking').countDocuments({status:'Confirmed'}),
    c('payment').aggregate([{$match:{status:'Simulated'}},{$group:{_id:null,revenue:{$sum:'$amount'}}}]).toArray(),
    c('booking').aggregate([{$match:{status:'Confirmed'}},{$group:{_id:'$event_id',tickets:{$sum:'$quantity'},revenue:{$sum:'$total_amount'}}},{$lookup:{from:'events',localField:'_id',foreignField:'event_id',as:'event'}},{$project:{_id:0,name:{$first:'$event.event_name'},tickets:1,revenue:1}},{$sort:{revenue:-1}}]).toArray(),
    period('%Y-%m'),period('%Y-%m-%d'),c('booking').countDocuments({status:'Cancelled'}),
    c('booking').aggregate([{$match:{status:'Confirmed'}},{$group:{_id:null,tickets:{$sum:'$quantity'}}}]).toArray(),
    c('events').aggregate([{$match:{active:true}},{$group:{_id:null,capacity:{$sum:'$capacity'},available:{$sum:'$available_tickets'}}}]).toArray()
  ]);
  res.json({users,events,bookings,revenue:summary[0]?.revenue||0,byEvent,byMonth,byDay,cancelled,tickets:ticketSummary[0]?.tickets||0,capacity:stock[0]?.capacity||0,available:stock[0]?.available||0});
}));
app.use('/api',(req,res)=>res.status(404).json({message:'API route not found.'}));
app.use((e,req,res,next)=>{if(e.code===11000)return res.status(409).json({message:'This email or identifier already exists.'});if(!e.status)console.error(e);res.status(e.status||500).json({message:e.status?e.message:'Database operation failed. Check the server terminal and replica set.'});});
(async()=>{if(secret.length<32)throw Error('Set JWT_SECRET (32+ characters) in .env');await client.connect();const hello=await db.admin().command({hello:1});if(!hello.setName)throw Error('Booking transactions require a replica set. See README.');app.listen(Number(process.env.PORT)||3000,'127.0.0.1',()=>console.log('Aurolea EventHub: http://localhost:'+(process.env.PORT||3000)));})().catch(async e=>{console.error(e);await client.close();process.exitCode=1;});
