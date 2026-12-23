require('dotenv').config();
const {MongoClient}=require('mongodb');
const client=new MongoClient(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/?replicaSet=rs0');
const db=client.db(process.env.DB_NAME || 'EventBookingPro');
module.exports={client,db};
