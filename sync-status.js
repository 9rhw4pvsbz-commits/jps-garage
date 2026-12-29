(function(root){
 let box=null,text=null,timer=null,serial=0,pending=0,lastFailure=0,unconfirmed=false;
 function ensure(){if(box)return;box=document.createElement('div');box.className='garage-sync-status';box.hidden=true;box.setAttribute('role','status');box.setAttribute('aria-live','polite');text=document.createElement('span');const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='Dismiss';dismiss.setAttribute('aria-label','Dismiss sync message');dismiss.onclick=()=>{box.hidden=true;lastFailure=0;unconfirmed=false};box.append(text,dismiss);document.body.append(box)}
 function show(message,kind,auto){ensure();clearTimeout(timer);text.textContent=message;box.dataset.kind=kind;box.hidden=false;if(auto)timer=setTimeout(()=>{box.hidden=true},3500)}
 function warnBeforeLeaving(event){event.preventDefault();event.returnValue='';return ''}
 function begin(){const token={id:++serial,failureAtStart:lastFailure};if(pending++===0)root.addEventListener('beforeunload',warnBeforeLeaving);show('Saving to your garage…','saving',false);return token}
 function finish(){pending=Math.max(0,pending-1);if(!pending)root.removeEventListener('beforeunload',warnBeforeLeaving)}
 function success(token){finish();if(lastFailure){show('This change saved. An earlier save wasn’t confirmed; check the affected form or garage.','error',false);return}if(pending>0){show('Saving to your garage…','saving',false);return}show('Saved to your garage.','saved',true)}
 function failure(token){finish();lastFailure=Math.max(lastFailure,token?.id||++serial);unconfirmed=true;show('Couldn’t confirm the save. Check your connection and the affected form before closing.','error',false)}
 function localSaved(){show('Saved on this device only.','saved',true)}
 function cacheWarning(){show('Saved online. This device could not keep an offline copy.','error',false)}
 function key(userId,garageId){return 'rvLastSave:'+encodeURIComponent(userId)+':'+encodeURIComponent(garageId||'personal')}
 function recordSave(userId,garageId){if(!userId)return;try{localStorage.setItem(key(userId,garageId),new Date().toISOString())}catch(_){} }
 function lastSave(userId,garageId){if(!userId)return null;try{return localStorage.getItem(key(userId,garageId))}catch(_){return null}}
 root.addEventListener('offline',()=>{show('No connection. Changes cannot sync while you are offline.','error',false)});
 root.addEventListener('online',()=>{if(unconfirmed)show('Connection restored. Check the affected form or garage before retrying your last change.','error',false);else show('Connection restored.','saved',true)});
 root.GarageSync={begin,success,failure,localSaved,cacheWarning,recordSave,lastSave,isSaving:()=>pending>0};
})(globalThis);
