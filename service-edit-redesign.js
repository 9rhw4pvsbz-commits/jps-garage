/* Arrange existing edit controls without changing how records are saved. */
(()=>{
 const previous=window.editRecord;
 window.editRecord=id=>{
  previous(id);
  const modal=document.getElementById('editRecordModal'),form=modal?.querySelector('#editRecordForm'),record=(D.records||[]).find(item=>item.id===id);
  if(!form||!record||form.dataset.editRedesigned)return;
  const label=name=>form.querySelector('[name="'+name+'"]')?.closest('label');
  const service=label('service'),date=label('date'),mileage=label('mileage'),cost=label('cost'),category=label('category'),due=label('due'),notes=label('notes'),receipt=label('receipt'),completed=form.querySelector('.completed-services'),work=form.querySelector('.service-work-card'),status=form.querySelector('.edit-record-save-status'),actions=form.querySelector('.toolbar');
  if(!service||!date||!mileage||!cost||!category||!due||!notes||!receipt||!status||!actions)return;
  form.dataset.editRedesigned='1';form.classList.add('edit-service-redesigned');modal.classList.add('edit-service-redesign-modal');
  const existingReceipt=receipt.nextElementSibling?.classList.contains('muted')?receipt.nextElementSibling:null;
  const section=(name,description)=>{const el=document.createElement('section'),heading=document.createElement('h3'),help=document.createElement('p');el.className='edit-service-section';heading.textContent=name;help.textContent=description;el.append(heading,help);return el};
  const jobs=section('Work completed','Update the service description and the completed jobs.');jobs.append(service);if(completed)jobs.append(completed);
  const visit=section('Service details','Update the date, mileage, and cost.');const fields=document.createElement('div');fields.className='edit-service-fields';fields.append(date,mileage,cost);visit.append(fields);
  const extras=document.createElement('details'),summary=document.createElement('summary'),extraFields=document.createElement('div');extras.className='edit-service-extras';summary.textContent='Category, reminder, notes & receipt';extraFields.className='edit-service-extra-fields';extraFields.append(category,due,notes,receipt);if(existingReceipt)extraFields.append(existingReceipt);extras.append(summary,extraFields);
  form.append(jobs,visit);if(work)form.append(work);form.append(extras,status,actions);
  ServiceFormHelp.attachPreview(form);
  const car=(D.cars||[]).find(item=>item.id===record.vehicle),header=modal.querySelector('section.card > .toolbar > div');if(car&&header){const caption=document.createElement('div');caption.className='edit-service-vehicle';caption.textContent=title(car)+(car.nickname?.trim()?' · '+car.nickname.trim():'');header.append(caption)}
 };
})();
