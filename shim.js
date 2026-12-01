/* يعوّض خدمات Claude عند تشغيل البرنامج مستقلًا: الحفظ كملف + نسخة احتياطية */
(function(){
 if(window.claude&&window.claude.__real)return;
 function b64(blob){return new Promise(function(res,rej){var r=new FileReader();r.onload=function(){res(String(r.result).split(',')[1])};r.onerror=rej;r.readAsDataURL(blob)})}
 async function save(o){
  var blob=o.data instanceof Blob?o.data:new Blob([o.data],{type:'application/octet-stream'});
  var C=window.Capacitor,P=C&&C.Plugins;
  if(C&&C.isNativePlatform&&C.isNativePlatform()&&P&&P.Filesystem&&P.Share){
   var w=await P.Filesystem.writeFile({path:o.filename,data:await b64(blob),directory:'CACHE'});
   await P.Share.share({title:o.filename,url:w.uri,dialogTitle:'حفظ / مشاركة الملف'});return}
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=o.filename;document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},4000)}
 
 var CFG=window.SYNC_CONFIG||{},SYNC=!!(CFG.url&&CFG.key),SK='sb-session-v1',SES=null,DBO=null,POLL=CFG.poll||5000;
 try{if(localStorage.getItem('fuel-forceup')){localStorage.removeItem('fuel-forceup');window.__forceUp=1}}catch(e){}
 function ld(){try{return JSON.parse(localStorage.getItem(SK)||'null')}catch(e){return null}}
 function sv(x){try{if(x)localStorage.setItem(SK,JSON.stringify(x));else localStorage.removeItem(SK)}catch(e){}}
 async function tok(body,grant){var r=await fetch(CFG.url+'/auth/v1/token?grant_type='+grant,{method:'POST',headers:{apikey:CFG.key,'Content-Type':'application/json'},body:JSON.stringify(body)});
  var j=await r.json();if(!r.ok||!j.access_token)throw new Error(j.error_description||j.msg||'فشل الدخول');
  return {at:j.access_token,rt:j.refresh_token,exp:Date.now()+(j.expires_in||3600)*1000}}
 async function bearer(){if(!SES)throw new Error('no session');
  if(SES.exp-Date.now()<90000){try{SES=await tok({refresh_token:SES.rt},'refresh_token');sv(SES)}catch(e){if(Date.now()>=SES.exp){SES=null;sv(null);throw new Error('expired')}}}
  return SES.at}
 async function rest(path,opt){opt=opt||{};var t=await bearer();opt.headers=Object.assign({apikey:CFG.key,Authorization:'Bearer '+t,'Content-Type':'application/json'},opt.headers||{});
  var r=await fetch(CFG.url+'/rest/v1/'+path,opt);if(!r.ok){var e=new Error('http '+r.status);e.code=r.status;throw e}
  return r.status==204||opt.method=='DELETE'||(opt.headers.Prefer||'').indexOf('minimal')>-1?null:r.json()}
 function loginUI(){return new Promise(function(res){
  var o=document.createElement('div');o.style.cssText='position:fixed;inset:0;z-index:200;background:#0f2540;display:flex;align-items:center;justify-content:center;padding:16px;font-family:Cairo,Tahoma,sans-serif;direction:rtl';
  o.innerHTML='<div style="background:#fff;color:#142235;border-radius:14px;padding:24px;width:100%;max-width:380px;display:flex;flex-direction:column;gap:12px"><h2 style="margin:0">شركة الرماح للبترول</h2><div style="color:#5d6b7c;font-size:14px">سجّل الدخول لمزامنة البيانات بين الأجهزة</div><input id="sbE" type="email" placeholder="البريد الإلكتروني" style="padding:10px;font:inherit;border:1px solid #ccd;border-radius:8px"><input id="sbP" type="password" placeholder="كلمة المرور" style="padding:10px;font:inherit;border:1px solid #ccd;border-radius:8px"><div id="sbM" style="color:#b42f27;font-size:13px;min-height:16px"></div><button id="sbB" style="padding:11px;font:inherit;font-weight:700;border:0;border-radius:8px;background:#14304a;color:#fff;cursor:pointer">دخول</button><button id="sbS" style="padding:8px;font:inherit;border:0;background:none;color:#5d6b7c;cursor:pointer">متابعة بدون مزامنة</button></div>';
  document.body.appendChild(o);var E=o.querySelector('#sbE'),P=o.querySelector('#sbP'),M=o.querySelector('#sbM'),B=o.querySelector('#sbB');
  async function go(){M.textContent='';B.disabled=true;try{SES=await tok({email:E.value.trim(),password:P.value},'password');sv(SES);o.remove();res(true)}catch(e){M.textContent='تعذر الدخول: '+(e.message||'تحقق من البيانات والاتصال');B.disabled=false}}
  B.onclick=go;P.onkeydown=function(ev){if(ev.key=='Enter')go()};o.querySelector('#sbS').onclick=function(){o.remove();res(false)}})}
 function mkDoc(id){return {data:function(){return null},set:function(d){return rest('kv?on_conflict=id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify([{id:id,data:d}])})},
  delete:function(){return rest('kv?id=eq.'+encodeURIComponent(id),{method:'DELETE'})}}}
 function snap(rows){var docs=rows.map(function(r){return {data:function(){return r.data}}});return {docs:docs,empty:!docs.length,metadata:{fromCache:false,hasPendingWrites:false}}}
 function mkDb(){return {collection:function(){return {doc:mkDoc,onSnapshot:function(cb,ecb){var stop=false,first=true;
  async function tick(){if(stop)return;if(!first&&document.visibilityState=='hidden')return;try{var rows=await rest('kv?select=id,data&limit=1000');first=false;cb(snap(rows))}catch(e){if(first){stop=true;ecb&&ecb(e)}}}
  tick();var iv=setInterval(function(){if(stop)clearInterval(iv);else tick()},POLL);document.addEventListener('visibilitychange',function(){if(document.visibilityState=='visible')tick()});
  return function(){stop=true}}}}}}
 window.claude={use:async function(n){
  if(n=='downloads')return {save:save};
  if(n=='db'){if(!SYNC)return null;if(DBO)return DBO;SES=ld();var ok=false;
   if(SES){try{await bearer();ok=true}catch(e){SES=null}}
   if(!ok)ok=await loginUI();if(!ok)return null;DBO=mkDb();return DBO}
  return null}};
 window.syncLogout=function(){sv(null);location.reload()};
 /* نسخة احتياطية */
 var KEYS=['fuel-mvp-v2','fuel-auth-v1'];
 window.backupData=async function(){var o={};KEYS.forEach(function(k){try{o[k]=localStorage.getItem(k)}catch(e){}});
  await save({filename:'نسخة-احتياطية-الرماح-'+new Date().toISOString().slice(0,10)+'.json',data:new Blob([JSON.stringify(o)],{type:'application/json'})})};
 window.restoreData=function(){var i=document.createElement('input');i.type='file';i.accept='.json,application/json';
  i.onchange=function(){var f=i.files[0];if(!f)return;var r=new FileReader();r.onload=function(){try{var o=JSON.parse(r.result);if(!o['fuel-mvp-v2'])throw 0;
   KEYS.forEach(function(k){if(o[k]!=null)localStorage.setItem(k,o[k])});if(SYNC)localStorage.setItem('fuel-forceup','1');location.reload()}catch(e){alert('الملف غير صالح')}};r.readAsText(f)};i.click()};
 window.addEventListener('DOMContentLoaded',function(){var d=document.createElement('div');
  d.id='bkbar';d.style.cssText='position:fixed;left:8px;bottom:8px;z-index:50;display:flex;gap:6px;font:12px Cairo,Tahoma,sans-serif';
  d.innerHTML='<button onclick="backupData()" style="padding:6px 10px;border-radius:8px;border:1px solid #888;background:#fff;cursor:pointer">نسخة احتياطية</button><button onclick="restoreData()" style="padding:6px 10px;border-radius:8px;border:1px solid #888;background:#fff;cursor:pointer">استرجاع</button>';
  document.body.appendChild(d)});
})();
