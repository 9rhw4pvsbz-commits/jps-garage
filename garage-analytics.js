(function(root){
 const array=value=>Array.isArray(value)?value:[];
 const number=value=>{const n=Number(value);return Number.isFinite(n)&&n>=0?n:0};
 const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||''));
 function build(car,records){
  const services=array(records).filter(r=>r.vehicle===car.id),parts=array(car.replacementParts),upgrades=array(car.upgrades),fuel=array(car.fuelEntries),logs=array(car.mileageLog);
  const groups=[['Service',services],['Parts',parts],['Upgrades',upgrades],['Fuel',fuel]];
  const categories=groups.map(([name,items])=>({name,total:items.reduce((sum,item)=>sum+number(item.cost),0)}));
  const monthly=new Map();let undated=0;
  groups.forEach(([,items])=>items.forEach(item=>{const amount=number(item.cost);if(!validDate(item.date)){undated+=amount;return}const key=item.date.slice(0,7);monthly.set(key,(monthly.get(key)||0)+amount)}));
  const fuelMpg=root.FuelMath.calculate(fuel),orderedFuel=root.FuelMath.order(fuel),mpgEntries=orderedFuel.filter(item=>Number.isFinite(fuelMpg[item.id])).map(item=>({date:item.date,mpg:fuelMpg[item.id]}));
  const readings=[...logs,...services,...parts,...fuel].filter(item=>validDate(item.date)&&item.mileage!==''&&item.mileage!=null&&Number.isFinite(Number(item.mileage))&&Number(item.mileage)>=0).map(item=>({date:item.date,mileage:Number(item.mileage)})).sort((a,b)=>a.date.localeCompare(b.date)||a.mileage-b.mileage);
  const mileage=readings.filter((item,i)=>i===0||item.date!==readings[i-1].date||item.mileage!==readings[i-1].mileage);
  return {categories,total:categories.reduce((sum,item)=>sum+item.total,0),monthly:[...monthly].sort((a,b)=>a[0].localeCompare(b[0])).map(([month,total])=>({month,total})),undated,fuelTotal:root.FuelMath.cost(fuel),gallons:fuel.reduce((sum,item)=>sum+number(item.gallons),0),fillups:fuel.length,mpg:mpgEntries,mileage,currentMileage:car.mileage};
 }
 root.GarageAnalytics={build};
})(globalThis);
