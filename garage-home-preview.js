/* Home-screen layout inspired by the approved garage preview. */
(()=>{
 const previous=garage;
 garage=()=>{
  previous();
  const home=app.querySelector('.garage-home');if(!home)return;
  const welcome=home.querySelector('.garage-welcome'),panel=home.querySelector('.garage-vehicles-panel'),actions=home.querySelector('.garage-quick-actions'),coming=home.querySelector('.garage-coming');
  if(welcome){const heading=welcome.querySelector('h2'),name=welcome.querySelector('p');welcome.querySelector('.garage-welcome-logo')?.remove();if(heading)heading.textContent='Welcome back to your garage,';if(name)name.textContent=activeGarage?.name||'Your garage'}
  if(panel){panel.querySelectorAll('.garage-nickname').forEach(nickname=>{nickname.textContent=nickname.textContent.replace(/^\s*·\s*/, '')});if(actions)panel.after(actions)}
  const activity=document.createElement('section');activity.className='garage-home-activity';
  const heading=document.createElement('h2');heading.textContent='Recent activity';activity.append(heading);
  const records=(D.records||[]).filter(record=>record&&record.vehicle&&(D.cars||[]).some(car=>car.id===record.vehicle)).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  const latest=records[0];
  if(latest){const car=D.cars.find(item=>item.id===latest.vehicle),button=document.createElement('button'),info=document.createElement('span'),name=document.createElement('strong'),vehicle=document.createElement('span'),details=document.createElement('span');button.type='button';button.className='garage-activity-card';name.textContent=latest.service||'Service record';vehicle.textContent=title(car);vehicle.className='garage-activity-vehicle';details.className='garage-activity-details';const date=latest.date?new Date(latest.date+'T12:00:00'):null;details.textContent=[date&&!Number.isNaN(date.getTime())?date.toLocaleDateString(undefined,{year:'numeric',month:'short',day:'numeric'}):'Date not added',latest.mileage?Number(latest.mileage).toLocaleString()+' mi':''].filter(Boolean).join(' · ');info.append(name,vehicle);button.append(info,details);button.onclick=()=>{openCar(car.id);window.showVehicleSection?.('Service history')};activity.append(button)}else{const empty=document.createElement('p');empty.className='garage-activity-empty';empty.textContent='Recent service records will appear here.';activity.append(empty)}
  if(coming)coming.after(activity);else home.append(activity);
 };
 window.garage=garage;
 if(!selected&&app.querySelector('.garage-home'))garage();
})();
