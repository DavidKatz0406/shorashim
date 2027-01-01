/* כניסה בהזמנה, טעינת הנתונים, שמירה ב-Firebase */
(function(){
const $=s=>document.querySelector(s);
const el=(tag,attr={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(attr)){k.startsWith('on')?e[k]=v:e.setAttribute(k,v)}e.append(...kids.filter(x=>x!=null&&x!==''));return e};
const gate=(msg,btns={})=>{$('#gate').hidden=false;$('#gatemsg').textContent=msg;$('#login').hidden=!btns.login;$('#logout').hidden=!btns.logout};
if(!window.FIREBASE_CONFIG||!FIREBASE_CONFIG.projectId){gate('האפליקציה עוד לא חוברה: חסרות הגדרות Firebase בקובץ config.js.');return}
firebase.initializeApp(FIREBASE_CONFIG);
const auth=firebase.auth(), db=firebase.firestore();
$('#login').onclick=()=>auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(e=>gate('הכניסה נכשלה: '+e.message,{login:1}));
$('#logout').onclick=()=>auth.signOut().then(()=>location.reload());
const CHUNK=250000, ROLES={owner:'מנהל',editor:'עורך',member:'בן משפחה'};
const TYPES=/^(image\/(jpeg|png|gif|webp|heic|heif)|application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\..+)$/;
let started=false;

/* קבצים נשמרים במסד עצמו, בחלקים: <מסמך>/parts/0,1,2… */
const PART=700000, MAXUP=5*1024*1024, urls={};
const safe=t=>TYPES.test(t)?t:'application/octet-stream';   /* לעולם לא להציג HTML או SVG שהועלה */
const typeOf=n=>({jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',gif:'image/gif',webp:'image/webp',pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'})[n.split('.').pop().toLowerCase()]||'application/octet-stream';
async function writeParts(ref,blob){
  const bytes=new Uint8Array(await blob.arrayBuffer());
  for(let i=0;i*PART<bytes.length;i++)await ref.collection('parts').doc(String(i)).set({b:firebase.firestore.Blob.fromUint8Array(bytes.subarray(i*PART,(i+1)*PART))})}
function readParts(ref,n,type){
  return urls[ref.path]||(urls[ref.path]=Promise.all([...Array(n).keys()].map(i=>ref.collection('parts').doc(String(i)).get()))
    .then(p=>URL.createObjectURL(new Blob(p.map(d=>d.data().b.toUint8Array()),{type:safe(type)})))
    .catch(e=>{delete urls[ref.path];throw e}))}
async function dropParts(ref,from,to){for(let i=from;i<to;i++)await ref.collection('parts').doc(String(i)).delete()}
/* תמונה גדולה מוקטנת לפני השמירה */
async function shrink(f){
  if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size<600000)return f;
  const img=await createImageBitmap(f), k=Math.min(1,1600/Math.max(img.width,img.height)), c=document.createElement('canvas');
  c.width=img.width*k;c.height=img.height*k;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);
  const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.85));
  return b&&b.size<f.size?new File([b],f.name.replace(/\.\w+$/,'')+'.jpg',{type:'image/jpeg'}):f}

auth.onAuthStateChanged(async user=>{
  if(!user){gate('הכניסה לבני המשפחה המוזמנים בלבד.',{login:1});return}
  const email=user.email.toLowerCase();
  let me;
  try{me=await db.collection('members').doc(email).get()}catch(e){me=null}
  if(!me||!me.exists){gate('הכתובת '+email+' לא הוזמנה. בקשו הזמנה ממנהל העץ.',{logout:1});return}
  const role=me.data().role;
  try{
    const meta=await db.collection('data').doc('meta').get();
    if(!meta.exists){if(role==='owner'){gate('עוד לא הועלו נתונים. העלו את tree.json למטה.',{logout:1});admin(email)}else gate('העץ עוד לא הועלה.',{logout:1});return}
    const {v,n}=meta.data();
    const parts=await Promise.all([...Array(n).keys()].map(i=>db.collection('data').doc(v+'_'+i).get()));
    window.TREE=JSON.parse(parts.map(p=>p.data().s).join(''));
  }catch(e){gate('טעינת העץ נכשלה: '+e.message,{logout:1});return}
  if(started)return;started=true;
  $('#gate').hidden=true;$('#app').hidden=false;
  startApp({email,role,isEditor:role==='owner'||role==='editor',store:(e,go)=>store(e,go,email,role)});
  if(role==='owner')admin(email);
});

