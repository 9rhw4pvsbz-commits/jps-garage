(()=>{
 const previous=openCar;
 openCar=id=>{
  previous(id);
  const car=(D.cars||[]).find(item=>item.id===id),panel=app.querySelector('[data-vehicle-section="Quick specs"]');if(!car||!panel)return;
  const fields={'Oil filter':'oilFilter','Air filter':'airFilter','Fuel filter':'fuelFilter','Cabin air filter':'cabinAirFilter','Spark plugs':'sparkPlugs','Brake pads':'brakePads'};
  panel.querySelectorAll('.quick-spec,.spec').forEach(row=>{
   const label=row.querySelector('b')?.textContent.trim(),key=fields[label],value=key&&String(car[key]||'').trim();if(!value||row.querySelector('.part-number-copy'))return;
   const button=document.createElement('button'),status=document.createElement('span');button.type='button';button.className='secondary small part-number-copy';button.textContent='Copy';button.setAttribute('aria-label','Copy '+label);status.className='part-number-copy-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
   button.onclick=async()=>{row.querySelector('.part-number-copy-fallback')?.remove();status.textContent='';try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(value);status.textContent='Copied';}catch(_){status.textContent='Select and copy:';const input=document.createElement('textarea');input.className='part-number-copy-fallback';input.readOnly=true;input.value=value;input.setAttribute('aria-label',label+' to copy');row.append(input);input.focus();input.select();}};
   row.append(button,status);
  });
 };
 window.openCar=openCar;
})();
