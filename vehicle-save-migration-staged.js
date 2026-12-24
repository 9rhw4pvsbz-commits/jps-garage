(function(root){
 function sameValue(a,b){if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;const ak=Object.keys(a).sort(),bk=Object.keys(b).sort();return ak.length===bk.length&&ak.every((key,index)=>key===bk[index]&&sameValue(a[key],b[key]))}
 async function retryStatementTimeout(makeRequest,signal,delayMs=750){for(let attempt=0;attempt<3;attempt++){if(signal.aborted)throw Error('The save was not confirmed. Check your garage before trying again.');let request=makeRequest();if(typeof request.abortSignal==='function')request=request.abortSignal(signal);const response=await request;if(!response?.error||response.error.code!=='57014'||!/statement timeout/i.test(response.error.message||'')||attempt===2)return response;await new Promise(resolve=>setTimeout(resolve,delayMs*(attempt+1)))}throw Error('The save was not confirmed. Check your garage before trying again.')}
 function routedDatabase(db,garage){if(!garage?.rv_asset_format)return db;return new Proxy(db,{get(target,key){if(key==='rpc')return(name,args)=>{let signal,promise;return {abortSignal(value){signal=value;return this},then(resolve,reject){promise ||= root.GarageAssetGateway.call({db:target,garage,store:garage.__assetStore,name,args,signal});return promise.then(resolve,reject)}}};const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value}})}
 const fields=['year','make','model','engine','vin','mileage','nickname','fuelType','oilType','oilFilter','fuelFilter','airFilter','cabinAirFilter','drainSocket','tireSize','batteryGroup','wiperSizes','coolantType','sparkPlugs','brakePads','oilCapacity','frontTirePressure','rearTirePressure','lugTorque','coolantCapacity','oilInterval','tireInterval','brakeInterval','fluidInterval','airFilterInterval'];
 async function prepare({data,id,values,photo,gallery,readImage,onProgress}){
  const existing=(data.cars||[]).find(car=>car.id===id),car={...(existing||{}),id};
  fields.forEach(key=>{if(values.has(key))car[key]=String(values.get(key)||'')});
  const pictures=Array.from(gallery||[]).filter(file=>file&&file.size>0),oldGallery=Array.isArray(car.gallery)?car.gallery:[];
  if(oldGallery.length+pictures.length>11)throw Error('This vehicle can have up to 11 gallery photos. Remove some selected photos and try again.');
  if(photo&&photo.size){onProgress('Preparing the main photo…');car.photo=await readImage(photo)}
  if(pictures.length){const result=[];for(let i=0;i<pictures.length;i++){onProgress('Preparing gallery photo '+(i+1)+' of '+pictures.length+'…');result.push(await readImage(pictures[i]))}car.gallery=[...oldGallery,...result]}
  const cars=(data.cars||[]).slice(),index=cars.findIndex(item=>item.id===id);if(index<0)cars.push(car);else cars[index]=car;
  return {data:{...data,cars},car};
 }
 async function sync({db,user,garage,data,timeoutMs=20000}){
  if(!user)return;
  const ticket=root.GarageSync?.begin();let timer,controller;
  try{
   controller=new AbortController();let request=garage?db.from('garages').update({data}).eq('id',garage.id).select('id,rv_revision'):db.from('garage_records').upsert({user_id:user.id,data},{onConflict:'user_id'}).select('user_id');
   if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
   const response=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Saving took too long. Check your connection and check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Unable to sync the change.');if(!response.data?.length)throw Error('The garage could not be updated. Check that you still have access.');
  if(garage&&response.data[0]?.rv_revision!=null)root.GarageUpdates?.acknowledge(user.id,garage.id,response.data[0].rv_revision);root.GarageSync?.recordSave(user.id,garage?.id);root.GarageSync?.success(ticket);
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncItem({db,user,garage,action,item,timeoutMs=30000}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  const ticket=root.GarageSync?.begin();let timer,controller;
  try{
   controller=new AbortController();let request=db.rpc('redline_save_item',{p_garage:garage.id,p_action:action,p_item:item});
   if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
   const response=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The save was not confirmed. Check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save to the garage.');
   if(!response.data||!Array.isArray(response.data.cars)||!Array.isArray(response.data.records))throw Error('The garage did not confirm the save. Check it before trying again.');
   if(action==='service'&&!response.data.records.some(record=>record.id===item.id&&record.vehicle===item.vehicle))throw Error('The garage did not confirm this service record. Check the garage before trying again.');
   const revision=response.data.__rv_revision;delete response.data.__rv_revision;if(revision!=null)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return response.data;
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncService({db,user,garage,item,photo=null,timeoutMs=30000}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  db=routedDatabase(db,garage);
  const ticket=root.GarageSync?.begin(),prior=root.GarageUpdates?.revision?.();let timer,controller;
  try{
   controller=new AbortController();const perform=()=>retryStatementTimeout(()=>photo?db.rpc('redline_store_service_photo',{p_garage:garage.id,p_item:item,p_photo_id:photo.id,p_photo:photo.data,p_expected:null}):db.rpc('redline_save_service_fast',{p_garage:garage.id,p_item:item}),controller.signal);
   const response=await Promise.race([perform(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The save was not confirmed. Check service history before retrying.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save to the garage.');const result=response.data;
   const hasReceipt=Object.prototype.hasOwnProperty.call(item,'receipt');if(!result?.record||result.record.id!==item.id||result.record.vehicle!==item.vehicle||result.receipt_present!==hasReceipt)throw Error('The garage did not confirm this service. Check service history before retrying.');
   const record={...result.record};if(hasReceipt)record.receipt=item.receipt;
   const revision=Number(result.revision),needsRefresh=prior==null||!Number.isSafeInteger(revision)||revision!==prior+1;if(!needsRefresh)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);else setTimeout(()=>root.GarageUpdates?.check(),0);
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return {...result,record,needsRefresh};
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncServiceEdit({db,user,garage,item,expected,photo=null,timeoutMs=30000}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  db=routedDatabase(db,garage);
  const ticket=root.GarageSync?.begin(),prior=root.GarageUpdates?.revision?.();let timer,controller;
  try{
   controller=new AbortController();const perform=()=>retryStatementTimeout(()=>photo?db.rpc('redline_store_service_photo',{p_garage:garage.id,p_item:item,p_photo_id:photo.id,p_photo:photo.data,p_expected:expected}):db.rpc('redline_edit_service_fast',{p_garage:garage.id,p_record:item,p_expected:expected}),controller.signal);
   const response=await Promise.race([perform(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The save was not confirmed. Check service history before retrying.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save to the garage.');const result=response.data,hasReceipt=Object.prototype.hasOwnProperty.call(item,'receipt');
   if(!result?.record||result.record.id!==item.id||result.record.vehicle!==item.vehicle||result.receipt_present!==hasReceipt)throw Error('The garage did not confirm the edited service. Check service history before retrying.');
   const record={...result.record};if(hasReceipt)record.receipt=item.receipt;
   const revision=Number(result.revision),needsRefresh=prior==null||!Number.isSafeInteger(revision)||revision!==prior+1;if(!needsRefresh)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);else setTimeout(()=>root.GarageUpdates?.check(),0);
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return {...result,record,needsRefresh};
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncEdit({db,user,garage,kind,item,expected,vehicleId,remove=false,timeoutMs=30000}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  if(!['service','upgrade'].includes(kind))throw Error('Unsupported change.');
  const ticket=root.GarageSync?.begin();let timer,controller;
  try{
   controller=new AbortController();const name=kind==='service'?'redline_edit_service':'redline_save_upgrade';
   const args=kind==='service'?{p_garage:garage.id,p_record:item,p_expected:expected}:{p_garage:garage.id,p_vehicle:vehicleId,p_upgrade:item,p_expected:expected,p_delete:remove};
   let request=db.rpc(name,args);if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
   const response=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The save was not confirmed. Check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save to the garage.');
   if(!response.data||!Array.isArray(response.data.cars)||!Array.isArray(response.data.records))throw Error('The garage did not confirm the save. Check it before trying again.');
   const revision=response.data.__rv_revision;delete response.data.__rv_revision;if(revision!=null)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return response.data;
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncList({db,user,garage,list,vehicleId=null,item,expected=null,remove=false,timeoutMs=30000}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  if(!['records','invoices','replacementParts','fuelEntries','mileageLog'].includes(list))throw Error('Unsupported change.');
  const ticket=root.GarageSync?.begin();let timer,controller;
  try{controller=new AbortController();let request=db.rpc('redline_save_list_item',{p_garage:garage.id,p_list:list,p_vehicle:vehicleId,p_item:item,p_expected:expected,p_delete:remove});if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
   const response=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The save was not confirmed. Check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save to the garage.');if(!response.data||!Array.isArray(response.data.cars)||!Array.isArray(response.data.records))throw Error('The garage did not confirm the save. Check it before trying again.');
   const revision=response.data.__rv_revision;delete response.data.__rv_revision;if(revision!=null)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return response.data;
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 function carChanges(before,after){const result={};for(const key of [...fields,'photo','gallery','maintenanceNote']){if(!Object.prototype.hasOwnProperty.call(after,key))continue;const had=Object.prototype.hasOwnProperty.call(before,key);if(had&&(before[key]===after[key]||JSON.stringify(before[key])===JSON.stringify(after[key])))continue;result[key]={had,old:had?before[key]:null,value:after[key]}}return result}
 async function syncNote({db,user,garage,vehicleId,change,timeoutMs=30000}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  db=routedDatabase(db,garage);
  const ticket=root.GarageSync?.begin(),prior=root.GarageUpdates?.revision?.();let timer,controller;
  try{
   controller=new AbortController();const perform=()=>retryStatementTimeout(()=>db.rpc('redline_save_note_fast',{p_garage:garage.id,p_vehicle:vehicleId,p_change:change}),controller.signal);
   const response=await Promise.race([perform(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The note save was not confirmed. Check the garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save the note.');const result=response.data;
   if(!result||result.vehicle!==vehicleId||result.note!==change.value)throw Error('The garage did not confirm the note. Check it before trying again.');
   const revision=Number(result.revision),needsRefresh=prior==null||!Number.isSafeInteger(revision)||revision!==prior+1;if(!needsRefresh)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);else setTimeout(()=>root.GarageUpdates?.check(),0);
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return {...result,needsRefresh};
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncUpgrade({db,user,garage,vehicleId,item,expected=null,remove=false,timeoutMs=30000,onRetry=()=>{},retryDelayMs=750}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  db=routedDatabase(db,garage);
  const ticket=root.GarageSync?.begin(),prior=root.GarageUpdates?.revision?.();let timer,controller;
  try{
   controller=new AbortController();const perform=async()=>{for(let attempt=0;attempt<3;attempt++){if(controller.signal.aborted)throw Error('The upgrade save was not confirmed. Check your garage before trying again.');let request=db.rpc('redline_save_upgrade_fast',{p_garage:garage.id,p_vehicle:vehicleId,p_upgrade:item,p_expected:expected,p_delete:remove});if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);const response=await request;const error=response?.error;if(!error||error.code!=='57014'||!/statement timeout/i.test(error.message||'')||attempt===2)return response;try{onRetry(attempt+1)}catch(_){}await new Promise(resolve=>setTimeout(resolve,retryDelayMs*(attempt+1)))}throw Error('The upgrade save was not confirmed. Check your garage before trying again.')};
   const response=await Promise.race([perform(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The upgrade save was not confirmed. Check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save the upgrade.');const result=response.data;
   if(!result||result.vehicle!==vehicleId||result.deleted!==remove||!result.upgrade||!sameValue(result.upgrade,item))throw Error('The garage did not confirm the upgrade. Check it before trying again.');
   const revision=Number(result.revision),needsRefresh=prior==null||!Number.isSafeInteger(revision)||revision!==prior+1;if(!needsRefresh)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);else setTimeout(()=>root.GarageUpdates?.check(),0);
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return {...result,needsRefresh};
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncMileage({db,user,garage,vehicleId,change,timeoutMs=30000,onRetry=()=>{},retryDelayMs=750}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  db=routedDatabase(db,garage);
  const ticket=root.GarageSync?.begin(),prior=root.GarageUpdates?.revision?.();let timer,controller;
  try{
   controller=new AbortController();const perform=async()=>{for(let attempt=0;attempt<3;attempt++){if(controller.signal.aborted)throw Error('The mileage save was not confirmed. Check your garage before trying again.');let request=db.rpc('redline_save_mileage_fast',{p_garage:garage.id,p_vehicle:vehicleId,p_change:change});if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);const response=await request;const error=response?.error;if(!error||error.code!=='57014'||!/statement timeout/i.test(error.message||'')||attempt===2)return response;try{onRetry(attempt+1)}catch(_){}await new Promise(resolve=>setTimeout(resolve,retryDelayMs*(attempt+1)))}throw Error('The mileage save was not confirmed. Check your garage before trying again.')};
   const response=await Promise.race([perform(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The mileage save was not confirmed. Check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save the mileage.');const result=response.data;
   if(!result||result.vehicle!==vehicleId||result.mileage!==change.value)throw Error('The garage did not confirm the mileage. Check it before trying again.');
   const revision=Number(result.revision),needsRefresh=prior==null||!Number.isSafeInteger(revision)||revision!==prior+1;if(!needsRefresh)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);else setTimeout(()=>root.GarageUpdates?.check(),0);
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return {...result,needsRefresh};
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncListCompact({db,user,garage,list,vehicleId=null,item,expected=null,remove=false,timeoutMs=30000,onRetry=()=>{},retryDelayMs=750}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  db=routedDatabase(db,garage);
  const ticket=root.GarageSync?.begin(),prior=root.GarageUpdates?.revision?.();let timer,controller;
  try{
   controller=new AbortController();const perform=async()=>{for(let attempt=0;attempt<3;attempt++){if(controller.signal.aborted)throw Error('The record save was not confirmed. Check your garage before trying again.');let request=db.rpc('redline_save_list_item_fast',{p_garage:garage.id,p_list:list,p_vehicle:vehicleId,p_item:item,p_expected:expected,p_delete:remove});if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);const response=await request;const error=response?.error;if(!error||error.code!=='57014'||!/statement timeout/i.test(error.message||'')||attempt===2)return response;try{onRetry(attempt+1)}catch(_){}await new Promise(resolve=>setTimeout(resolve,retryDelayMs*(attempt+1)))}throw Error('The record save was not confirmed. Check your garage before trying again.')};
   const response=await Promise.race([perform(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The record save was not confirmed. Check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save the record.');const result=response.data;
   if(!result||result.vehicle!==vehicleId||result.list!==list||result.item_id!==item.id||result.deleted!==remove)throw Error('The garage did not confirm the record. Check it before trying again.');
   const revision=Number(result.revision),needsRefresh=prior==null||!Number.isSafeInteger(revision)||revision!==prior+1;if(!needsRefresh)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);else setTimeout(()=>root.GarageUpdates?.check(),0);
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return {...result,needsRefresh};
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncVehicleCompact({db,user,garage,action,vehicleId=null,item=null,changes=null,expected=null,order=null,timeoutMs=30000,onRetry=()=>{},retryDelayMs=750}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  db=routedDatabase(db,garage);
  const ticket=root.GarageSync?.begin(),prior=root.GarageUpdates?.revision?.();let timer,controller;
  try{
   controller=new AbortController();const perform=async()=>{for(let attempt=0;attempt<3;attempt++){if(controller.signal.aborted)throw Error('The vehicle save was not confirmed. Check your garage before trying again.');let request=db.rpc('redline_save_vehicle_fast',{p_garage:garage.id,p_action:action,p_vehicle:vehicleId,p_item:item,p_changes:changes,p_expected:expected,p_order:order});if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);const response=await request;const error=response?.error;if(!error||error.code!=='57014'||!/statement timeout/i.test(error.message||'')||attempt===2)return response;try{onRetry(attempt+1)}catch(_){}await new Promise(resolve=>setTimeout(resolve,retryDelayMs*(attempt+1)))}throw Error('The vehicle save was not confirmed. Check your garage before trying again.')};
   const response=await Promise.race([perform(),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The vehicle save was not confirmed. Check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save the vehicle.');const result=response.data;
   if(!result||result.vehicle!==vehicleId||result.action!==action)throw Error('The garage did not confirm the vehicle. Check it before trying again.');
   const revision=Number(result.revision),needsRefresh=prior==null||!Number.isSafeInteger(revision)||revision!==prior+1;if(!needsRefresh)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);else setTimeout(()=>root.GarageUpdates?.check(),0);
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return {...result,needsRefresh};
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 async function syncCar({db,user,garage,action,vehicleId,changes,expected,order,timeoutMs=30000}){
  if(!user||!garage?.id)throw Error('Open your shared garage before saving.');
  const methods={patch:['redline_patch_car',{p_garage:garage.id,p_vehicle:vehicleId,p_changes:changes}],delete:['redline_delete_vehicle',{p_garage:garage.id,p_vehicle:vehicleId}],reorder:['redline_reorder_cars',{p_garage:garage.id,p_expected:expected,p_order:order}]};
  if(!Object.prototype.hasOwnProperty.call(methods,action))throw Error('Unsupported change.');
  const ticket=root.GarageSync?.begin();let timer,controller;
  try{controller=new AbortController();let request=db.rpc(methods[action][0],methods[action][1]);if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
   const response=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('The save was not confirmed. Check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Could not save to the garage.');if(!response.data||!Array.isArray(response.data.cars)||!Array.isArray(response.data.records))throw Error('The garage did not confirm the save. Check it before trying again.');
   const revision=response.data.__rv_revision;delete response.data.__rv_revision;if(revision!=null)root.GarageUpdates?.acknowledge(user.id,garage.id,revision);root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return response.data;
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 root.VehicleSave={prepare,sync,syncItem,syncService,syncServiceEdit,syncEdit,syncList,carChanges,syncNote,syncUpgrade,syncMileage,syncListCompact,syncVehicleCompact,syncCar};
})(globalThis);
