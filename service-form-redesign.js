/* Organize the existing service controls without replacing their save handlers. */
(()=>{
 const previous=openCar;
 openCar=id=>{
  previous(id);
  const form=document.getElementById('serviceForm'),area=document.getElementById('serviceArea'),car=(D.cars||[]).find(item=>item.id===id);
  if(!form||!area||form.dataset.serviceRedesigned)return;
  const picker=form.querySelector('.maintenance-picker'),selection=form.querySelector('.service-selection-summary'),work=form.querySelector('.service-work-card'),interval=form.querySelector('.service-interval-calc'),extra=form.querySelector('.easy-form-details'),date=form.querySelector('[name="date"]')?.closest('label'),miles=form.querySelector('[name="mileage"]')?.closest('label'),cost=form.querySelector('[name="cost"]')?.closest('label'),status=form.querySelector('.service-save-status'),submit=form.querySelector('button.full');
  if(!picker||!date||!miles||!cost||!status||!submit)return;
  form.dataset.serviceRedesigned='1';form.classList.add('service-redesigned');area.classList.add('service-redesign-area');
  const titleArea=area.querySelector(':scope > .section-title');if(titleArea&&car){const vehicle=document.createElement('div');vehicle.className='service-vehicle-caption';vehicle.textContent=title(car)+(car.nickname?.trim()?' · '+car.nickname.trim():'');titleArea.append(vehicle)}
  const makeSection=(title,description)=>{const section=document.createElement('section'),heading=document.createElement('h3'),help=document.createElement('p');section.className='service-form-section';heading.textContent=title;help.textContent=description;section.append(heading,help);return section};
  const jobs=makeSection('Work completed','Choose everything you did during this visit.');jobs.append(picker);if(selection)jobs.append(selection);
  const visit=makeSection('Service details','Record when the work was done and what it cost.');const fields=document.createElement('div');fields.className='service-detail-fields';fields.append(date,miles,cost);visit.append(fields);
  const hiddenService=form.querySelector('[name="service"]')?.closest('label');if(hiddenService)form.append(hiddenService);
  form.append(jobs,visit);if(work)form.append(work);if(interval)form.append(interval);if(extra)form.append(extra);form.append(status,submit);
  const summary=picker.querySelector('summary');if(summary)summary.textContent='Select services';const extraSummary=extra?.querySelector('summary');if(extraSummary)extraSummary.textContent='Notes, reminder & receipt (optional)';
 };
 window.openCar=openCar;
})();
