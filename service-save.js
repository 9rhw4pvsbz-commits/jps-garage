(function(root){
 async function prepare({data,vehicleId,id,values,jobs,receipt,readReceipt,onProgress}){
  if(!Array.isArray(jobs)||!jobs.length)throw Error('Choose at least one job or enter custom maintenance.');
  const index=(data.cars||[]).findIndex(car=>car.id===vehicleId);if(index<0)throw Error('This vehicle could not be found. Return to the garage and try again.');
  const record={id,vehicle:vehicleId,service:jobs.join(' + '),date:values.get('date')||'',cost:values.get('cost')||'',due:values.get('due')||'',category:values.get('category')||'',mileage:values.get('mileage')||'',notes:values.get('notes')||'',completedTasks:values.getAll('completedTasks')};
  if(receipt&&receipt.size){onProgress('Preparing receipt…');record.receipt=await readReceipt(receipt);record.receiptName=receipt.name}
  const records=(data.records||[]).slice(),recordIndex=records.findIndex(item=>item.id===id);if(recordIndex<0)records.push(record);else records[recordIndex]=record;
  const cars=(data.cars||[]).slice(),miles=Number(record.mileage),car={...cars[index]};if(Number.isFinite(miles)&&miles>Number(car.mileage||0))car.mileage=String(miles);cars[index]=car;
  return {data:{...data,cars,records},record};
 }
 root.ServiceSave={prepare};
})(globalThis);
