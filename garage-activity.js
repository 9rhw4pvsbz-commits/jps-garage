(()=>{
 const menu=document.querySelector('.menu-list');if(!menu)return;
 const button=document.createElement('button');button.type='button';button.id='garageActivityMenu';button.textContent='Recent garage activity';const vehicle=menu.querySelector('[onclick="menuGarage()"]');if(vehicle)vehicle.after(button);else menu.append(button);
 button.addEventListener('click',async()=>{
  closeMenu();const account=user,garage=activeGarage;selected=null;
  const screen=document.createElement('section');screen.className='card activity-page';
  const heading=document.createElement('h2');heading.textContent='Recent garage activity';
  const intro=document.createElement('p');intro.className='muted';intro.textContent='New changes appear here after activity tracking was turned on.';
  const back=document.createElement('button');back.type='button';back.className='secondary';back.textContent='← Back to garage';back.onclick=()=>{selected=null;garageHome()};
  const list=document.createElement('div');list.className='activity-list';list.setAttribute('role','status');list.setAttribute('aria-live','polite');
  screen.append(back,heading,intro,list);app.replaceChildren(screen);
  if(!account||!garage){list.textContent='Sign in and open a shared garage to see activity.';return}
  list.textContent='Loading activity…';
  try{const response=await db.rpc('redline_recent_activity',{p_garage:garage.id});if(!screen.isConnected||user?.id!==account.id||activeGarage?.id!==garage.id)return;if(response.error)throw response.error;const rows=Array.isArray(response.data)?response.data:[];list.replaceChildren();if(!rows.length){list.textContent='No activity yet. New vehicle and service changes will show up here.';return}for(const item of rows){const entry=document.createElement('article'),description=document.createElement('strong'),info=document.createElement('div');entry.className='activity-entry';description.textContent=item.description||'Garage updated';info.className='muted';const date=new Date(item.happened_at);info.textContent=(item.actor||'Garage member')+' · '+(Number.isNaN(date.getTime())?'Date unavailable':date.toLocaleString());entry.append(description,info);list.append(entry)}}catch(error){if(screen.isConnected){list.textContent='Could not load activity. Check your connection and try again.';}}
 });
 function garageHome(){if(typeof window.menuGarage==='function')window.menuGarage();}
})();
