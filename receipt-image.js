(function(root){
 const limit=180000;
 function readOriginal(file){return new Promise((resolve,reject)=>{const reader=new FileReader(),timer=setTimeout(()=>reject(Error('The attachment took too long to open. Try a smaller file.')),15000);reader.onload=e=>{clearTimeout(timer);resolve(e.target.result)};reader.onerror=()=>{clearTimeout(timer);reject(Error('Could not read the attachment. Try another file.'))};reader.readAsDataURL(file)})}
 async function read(file){
  if(!file||!file.size)return '';
  const isImage=String(file.type||'').startsWith('image/')||/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name||'');
  if(!isImage||file.size<130000)return readOriginal(file);
  return new Promise((resolve,reject)=>{
   const image=new Image(),url=URL.createObjectURL(file);let done=false;const timer=setTimeout(()=>finish(Error('The photo took too long to open. Try a smaller photo.')),20000);
   function finish(error,value){if(done)return;done=true;clearTimeout(timer);URL.revokeObjectURL(url);if(error)reject(error);else resolve(value)}
   image.onerror=()=>finish(Error('Could not open this photo. Try a JPG or PNG photo.'));
   image.onload=()=>{try{
    const w=image.naturalWidth,h=image.naturalHeight;if(!w||!h)throw Error('The photo has no image data.');
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('Could not prepare the photo.');
    for(const max of [2400,2000,1800,1600,1400,1200,1000,900]){const ratio=Math.min(1,max/Math.max(w,h));canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);for(const quality of [.85,.75,.65,.55]){const data=canvas.toDataURL('image/jpeg',quality);if(data.startsWith('data:image/jpeg')&&data.length<=limit){finish(null,data);return}}}
    throw Error('This photo is too detailed to save reliably. Try cropping the receipt or using a smaller photo.');
   }catch(error){finish(error)}};
   image.src=url;
  });
 }
 root.ReceiptImage={read};
})(globalThis);
