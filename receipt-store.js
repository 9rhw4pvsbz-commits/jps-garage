(function(root){
 const prefix='rv-photo:', uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 function reference(value){const id=typeof value==='string'&&value.startsWith(prefix)?value.slice(prefix.length):'';return uuid.test(id)?id:null}
 function split(record,form,file){
  if(!file?.size||!/^data:image\/[a-z0-9.+-]+;base64,/i.test(record.receipt||''))return {item:record,photo:null};
  const fingerprint=JSON.stringify([file.name,file.size,file.lastModified,file.type]);
  if(form.dataset.receiptFingerprint!==fingerprint||!uuid.test(form.dataset.receiptPhotoId||'')){form.dataset.receiptFingerprint=fingerprint;form.dataset.receiptPhotoId=crypto.randomUUID()}
  const photo={id:form.dataset.receiptPhotoId,data:record.receipt};return {item:{...record,receipt:prefix+photo.id},photo};
 }
 async function fetchMany({db,garageId,ids}){
  const found=new Map();if(!ids.length)return found;if(!garageId)throw Error('Open the original garage to retrieve its receipt photos.');
  for(let i=0;i<ids.length;i+=40){const batch=ids.slice(i,i+40);let timer,controller=new AbortController();try{
   let request=db.from('redline_receipt_photos').select('id,data').eq('garage_id',garageId).in('id',batch);if(typeof request.abortSignal==='function')request=request.abortSignal(controller.signal);
   const result=await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('Receipt photos took too long to load. Check your connection and try again.'))},30000)})]);
   if(result.error)throw Error(result.error.message||'Could not load receipt photos.');
   for(const row of result.data||[])if(batch.includes(row.id)&&/^data:image\/[a-z0-9.+-]+;base64,/i.test(row.data||''))found.set(row.id,row.data);
  }finally{clearTimeout(timer)}}
  if(ids.some(id=>!found.has(id)))throw Error('A receipt photo could not be found. Check your connection and garage access.');return found;
 }
 async function materialize({data,db,garageId}){
  if(!data||!Array.isArray(data.records))throw Error('This garage copy is incomplete.');
  if(data.records.some(r=>typeof r.receipt==='string'&&r.receipt.startsWith(prefix)&&!reference(r.receipt)))throw Error('A receipt reference is invalid. The backup cannot be completed safely.');
  const ids=[...new Set(data.records.map(r=>reference(r.receipt)).filter(Boolean))],found=await fetchMany({db,garageId,ids});
  return {...data,records:data.records.map(record=>{const id=reference(record.receipt);return id?{...record,receipt:found.get(id)}:record})};
 }
 root.ReceiptStore={reference,split,fetchMany,materialize};
})(globalThis);
