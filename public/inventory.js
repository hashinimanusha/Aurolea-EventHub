// Shared, dependency-free ticket inventory rules. Used by the backend and offline preview.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.Inventory=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const STANDARD='standard';
  const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
  function tiers(event){
    if(Array.isArray(event?.ticket_categories)&&event.ticket_categories.length)return event.ticket_categories.map(t=>({...t}));
    if(!event||!Number.isSafeInteger(event.capacity)||!Number.isSafeInteger(event.available_tickets)||event.capacity<1||event.available_tickets<0||event.available_tickets>event.capacity||!Number.isSafeInteger(event.price)||event.price<0)throw Error('Invalid event inventory. Ask an administrator to review the event.');
    return [{category_id:STANDARD,name:'Standard',price:event.price,capacity:event.capacity,available:event.available_tickets}];
  }
  function totals(list){
    if(!Array.isArray(list)||!list.length)throw Error('At least one ticket category is required.');
    return {ticket_categories:list,price:Math.min(...list.map(t=>t.price)),capacity:list.reduce((n,t)=>n+t.capacity,0),available_tickets:list.reduce((n,t)=>n+t.available,0)};
  }
  function configure(event,input){
    if(!Array.isArray(input)||input.length<1||input.length>8)throw Error('Configure 1 to 8 ticket categories.');
    const old=event?tiers(event):[],ids=new Set(),names=new Set();
    const next=input.map(row=>{
      const id=row?.category_id,name=typeof row?.name==='string'?row.name.trim():'',price=row?.price,capacity=row?.capacity;
      if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||ids.has(id)||!name||name.length>40||names.has(name.toLowerCase())||!integer(price,0,10000000)||!integer(capacity,1,100000))throw Error('Use unique category names and IDs, whole-rupee prices, and a positive capacity.');
      ids.add(id);names.add(name.toLowerCase());
      const prior=old.find(t=>t.category_id===id),reserved=prior?prior.capacity-prior.available:0;
      if(capacity<reserved)throw Error('Capacity for '+name+' cannot be below '+reserved+' reserved ticket(s).');
      return {category_id:id,name,price,capacity,available:capacity-reserved};
    });
    for(const t of old)if(!ids.has(t.category_id)&&t.capacity>t.available)throw Error('Cannot remove '+t.name+' while it has active reservations.');
    const result=totals(next);
    if(result.capacity>100000)throw Error('Combined event capacity cannot exceed 100,000.');
    return result;
  }
  function reserve(event,id,quantity){
    if(!integer(quantity,1,10))throw Error('Choose between 1 and 10 tickets.');
    const list=tiers(event),selected=list.find(t=>t.category_id===(id||STANDARD));
    if(!selected||selected.available<quantity)throw Error('Not enough tickets in the selected category.');
    selected.available-=quantity;
    return {inventory:totals(list),category_id:selected.category_id,category_name:selected.name,unit_price:selected.price,amount:selected.price*quantity};
  }
  function restore(event,id,quantity){
    if(!integer(quantity,1,10))throw Error('Invalid reservation quantity.');
    const list=tiers(event),selected=list.find(t=>t.category_id===(id||STANDARD));
    if(!selected||selected.available+quantity>selected.capacity)throw Error('Inventory mismatch; cancellation has not been saved. Ask an administrator to review the event.');
    selected.available+=quantity;
    return totals(list);
  }
  return {STANDARD,tiers,totals,configure,reserve,restore};
});
