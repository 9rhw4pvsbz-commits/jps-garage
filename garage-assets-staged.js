/* Staged asset adapter: not connected to live garage storage. */
(function(root){
 const prefix='rv-asset:',idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const isData=value=>typeof value==='string'&&/^data:(?:image\/[a-z0-9.+-]+|application\/pdf);base64,/i.test(value);
 function reference(value){if(typeof value!=='string'||!value.startsWith(prefix))return null;const id=value.slice(prefix.length);if(!idPattern.test(id))throw Error('Invalid photo reference. Your garage was not changed.');return id}
 function map(value,fn){if(Array.isArray(value))return value.map(x=>map(x,fn));if(value&&typeof value==='object'){return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,map(item,fn)]))}return fn(value)}
 function create({db,garageId,makeId=()=>root.crypto.randomUUID()}){
  if(!db||!garageId)throw Error('Open a garage first.');
  const byId=new Map(),byBody=new Map(),pending=new Map();
  function remember(id,body){if(!idPattern.test(id)||!isData(body))throw Error('A stored photo is invalid.');const prior=byId.get(id);if(prior!==undefined&&prior!==body)throw Error('A stored photo changed unexpectedly.');byId.set(id,body);byBody.set(body,id)}
  async function fetch(ids){for(let i=0;i<ids.length;i+=20){const batch=ids.slice(i,i+20),result=await db.from('redline_garage_assets').select('id,body').eq('garage_id',garageId).in('id',batch);if(result.error)throw Error(result.error.message||'Could not load photos.');for(const row of result.data||[]){if(!batch.includes(row.id))throw Error('Unexpected photo returned.');remember(row.id,row.body)}if(batch.some(id=>!byId.has(id)))throw Error('A photo or receipt is missing. Your garage was not changed.')}}
  async function hydrate(data){const ids=new Set();map(data,value=>{const id=reference(value);if(id&&!byId.has(id))ids.add(id);return value});await fetch([...ids]);return map(data,value=>{const id=reference(value);return id?byId.get(id):value})}
  async function dehydrate(data){const need=new Map();const compact=map(data,value=>{if(reference(value)){if(!byId.has(reference(value)))throw Error('A photo reference has not been verified.');return value}if(!isData(value))return value;let id=byBody.get(value)||pending.get(value);if(!id){id=makeId();if(!idPattern.test(id)||byId.has(id)||[...pending.values()].includes(id))throw Error('Could not create a unique photo ID.');pending.set(value,id)}if(!byId.has(id))need.set(id,value);return prefix+id});for(const [id,body] of need){const result=await db.rpc('redline_put_garage_asset',{p_garage:garageId,p_id:id,p_body:body});if(result.error)throw Error(result.error.message||'Could not save a photo. Your other changes were not saved.');if(result.data!==id)throw Error('The photo save was not confirmed. Your other changes were not saved.');remember(id,body);pending.delete(body)}return compact}
  return {hydrate,dehydrate};
 }
 const api={create,reference};if(typeof module!=='undefined')module.exports=api;else root.GarageAssetStore=api;
})(globalThis);
