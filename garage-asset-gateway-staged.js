/* Staged gateway; no live app integration yet. */
(function(root){
 const allowed=new Set(['redline_save_service_fast','redline_edit_service_fast','redline_store_service_photo','redline_save_note_fast','redline_save_mileage_fast','redline_save_upgrade_fast','redline_save_list_item_fast','redline_save_vehicle_fast']);
 async function call({db,garage,store,name,args,signal}){
  if(!allowed.has(name)||!garage?.id||args?.p_garage!==garage.id)throw Error('Invalid garage save.');
  if(!garage.rv_asset_format){let request=db.rpc(name,args);if(signal&&typeof request.abortSignal==='function')request=request.abortSignal(signal);return await request}
  if(!store)throw Error('Photos have not finished loading. Reopen your garage.');
  const compact={};for(const [key,value] of Object.entries(args)){if(key==='p_garage')continue;compact[key]=key==='p_photo'?value:await store.dehydrate(value)}
  if(signal?.aborted)throw Error('The save was not confirmed. Check your garage before trying again.');
  let request=db.rpc('redline_asset_gateway',{p_garage:garage.id,p_name:name,p_args:compact});if(signal&&typeof request.abortSignal==='function')request=request.abortSignal(signal);const response=await request;if(response.error)return response;
  try{return {...response,data:await store.hydrate(response.data)}}catch(_){throw Error('The change may have saved, but photos could not be checked. Reopen the garage before trying again.')}
 }
 const api={call};if(typeof module!=='undefined')module.exports=api;else root.GarageAssetGateway=api;
})(globalThis);
