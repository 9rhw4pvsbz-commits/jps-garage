(function(root){
 async function prepare({data,vehicleId,id,values,jobs,receipt,readReceipt,onProgress}){
  if(!Array.isArray(jobs)||!jobs.length)throw Error('Choose at least one job or enter custom maintenance.');
  const index=(data.cars||[]).findIndex(car=>car.id===vehicleId);if(index<0)throw Error('This vehicle could not be found. Return to the garage and try again.');
  const record={id,vehicle:vehicleId,service:jobs.join(' + '),date:values.get('date')||'',cost:values.get('cost')||'',due:values.get('due')||'',category:values.get('category')||'',mileage:values.get('mileage')||'',notes:values.get('notes')||'',complaint:values.get('complaint')||'',fix:values.get('fix')||'',completedTasks:values.getAll('completedTasks')};
  if(receipt&&receipt.size){onProgress('Preparing receipt…');record.receipt=await readReceipt(receipt);record.receiptName=receipt.name}
  const records=(data.records||[]).slice(),recordIndex=records.findIndex(item=>item.id===id);if(recordIndex<0)records.push(record);else records[recordIndex]=record;
  const cars=(data.cars||[]).slice(),miles=Number(record.mileage),car={...cars[index]};if(Number.isFinite(miles)&&miles>Number(car.mileage||0))car.mileage=String(miles);cars[index]=car;
  return {data:{...data,cars,records},record};
 }
 function prepareEdit({data,recordId,values,receiptData,receiptName}){
  const records=(data.records||[]).slice(),index=records.findIndex(record=>record.id===recordId);if(index<0)throw Error('This service record could not be found. Return to the vehicle and try again.');
  const original=records[index],record={...original};for(const name of ['service','date','category','mileage','cost','due','notes'])record[name]=values.get(name)||'';for(const name of ['complaint','fix'])if(values.has(name))record[name]=values.get(name)||'';record.completedTasks=values.getAll('completedTasks');if(receiptData!==undefined){record.receipt=receiptData;record.receiptName=receiptName||'Receipt'}records[index]=record;
  const cars=(data.cars||[]).slice(),vehicleIndex=cars.findIndex(car=>car.id===record.vehicle),raw=String(record.mileage).trim(),mileage=Number(raw);if(vehicleIndex>=0&&raw!==''&&Number.isFinite(mileage)&&mileage>=0&&mileage>Number(cars[vehicleIndex].mileage||0))cars[vehicleIndex]={...cars[vehicleIndex],mileage:String(mileage)};
  return {data:{...data,cars,records},record};
 }
 function mergeConfirmed({data,record,mileage}){
  if(!data||!Array.isArray(data.cars)||!Array.isArray(data.records)||!record?.id||!record.vehicle)throw Error('The saved service could not be displayed. Reopen your garage.');
  const index=data.cars.findIndex(car=>car.id===record.vehicle);if(index<0)throw Error('The service was saved, but this vehicle is not in the current view. Refresh your garage.');
  const records=data.records.slice(),recordIndex=records.findIndex(item=>item.id===record.id);if(recordIndex<0)records.push(record);else records[recordIndex]=record;
  const cars=data.cars.slice(),raw=String(mileage??'').trim(),miles=Number(raw),current=Number(cars[index].mileage||0);if(raw!==''&&Number.isFinite(miles)&&miles>current)cars[index]={...cars[index],mileage:String(mileage)};
  return {...data,cars,records};
 }
 root.ServiceSave={prepare,prepareEdit,mergeConfirmed};
})(globalThis);
