const assert=require('assert').strict;globalThis.crypto=require('crypto').webcrypto;
require('./receipt-store.js');require('./vehicle-save.js');require('./service-save.js');
(async()=>{
 const data='data:image/jpeg;base64,YWJj', original={id:'record',vehicle:'car',receipt:data}, form={dataset:{}}, file={name:'receipt.jpg',size:500,lastModified:123,type:'image/jpeg'};
 let a=ReceiptStore.split(original,form,file),b=ReceiptStore.split(original,form,file);assert.equal(a.photo.id,b.photo.id);assert.equal(a.item.receipt,'rv-photo:'+a.photo.id);assert.equal(original.receipt,data);
 let next=ReceiptStore.split(original,form,{...file,lastModified:124});assert.notEqual(next.photo.id,a.photo.id);assert.equal(ReceiptStore.split(original,form,null).photo,null);
 let requests=[];const db={from:name=>({select:()=>({eq:(key,garage)=>({in:(column,ids)=>{requests.push({name,garage,ids});return Promise.resolve({data:ids.map(id=>({id,data}))})}})})})};
 const garage={cars:[{id:'car',photo:'legacy-car-photo'}],records:[a.item,{id:'legacy',receipt:'data:image/png;base64,YWJj'}]};
 const backup=await ReceiptStore.materialize({data:garage,db,garageId:'garage'});assert.equal(backup.records[0].receipt,data);assert.equal(backup.records[1].receipt,'data:image/png;base64,YWJj');assert.equal(garage.records[0].receipt,a.item.receipt);assert.equal(backup.cars[0].photo,'legacy-car-photo');
 const missing={from:()=>({select:()=>({eq:()=>({in:()=>Promise.resolve({data:[]})})})})};await assert.rejects(ReceiptStore.materialize({data:garage,db:missing,garageId:'garage'}),/could not be found/);await assert.rejects(ReceiptStore.materialize({data:{records:[{receipt:'rv-photo:bad'}]},db,garageId:'garage'}),/invalid/);
 globalThis.GarageSync={begin:()=>({}),success:()=>{},failure:()=>{},recordSave:()=>{}};globalThis.GarageUpdates={revision:()=>1,acknowledge:()=>{},check:()=>{}};
 let called;const client={rpc:(name,args)=>{called={name,args};return Promise.resolve({data:{record:{id:'record',vehicle:'car'},receipt_present:true,revision:2,mileage:'42'}})}};
 let saved=await VehicleSave.syncService({db:client,user:{id:'user'},garage:{id:'garage'},item:a.item,photo:a.photo});assert.equal(called.name,'redline_store_service_photo');assert.equal(called.args.p_photo,data);assert.equal(saved.record.receipt,a.item.receipt);assert(!saved.record.receipt.includes('base64'));
 await VehicleSave.syncServiceEdit({db:client,user:{id:'user'},garage:{id:'garage'},item:a.item,photo:a.photo,expected:original});assert.equal(called.args.p_expected,original);
 let merged=ServiceSave.mergeConfirmed({data:{cars:[{id:'car',mileage:'1'}],records:[]},record:saved.record,mileage:saved.mileage});assert.equal(merged.records[0].receipt,a.item.receipt);assert.equal(merged.cars[0].mileage,'42');
 console.log('PASS: new photo separation, stable retry, original data unchanged, complete backup, missing-photo errors, save/edit and mileage');
})().catch(e=>{console.error(e);process.exitCode=1});
