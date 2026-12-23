const {client,db}=require('./db');
const bcrypt=require('bcryptjs');
const {randomUUID}=require('crypto');
const num={bsonType:['int','long','double','decimal'],minimum:0};
const str={bsonType:'string',minLength:1};
const schemas={
 user:{user_id:str,name:str,email:str,phone:str,city:str,age:{...num,minimum:1,maximum:120},password_hash:str,role:{enum:['customer','admin']}},
 events:{event_id:str,event_name:str,date:str,location:str,category:str,description:str,price:num,available_tickets:num,capacity:num,active:{bsonType:'bool'}},
 booking:{booking_id:str,user_id:str,event_id:str,quantity:{...num,minimum:1},total_amount:num,status:{enum:['Confirmed','Cancelled']},created_at:{bsonType:'date'}},
 payment:{payment_id:str,booking_id:str,amount:num,payment_method:{enum:['Demo card','Demo cash']},status:{enum:['Simulated','Voided']}},
 tickets:{ticket_id:str,booking_id:str,event_id:str,status:{enum:['Valid','Cancelled']}}
};
// New fields are optional: existing single-price events and historical reservations remain valid.
const optional={
 events:{poster:{bsonType:'string',maxLength:820000},ticket_categories:{bsonType:'array',minItems:1,maxItems:8,items:{bsonType:'object',required:['category_id','name','price','capacity','available'],properties:{category_id:str,name:str,price:num,capacity:{...num,minimum:1},available:num}}}},
 booking:{ticket_category_id:str,ticket_category_name:str,unit_price:num},
 tickets:{ticket_category_id:str,ticket_category_name:str}
};
const seed=[['Music under the stars','Music','Colombo','2027-01-15',2500,100,'An evening of live music and local artists.'],['Future Tech Expo','Technology','Ratmalana','2027-01-20',1000,50,'Explore software, robotics and student innovations.'],['Taste of Sri Lanka','Food','Galle','2027-01-25',1500,75,'Discover local flavours and street food.'],['Design & Create','Workshop','Colombo','2027-02-06',1800,30,'A hands-on creative workshop for beginners.'],['Sunset Yoga','Lifestyle','Tangalle','2027-02-13',1200,40,'A relaxed outdoor wellness session.'],['Campus Coding Day','Technology','Moratuwa','2027-02-20',750,60,'Learn and build with fellow students.']];
(async()=>{await client.connect();const existing=(await db.listCollections().toArray()).map(x=>x.name);for(const [name,properties] of Object.entries(schemas)){const validator={$jsonSchema:{bsonType:'object',required:Object.keys(properties),properties:{...properties,...optional[name]}}};if(!existing.includes(name))await db.createCollection(name,{validator});else await db.command({collMod:name,validator});const id=Object.keys(properties)[0];await db.collection(name).createIndex({[id]:1},{unique:true});}
await db.collection('user').createIndex({email:1},{unique:true});await db.collection('events').createIndex({active:1,category:1,date:1});await db.collection('booking').createIndex({user_id:1,created_at:-1});await db.collection('booking').createIndex({event_id:1,status:1});await db.collection('payment').createIndex({booking_id:1},{unique:true});await db.collection('tickets').createIndex({booking_id:1});
if(!existing.includes('confirmed_bookings'))await db.createCollection('confirmed_bookings',{viewOn:'booking',pipeline:[{$match:{status:'Confirmed'}}]});
const email=(process.env.ADMIN_EMAIL||'').trim().toLowerCase(),password=process.env.ADMIN_PASSWORD||'';if(!email||password.length<12||Buffer.byteLength(password)>72)throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters) in .env');
await db.collection('user').updateOne({email},{$setOnInsert:{user_id:randomUUID(),name:'Administrator',email,phone:'0000000000',city:'Colombo',age:18,password_hash:await bcrypt.hash(password,12),role:'admin'}},{upsert:true});
for(let i=0;i<seed.length;i++){const [event_name,category,location,date,price,capacity,description]=seed[i];await db.collection('events').updateOne({event_id:'sample-'+(i+1)},{$setOnInsert:{event_id:'sample-'+(i+1),event_name,category,location,date,price,capacity,available_tickets:capacity,description,active:true,...(i===0?{ticket_categories:[{category_id:'standard',name:'Regular',price:2500,capacity:70,available:70},{category_id:'vip',name:'VIP',price:4000,capacity:30,available:30}]}:{})}},{upsert:true});}console.log('Database setup complete.');})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>client.close());