function store(el,go,email,role){
  const isEditor=role==='owner'||role==='editor';
  const rows=q=>q.get().then(s=>s.docs.map(d=>({...d.data(),id:d.id})));
  const now=()=>firebase.firestore.FieldValue.serverTimestamp();
  const fileUrl=async n=>{const ref=db.collection('files').doc(n), d=await ref.get();return readParts(ref,d.data().n,typeOf(n))};
  const api={
    all_:u=>rows(db.collection(u==='@check'?'checks':'fixes')),
    getOne:id=>db.collection('checks').doc(id).get().then(d=>d.exists?d.data():null),
    put:row=>{const{id,u,...data}=row;return u==='@check'?db.collection('checks').doc(id).set({...data,by:email,ts:now()}):db.collection('fixes').add({...data,by:email,ts:now()})},
    del:id=>db.collection('fixes').doc(id).delete(),
    fileUrl
  };
  /* תוספות של בני המשפחה: ממתינות עד שעורך מאשר */
  function item(r,reload){
    const c=el('div',{class:'file'});
    const ref=db.collection('items').doc(r.id);
    if(r.n){const a=el('a',{download:r.name},r.name);c.append(a);
      readParts(ref,r.n,r.type).then(u=>{a.href=u;if(safe(r.type)===r.type&&r.type.startsWith('image/'))c.prepend(el('img',{src:u,alt:r.note||r.name}))}).catch(()=>a.textContent=r.name+' (לא זמין)')}
    c.append(el('div',{},r.note),el('div',{class:'src'},'הוסיף/ה: '+r.who));
    if(r.status!=='approved'){c.append(el('span',{class:'tag check'},'ממתין לאישור'));
      if(isEditor)c.append(el('br'),el('button',{class:'link',onclick:async()=>{await db.collection('items').doc(r.id).update({status:'approved'});reload()}},'אישור'))}
    if(isEditor||r.by===email)c.append(el('br'),el('button',{class:'link',onclick:async()=>{if(!confirm('להסיר את התוספת?'))return;await dropParts(ref,0,r.n);await ref.delete();reload()}},'הסרה'));
    return c}
  api.filesPanel=n=>{
    const list=el('div',{class:'files'}), msg=el('div',{class:'src','aria-live':'polite'});
    const who=el('input',{type:'text',placeholder:'השם שלך','aria-label':'השם שלך'}), note=el('textarea',{rows:'2',placeholder:'כמה מילים: מי בתמונה, מאיזו שנה, מאיפה המסמך','aria-label':'תיאור'});
    const file=el('input',{type:'file',accept:'image/*,.pdf,.doc,.docx','aria-label':'בחירת קובץ'});
    const col=db.collection('items');
    const load=async()=>{try{
      const base=col.where('u','==',n);
      const got=isEditor?await rows(base):[...await rows(base.where('status','==','approved')),...await rows(base.where('by','==',email))];
      list.replaceChildren(...[...new Map(got.map(r=>[r.id,r])).values()].map(r=>item(r,load)))}catch(e){msg.textContent='טעינת התוספות נכשלה: '+e.message}};
    const save=el('button',{class:'btn',onclick:async()=>{
      let f=file.files[0];
      if(!who.value.trim()||(!f&&!note.value.trim())){msg.textContent='חסר: שם, ולפחות קובץ או טקסט.';return}
      if(f&&!TYPES.test(f.type)){msg.textContent='אפשר להעלות תמונה, PDF או Word.';return}
      save.disabled=true;msg.textContent='מעלה…';
      const ref=col.doc();
      try{
        if(f)f=await shrink(f);
        if(f&&f.size>MAXUP)throw Error('הקובץ גדול מ-5MB');
        await ref.set({u:n,who:who.value.trim(),note:note.value.trim(),name:f?f.name:'',type:f?f.type:'',n:f?Math.ceil(f.size/PART):0,by:email,status:'pending',ts:now()});
        if(f)try{await writeParts(ref,f)}catch(e){await dropParts(ref,0,Math.ceil(f.size/PART)).catch(()=>{});await ref.delete();throw e}
        file.value='';note.value='';msg.textContent='נשמר. ממתין לאישור.';load()
      }catch(e){msg.textContent='ההעלאה נכשלה: '+e.message}
      save.disabled=false}},'הוספה');
    load();
    return el('div',{class:'panel noprint'},el('h3',{},'תמונות, מסמכים וזיכרונות'),el('div',{class:'src'},'תוספת חדשה נראית לך ולעורכים בלבד, עד לאישור.'),list,el('p',{},who),el('p',{},note),el('p',{},file),save,msg)};
  api.pendingPanel=()=>{
    const box=el('div',{});
    const load=()=>rows(db.collection('items').where('status','==','pending')).then(r=>box.replaceChildren(el('h3',{},'תוספות שממתינות לאישור ('+r.length+')'),...r.map(x=>el('div',{},el('button',{class:'link',onclick:()=>go('person',x.u)},x.u),item(x,load))))).catch(e=>box.textContent=e.message);
    load();return el('div',{class:'panel'},box)};
  return api}

