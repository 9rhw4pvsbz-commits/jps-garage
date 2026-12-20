(()=>{
 let pending=true;const loading='Loading your garage…';
 const update=()=>{if(!pending)return;const empty=app.querySelector('.empty');if(empty&&/no vehicles yet/i.test(empty.textContent))empty.textContent=loading};
 const observer=new MutationObserver(update);observer.observe(app,{childList:true,subtree:true});update();
 const finish=(failed=false)=>{if(!pending)return;pending=false;observer.disconnect();const empty=app.querySelector('.empty');if(empty?.textContent!==loading)return;if(failed){empty.textContent='Could not load your garage. Check your connection and reopen the app.';return}garage()};
 const loadGarage=familyHome;familyHome=async function(...args){try{const value=await loadGarage.apply(this,args);finish();return value}catch(error){finish(true);throw error}};
 db.auth.getSession().then(result=>{if(result.error){finish(true);return}if(!result.data?.session)finish()}).catch(()=>finish(true));
 setTimeout(()=>finish(true),20000);
})();
