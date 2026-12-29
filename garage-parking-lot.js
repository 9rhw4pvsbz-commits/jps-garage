/* Parking-lot view: show one centered vehicle with a hint of its neighbors. */
(()=>{
 const previous=garage;
 garage=()=>{
  previous();
  const home=app.querySelector('.garage-home'),panel=home?.querySelector('.garage-vehicles-panel'),grid=panel?.querySelector('.clean-vehicle-grid');
  if(!panel||!grid)return;
  const cards=[...grid.querySelectorAll('.vehicle')];
  if(!cards.length||garageReorderActive)return;
  panel.classList.add('parking-garage');grid.classList.add('parking-lot');grid.setAttribute('aria-label','Vehicles. Swipe or use the previous and next buttons.');grid.setAttribute('tabindex','0');
  cards.forEach((card,index)=>{card.hidden=false;const car=(D.cars||[])[index],body=card.querySelector('.vehicle-body');if(!car||!body)return;card.setAttribute('aria-label','Open '+title(car));const open=document.createElement('button');open.type='button';open.className='parking-open';open.textContent='Open vehicle';open.setAttribute('aria-label','Open '+title(car));open.onclick=event=>{event.stopPropagation();openCar(car.id)};body.append(open)});
  const toggle=panel.querySelector('.garage-vehicle-toggle');if(toggle)toggle.parentElement.textContent='Your vehicles';
  const controls=document.createElement('div'),prev=document.createElement('button'),next=document.createElement('button'),middle=document.createElement('div'),dots=document.createElement('div'),indicator=document.createElement('span');controls.className='parking-controls';prev.type=next.type='button';prev.className=next.className='parking-arrow';prev.textContent='←';next.textContent='→';prev.setAttribute('aria-label','Previous vehicle');next.setAttribute('aria-label','Next vehicle');indicator.setAttribute('aria-live','polite');indicator.className='parking-indicator';dots.className='parking-dots';middle.className='parking-control-middle';middle.append(dots,indicator);controls.append(prev,middle,next);grid.after(controls);
  const center=element=>{const rect=element.getBoundingClientRect();return rect.left+rect.width/2};
  const current=()=>{const target=center(grid);let best=0,dist=Infinity;cards.forEach((card,i)=>{const value=Math.abs(center(card)-target);if(value<dist){dist=value;best=i}});return best};
  const go=index=>{const i=Math.max(0,Math.min(cards.length-1,index));grid.scrollBy({left:center(cards[i])-center(grid),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
  cards.forEach((card,i)=>{const dot=document.createElement('button');dot.type='button';dot.className='parking-dot';dot.setAttribute('aria-label','Show vehicle '+(i+1)+' of '+cards.length+': '+title(D.cars[i]));dot.onclick=()=>go(i);dots.append(dot)});
  const update=()=>{const i=current();indicator.textContent=cards.length>1?(i+1)+' / '+cards.length+' · Swipe to see vehicles':'Your vehicle';prev.disabled=i===0;next.disabled=i===cards.length-1;cards.forEach((card,index)=>{card.classList.toggle('parking-selected',index===i);dots.children[index].setAttribute('aria-current',index===i?'true':'false')})};
  prev.onclick=()=>go(current()-1);next.onclick=()=>go(current()+1);grid.addEventListener('scroll',update,{passive:true});if(cards.length<2){prev.hidden=true;next.hidden=true;dots.hidden=true}update();
 };
 window.garage=garage;
 if(!selected&&app.querySelector('.garage-home'))garage();
})();
