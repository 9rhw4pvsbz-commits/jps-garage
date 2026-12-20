(function(root){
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
   controller=new AbortController();let request=garage?db.from('garages').update({data}).eq('id',garage.id).select('id'):db.from('garage_records').upsert({user_id:user.id,data},{onConflict:'user_id'}).select('user_id');
   if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
   const response=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Saving took too long. Check your connection and check your garage before trying again.'))},timeoutMs)})]);
   if(response.error)throw Error(response.error.message||'Unable to sync the change.');if(!response.data?.length)throw Error('The garage could not be updated. Check that you still have access.');
  root.GarageSync?.recordSave(user.id,garage?.id);root.GarageSync?.success(ticket);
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
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return response.data;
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
   root.GarageSync?.recordSave(user.id,garage.id);root.GarageSync?.success(ticket);return response.data;
  }catch(error){root.GarageSync?.failure(ticket);throw error}finally{clearTimeout(timer)}
 }
 root.VehicleSave={prepare,sync,syncItem,syncEdit};
})(globalThis);