/* מסך מנהל: הזמנות והעלאת הנתונים */
function admin(me){
  const a=$('#admin');a.hidden=false;
  const msg=el('div',{class:'src','aria-live':'polite'}), list=el('div',{});
  const mail=el('input',{type:'text',placeholder:'כתובת Gmail להזמנה','aria-label':'כתובת להזמנה'});
  const role=el('select',{'aria-label':'הרשאה'},...['member','editor','owner'].map(k=>el('option',{value:k},ROLES[k])));
  const load=()=>db.collection('members').get().then(s=>list.replaceChildren(...s.docs.map(d=>el('p',{},d.id+' · '+ROLES[d.data().role]+' ',d.id===me?null:el('button',{class:'link',onclick:async()=>{if(confirm('להסיר את '+d.id+'?')){await d.ref.delete();load()}}},'הסרה')))));
  const run=async(what,f)=>{msg.textContent=what+'…';try{await f();msg.textContent=what+' – הושלם.'}catch(e){msg.textContent=what+' נכשל: '+e.message}};
  const invite=el('button',{class:'btn',onclick:()=>run('הזמנה',async()=>{const m=mail.value.trim().toLowerCase();if(!/^\S+@\S+\.\S+$/.test(m))throw Error('כתובת לא תקינה');await db.collection('members').doc(m).set({role:role.value});mail.value='';await load()})},'הזמנה');
  const tree=el('input',{type:'file',accept:'.json','aria-label':'קובץ הנתונים'});
  tree.onchange=()=>run('העלאת העץ',async()=>{
    const s=await tree.files[0].text(), parsed=JSON.parse(s);
    if(!parsed.units||!parsed.meta)throw Error('זה לא קובץ tree.json');
    const v='v'+Date.now(), n=Math.ceil(s.length/CHUNK), meta=db.collection('data').doc('meta'), old=await meta.get();
    for(let i=0;i<n;i++)await db.collection('data').doc(v+'_'+i).set({s:s.slice(i*CHUNK,(i+1)*CHUNK)});
    await meta.set({v,n});  /* רק כשכל החלקים עלו */
    if(old.exists)for(let i=0;i<old.data().n;i++)await db.collection('data').doc(old.data().v+'_'+i).delete();
    setTimeout(()=>location.reload(),800)});
  const files=el('input',{type:'file',multiple:'','aria-label':'קבצי הארכיון'});
  files.onchange=()=>run('העלאת קבצים',async()=>{for(const f of files.files){msg.textContent='מעלה: '+f.name;const ref=db.collection('files').doc(f.name), old=await ref.get(), n=Math.ceil(f.size/PART);
    await writeParts(ref,f);await ref.set({n,size:f.size});delete urls[ref.path];
    if(old.exists)await dropParts(ref,n,old.data().n)}});
  a.replaceChildren(el('details',{class:'panel'},el('summary',{},'ניהול (למנהל בלבד)'),el('h3',{},'מוזמנים'),list,el('p',{},mail),el('p',{},role),invite,
    el('h3',{},'העלאת נתוני העץ (tree.json)'),tree,el('h3',{},'העלאת קבצי הארכיון'),files,msg));
  load()}
})();
