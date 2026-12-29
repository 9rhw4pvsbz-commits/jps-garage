/* Swipeable vehicle parking lot, using the existing garage cards and actions. */
(()=>{
 const previous=garage;
 garage=()=>{
  previous();
  const home=app.querySelector('.garage-home'),panel=home?.querySelector('.garage-vehicles-panel'),grid=panel?.querySelector('.clean-vehicle-grid');
  if(!panel||!grid)return;
  const cards=[...grid.querySelectorAll('.vehicle')];
  if(!cards.length||garageReorderActive)return;
  panel.classList.add('parking-garage');grid.classList.add('parking-lot');grid.setAttribute('aria-label','Vehicles. Swipe or use the previous and next buttons.');grid.setAttribute('tabindex','0');
  cards.forEach((card,index)=>{card.hidden=false;const car=(D.cars||[])[index],body=card.querySelector('.vehicle-body');if(!car||!body)return;const open=document.createElement('button');open.type='button';open.className='parking-open';open.textContent='Open vehicle';open.setAttribute('aria-label','Open '+title(car));open.onclick=event=>{event.stopPropagation();openCar(car.id)};body.append(open)});
  const toggle=panel.querySelector('.garage-vehicle-toggle');if(toggle){const heading=toggle.parentElement;heading.textContent='Your vehicles'}
  if(cards.length<2)return;
  const controls=document.createElement('div'),prev=document.createElement('button'),next=document.createElement('button'),indicator=document.createElement('span');controls.className='parking-controls';prev.type=next.type='button';prev.className=next.className='parking-arrow';prev.textContent='←';next.textContent='→';prev.setAttribute('aria-label','Previous vehicle');next.setAttribute('aria-label','Next vehicle');indicator.setAttribute('aria-live','polite');indicator.className='parking-indicator';controls.append(prev,indicator,next);grid.after(controls);
  const current=()=>{const left=grid.getBoundingClientRect().left;let best=0,dist=Infinity;cards.forEach((card,i)=>{const value=Math.abs(card.getBoundingClientRect().left-left);if(value<dist){dist=value;best=i}});return best};
  const update=()=>{const i=current();indicator.textContent=(i+1)+' / '+cards.length+' · Swipe to see vehicles';prev.disabled=i===0;next.disabled=i===cards.length-1};
  const go=delta=>{const i=Math.max(0,Math.min(cards.length-1,current()+delta));grid.scrollTo({left:cards[i].offsetLeft-cards[0].offsetLeft,behavior:'smooth'})};prev.onclick=()=>go(-1);next.onclick=()=>go(1);grid.addEventListener('scroll',update,{passive:true});update();
 };
 window.garage=garage;
 if(!selected&&app.querySelector('.garage-home'))garage();
})();
