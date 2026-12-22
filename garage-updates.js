(function(root){
 function create(options){
  let key=null,garageRef=null,seen=null,generation=0,checking=false,refreshing=false,latest=null,dismissed=null,editRevision=0;
  const dirtyForms=new WeakSet();
  const version=value=>{const n=Number(value);return value!=null&&Number.isSafeInteger(n)&&n>=0?n:null};
  function context(){const c=options.context();if(!c?.userId||!c?.garageId){if(key!==null){key=null;garageRef=null;seen=null;latest=null;dismissed=null;generation++;options.hide()}return null}const next=c.userId+':'+c.garageId;if(next!==key||c.garageRef!==garageRef){key=next;garageRef=c.garageRef;seen=version(c.revision);latest=null;dismissed=null;generation++;options.hide()}return c}
  function acknowledge(userId,garageId,revision){const c=context(),n=version(revision);if(!c||c.userId!==userId||c.garageId!==garageId||n===null)return;if(seen===null||n>seen)seen=n;if(latest!==null&&latest<=seen){latest=null;dismissed=null;options.hide()}}
  async function check(){const c=context();if(!c||checking||refreshing||options.isHidden())return;checking=true;const current=generation;try{const n=version(await options.fetchRevision(c)),after=context();if(!after||current!==generation||n===null)return;if(seen===null||n>seen){latest=n;if(dismissed!==n)options.show('New garage changes available.')}}catch(_){}finally{checking=false}}
  function markEdited(form){if(form){dirtyForms.add(form);editRevision++}}
  function clearForm(form){if(form)dirtyForms.delete(form)}
  function dismiss(){dismissed=latest;options.hide()}
  async function refresh(){const c=context();if(!c||refreshing)return;if(options.isSaving()){options.show('A save is still in progress. Try refreshing when it finishes.');return}if(options.hasEditing(dirtyForms)&&!options.confirmDiscard())return;const current=generation,edits=editRevision,page=options.pageToken(),data=options.dataToken();refreshing=true;options.setBusy(true);try{const row=await options.fetchGarage(c);if(!row||!row.data)throw Error('Could not load the garage.');const after=context();if(!after||current!==generation)return;if(edits!==editRevision||page!==options.pageToken()||data!==options.dataToken()||options.isSaving()){options.show('The garage changed while refreshing. Finish your work and try again.');return}options.apply(row);garageRef=row;seen=version(row.rv_revision);latest=null;dismissed=null;generation++;options.hide()}catch(_){const after=context();if(after&&current===generation)options.show('Could not refresh. Check your connection and try again.')}finally{refreshing=false;options.setBusy(false)}}
  return {check,refresh,acknowledge,revision:()=>{context();return seen},markEdited,clearForm,dismiss,context};
 }
 root.GarageUpdateMonitor={create};
})(globalThis);
