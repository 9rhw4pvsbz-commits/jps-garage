/* Pure fuel calculations, shared by the vehicle page and checks. */
(function(root){
 function order(entries){return (Array.isArray(entries)?entries:[]).slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||Number(a.mileage)-Number(b.mileage)||String(a.createdAt||'').localeCompare(String(b.createdAt||'')))}
 function calculate(entries){let prior=null,gallons=0;const results={};for(const entry of order(entries)){const miles=Number(entry.mileage),amount=Number(entry.gallons);if(!Number.isFinite(miles)||miles<0||!Number.isFinite(amount)||amount<=0){prior=null;gallons=0;continue}if(prior!==null)gallons+=amount;if(entry.fullTank){if(prior!==null&&miles>prior&&gallons>0)results[entry.id]=(miles-prior)/gallons;prior=miles;gallons=0}}return results}
 function cost(entries){return (Array.isArray(entries)?entries:[]).reduce((sum,e)=>sum+(Number(e.cost)||0),0)}
 root.FuelMath={order,calculate,cost};
})(globalThis);
