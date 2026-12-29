(function(root){
 function normalize(value){return String(value||'').trim().toLowerCase().replace(/\s+/g,' ')}
 function findDuplicate(records,vehicleId,date,jobs,excludeId){
  if(!date||!jobs.length)return null;
  const wanted=new Set(jobs.map(normalize).filter(Boolean));
  return (records||[]).find(record=>record.id!==excludeId&&record.vehicle===vehicleId&&record.date===date&&String(record.service||'').split(/\s*\+\s*/).some(job=>wanted.has(normalize(job))))||null;
 }
 function attachPreview(form){
  const input=form.querySelector('input[name="receipt"]');if(!input)return;
  const box=document.createElement('div');box.className='service-receipt-preview full';box.hidden=true;input.closest('label').after(box);
  let currentUrl=null;const clear=()=>{if(currentUrl)URL.revokeObjectURL(currentUrl);currentUrl=null;box.replaceChildren();box.hidden=true};
  input.addEventListener('change',()=>{clear();const file=input.files?.[0];if(!file||!file.size)return;box.hidden=false;const heading=document.createElement('strong');heading.textContent='Receipt preview';box.append(heading);const caption=document.createElement('p');caption.textContent='Check that your receipt is readable before saving.';box.append(caption);currentUrl=URL.createObjectURL(file);
   if(file.type.startsWith('image/')){const image=document.createElement('img');image.alt='Selected receipt preview';image.src=currentUrl;image.onerror=()=>{image.remove();caption.textContent='Preview unavailable on this device. Please check the file before saving.'};box.append(image)}else if(file.type==='application/pdf'||/\.pdf$/i.test(file.name)){const link=document.createElement('a');link.href=currentUrl;link.target='_blank';link.rel='noopener';link.textContent='Open PDF preview';box.append(link)}else caption.textContent='Preview unavailable for this file type. Please check the file before saving.';
  });
  const observer=new MutationObserver(()=>{if(!form.isConnected){clear();observer.disconnect()}});observer.observe(document.body,{childList:true,subtree:true});
 }
 root.ServiceFormHelp={findDuplicate,attachPreview};
})(globalThis);
