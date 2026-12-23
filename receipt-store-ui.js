(()=>{
 const oldView=window.viewReceipt;
 window.viewReceipt=async id=>{
  const record=(D.records||[]).find(item=>item.id===id),photoId=ReceiptStore.reference(record?.receipt);
  if(!photoId)return oldView(id);
  const owner=user,garage=activeGarage;if(!owner||!garage){alert('Open the original shared garage to view this receipt.');return}
  const viewer=document.createElement('div'),card=document.createElement('section'),header=document.createElement('div'),heading=document.createElement('h2'),close=document.createElement('button'),content=document.createElement('div');
  viewer.id='receiptViewer';viewer.style.cssText='position:fixed;inset:0;z-index:50;background:#000d;padding:18px;display:grid;place-items:center';card.className='card';card.style.cssText='width:min(920px,100%);height:min(90vh,850px);margin:0;display:grid;grid-template-rows:auto 1fr';header.className='toolbar';heading.textContent=record.receiptName||'Receipt';close.className='secondary';close.textContent='Close';close.type='button';close.onclick=()=>viewer.remove();header.append(heading,close);content.style.cssText='min-height:0;margin-top:12px;text-align:center';content.textContent='Loading receipt photo…';card.append(header,content);viewer.append(card);document.body.append(viewer);
  try{const photos=await ReceiptStore.fetchMany({db,garageId:garage.id,ids:[photoId]});if(!viewer.isConnected)return;if(user?.id!==owner.id||activeGarage?.id!==garage.id||(D.records||[]).find(item=>item.id===id)?.receipt!==record.receipt)throw Error('The garage or receipt changed. Open it again.');const image=document.createElement('img');image.alt='Receipt';image.src=photos.get(photoId);image.style.cssText='max-width:100%;max-height:100%;object-fit:contain';content.replaceChildren(image)}catch(error){if(viewer.isConnected)content.textContent=error?.message||'Could not load this receipt. Check your connection and try again.'}
 };
 async function saveBackup(data,owner,garage,label){
  const snapshot=JSON.parse(JSON.stringify(data));
  const complete=await ReceiptStore.materialize({data:snapshot,db,garageId:garage?.id});
  if(user?.id!==owner?.id||activeGarage?.id!==garage?.id)throw Error('The garage changed while preparing the backup. Open it and try again.');
  const stamp=new Date().toISOString(),backup={app:'Redline Vault',exportedAt:stamp,garage:garage?{id:garage.id,name:garage.name||'Shared garage',type:'shared'}:{name:'Personal garage',type:'personal'},data:complete};
  const url=URL.createObjectURL(new Blob([JSON.stringify(backup,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='redline-vault-'+label+'-'+stamp.slice(0,10)+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);alert('Backup downloaded with receipt photos. Keep it somewhere safe.');
 }
 const backup=document.getElementById('garageBackupButton');if(backup)backup.onclick=async()=>{const owner=user,garage=activeGarage;backup.disabled=true;try{await saveBackup(D,owner,garage,'backup')}catch(error){alert((error?.message||'Could not create a complete backup.')+' No backup was downloaded.')}finally{backup.disabled=false}};
 const device=document.getElementById('downloadDeviceCopy');if(device)device.onclick=async()=>{const owner=user,garage=activeGarage;device.disabled=true;try{const copy=await GarageDeviceCache.read(owner,garage);if(!copy)throw Error('No device copy was found for this garage.');await saveBackup(copy.data,owner,garage,'device-copy')}catch(error){alert((error?.message||'Could not create a complete backup.')+' No backup was downloaded.')}finally{device.disabled=false}};
})();
