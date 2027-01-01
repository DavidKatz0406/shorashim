/* מסכי העץ. הנתונים מגיעים מ-Firebase אחרי כניסה */
window.startApp=function(CLOUD){

const T=window.TREE, $=s=>document.querySelector(s);
const el=(tag,attr={},...kids)=>{const e=document.createElement(tag);for(const[k,v]of Object.entries(attr)){k.startsWith('on')?e[k]=v:e.setAttribute(k,v)}e.append(...kids.filter(x=>x!=null&&x!==''));return e};
const units=new Map(T.units.map(u=>[u.n,u]));
const UP=new Map(),DOWN=new Map();T.links.forEach(l=>{(UP.get(l.c)||UP.set(l.c,[]).get(l.c)).push(l);(DOWN.get(l.p)||DOWN.set(l.p,[]).get(l.p)).push(l)});
const parents=n=>UP.get(n)||[], kids=n=>DOWN.get(n)||[];
/* צבע לפי שם המשפחה */
const COLORS=T.meta.colors;
const color=n=>{let best='#999',at=-1;for(const[k,c]of Object.entries(COLORS)){const i=n.lastIndexOf(k);if(i>at){at=i;best=c}}return best};
function card(n,link){const st=link&&link.st!=='slide'?' '+link.st:'';const b=el('button',{class:'u'+st,onclick:()=>go('person',n)},n);b.style.setProperty('--c',color(n));return b}
const MEMO=new Map();
function ancestry(n){ /* הדרך הארוכה ביותר מעלה */
  let r=MEMO.get(n); if(r)return r;
  let best=[];for(const l of parents(n)){const p=ancestry(l.p);if(p.length>best.length)best=p}
  r=[...best,n];MEMO.set(n,r);return r}
let view='person', cur=T.meta.me;
const TABS=[['person','משפחה קרובה'],['all','משפחות'],['books','קורות ומסמכים'],['checks','לבדיקת '+T.meta.editor+''],['about','על המחקר']];
function go(v,n){view=v;if(n)cur=n;location.hash=v+'/'+encodeURIComponent(cur);render();scrollTo(0,0)}
let editing=false;try{editing=sessionStorage.getItem('edit')==='1'}catch(e){}
$('#edit').onclick=()=>{editing=!editing;try{sessionStorage.setItem('edit',editing?'1':'0')}catch(e){}render()};
function render(){
  $('#edit').setAttribute('aria-pressed',editing);$('#edit').textContent=editing?'מצב עריכה פעיל – לסיום':'מצב עריכה';
  $('#nav').replaceChildren(...TABS.map(([v,t])=>el('button',{class:v===view?'on':'',onclick:()=>go(v)},t)));
  const m=$('#main');m.replaceChildren();({person,all,books,checks,about})[view](m)}
function person(m){
  const res=el('div',{class:'results'});
  const q=el('input',{type:'search',placeholder:'חיפוש לפי שם','aria-label':'חיפוש',oninput:()=>{const words=q.value.trim().split(/\s+/).filter(Boolean);res.replaceChildren(...(words.length?T.units.filter(u=>words.every(w=>u.n.includes(w))).slice(0,40).map(u=>card(u.n)):[]));if(words.length&&!res.children.length)res.append('לא נמצא')}});
  m.append(q,res);
  const up=parents(cur), down=kids(cur), u=units.get(cur);
  if(up.length){m.append(el('div',{class:'lbl'},'הורים'),el('div',{class:'row'},...up.map(l=>el('div',{class:'par'},card(l.p,l),l.note&&l.st==='slide'?el('div',{class:'src'},l.note):null))),el('div',{class:'arrow'},'↓'))}
  const f=el('div',{class:'focus'},el('h2',{},cur),el('div',{class:'src'},(u.d.length?'שנים: '+u.d.join(', ')+' · ':'')+(u.s.length?'בשקופיות: '+u.s.join(', '):'')+(u.src?(u.s.length?' · ':'')+'מקור: '+u.src:'')+' · '+T.meta.cardCredit));
  [...up,...down].filter(l=>l.note&&(l.st!=='slide'||l.ok)).forEach(l=>f.append(el('div',{},el('span',{class:'tag '+l.st},l.ok?'אושר':l.st==='doc'?'לפי המסמך':'לבדיקה'),' '+l.note)));
  if([...up,...down].some(l=>l.st==='geo'))f.append(el('div',{class:'src'},'מסגרת מקווקוות: הקשר נקרא לפי מיקום הקו בשקופית, וטעון אישור.'));
  m.append(f);
  if(down.length)m.append(el('div',{class:'arrow'},'↓'),el('div',{class:'lbl'},'ילדים ('+down.length+')'),el('div',{class:'row'},...down.map(l=>card(l.c,l))));
  const sib=[...new Set(up.flatMap(l=>kids(l.p).map(k=>k.c)))].filter(n=>n!==cur);
  if(sib.length)m.append(el('div',{class:'lbl'},'אחים ואחיות'),el('div',{class:'row'},...sib.map(n=>card(n))));
  if(up.length)m.append(rootsPanel(cur));
  for(const st of T.stories[cur]||[])m.append(el('div',{class:'panel'},el('h3',{},'מסיפורי המשפחה'),el('div',{class:'src'},st.src+', כלשונו'),...st.p.map(p=>el('p',{},p))));
  if(editing)m.append(fixPanel(cur));
  m.append(filesPanel(cur));
}
function rootsPanel(n){
  const branch=(name,d,link,seen)=>{
    const up=parents(name).filter(l=>!seen.has(l.p)), me=el('div',{class:'me'});
    if(up.length&&d===0)me.append(el('button',{class:'more',onclick:()=>go('person',name)},'▲ המשך העץ'));
    const c=card(name,link);if(name===n)c.classList.add('root');me.append(c);
    const br=el('div',{class:'br'});
    if(up.length&&d>0)br.append(el('div',{class:'ups'},...up.map(l=>branch(l.p,d-1,l,new Set([...seen,name])))));
    br.append(me);return br};
  const sc=el('div',{class:'scroll'},el('div',{class:'tree'},branch(n,innerWidth<520?2:3,null,new Set())));
  const box=el('div',{class:'panel'},el('h3',{},'הדרך לשורשים'),el('div',{class:'src'},'לחיצה על כרטיס פותחת אותו. "המשך העץ" מעלה לדורות הקודמים.'),sc);
  const path=ancestry(n);
  if(path.length>4){const t=el('div',{class:'trunk'});path.forEach((x,i)=>{if(i)t.append(el('div',{class:'stem'}));t.append(card(x,i?parents(x).find(l=>l.p===path[i-1]):null))});
    box.append(el('details',{},el('summary',{},'הגזע עד לאב הקדום ביותר – '+path.length+' דורות'),el('div',{class:'src'},'המסלול הארוך ביותר. מסגרת מקווקוות: הקשר לדור שמעל טרם אושר (אפור – לפי סידור או מיקום קו, אדום – לבדיקה).'),t))}
  /* מרכוז העץ במסך צר */
  requestAnimationFrame(()=>{const r=sc.querySelector('button.root');if(r){const a=r.getBoundingClientRect(),b=sc.getBoundingClientRect();sc.scrollLeft+=a.left+a.width/2-(b.left+b.width/2)}});
  return box}
const FAMS=T.meta.families;
const inFam=(n,f)=>new RegExp('(^|[\\s(\\-])[ולמ]?'+f+'($|[\\s)\\-,·])').test(n);
let fam='';
function all(m){
  const chips=el('div',{class:'choice'},...FAMS.map(f=>[f,T.units.filter(u=>inFam(u.n,f)).length]).filter(x=>x[1]>1).sort((a,b)=>b[1]-a[1]).map(([f,c])=>el('button',{'aria-pressed':String(f===fam),onclick:()=>{fam=f;render()}},f+' ('+c+')')));
  m.append(el('h2',{},'משפחות'),el('div',{class:'src'},'לפי שם המשפחה שמופיע בכרטיס. מי שמופיע ללא שם משפחה נמצא דרך החיפוש או הקשרים.'),chips);
  if(fam)m.append(el('div',{class:'row'},...T.units.filter(u=>inFam(u.n,fam)).sort((a,b)=>ancestry(a.n).length-ancestry(b.n).length).map(u=>card(u.n))))}
function books(m){
  const list=el('div',{}), q=el('input',{type:'search',placeholder:'חיפוש בקורות ובמסמכים','aria-label':'חיפוש בקורות',oninput:()=>show()});
  const show=()=>{const w=q.value.trim();list.replaceChildren(...T.books.filter(b=>!w||b.title.includes(w)||b.p.some(p=>p.includes(w))).map(b=>{
    const body=el('div',{}), d=el('details',{class:'panel'},el('summary',{},b.title+(b.doc?' (מסמך מלא)':'')),b.u?el('button',{class:'link',onclick:()=>go('person',b.u)},'לכרטיס: '+b.u):null,body);
    d.ontoggle=()=>{if(d.open&&!body.children.length)body.append(...b.p.map(p=>el('p',{},p)))};return d}))};
  const link=(n,kid)=>{const a=el('a',{href:'#',target:'_blank'},kid||n);a.onclick=async e=>{e.preventDefault();const im=/\.(jpe?g|png|gif|webp)$/i.test(n),w=im?open('','_blank'):null;try{const u=await fileUrl(n);if(w)w.location=u;else el('a',{href:u,download:n}).click()}catch(x){w&&w.close();alert('הקובץ לא זמין')}};return a};
  const pic=i=>{const img=el('img',{alt:i.t,loading:'lazy'});fileUrl(i.n).then(u=>img.src=u).catch(()=>img.replaceWith(i.t));return img};
  m.append(el('h2',{},'קורות ומסמכים'),q,list,
    el('div',{class:'panel'},el('h3',{},'תמונות ומפקדים'),el('div',{class:'gallery'},...T.images.map(i=>link(i.n,pic(i))))),
    el('div',{class:'panel'},el('h3',{},'כל קבצי המחקר'),el('div',{class:'src'},'הקבצים זמינים לבני משפחה מוזמנים בלבד.'),...T.files.map(f=>el('div',{},link(f.n),' · '+f.mb+' MB'))));
  show()}
const today=()=>new Date().toLocaleDateString('he-IL');
const fail=(msg,e)=>msg.textContent='השמירה נכשלה בדפדפן הזה: '+(e&&e.message||e);
const VERDICT={yes:'נכון כפי שמוצג',no:'לא נכון',later:'צריך לברר'};
function checks(m){
  m.append(el('h2',{},'נקודות להכרעת '+T.meta.editor+''),el('div',{class:'src'},editing?'בחרי תשובה לכל נקודה. אפשר להוסיף הסבר.':'עד שתכריע, הקשרים האלה מסומנים ואינם נחשבים ודאיים. להכרעה: הפעילו מצב עריכה.'));
  T.checks.forEach((c,i)=>{
    const id='check:'+c.id, box=el('div',{class:'panel'},el('div',{},(i+1)+'. '+c.t),el('p',{},el('button',{class:'link',onclick:()=>go('person',c.u)},'לכרטיס: '+c.u)));
    const msg=el('div',{class:'src','aria-live':'polite'}), note=el('textarea',{rows:'2',placeholder:'הסבר או תיקון (לא חובה)','aria-label':'הסבר'});
    let verdict='';
    const btns=Object.entries(VERDICT).map(([k,t])=>{const btn=el('button',{'aria-pressed':'false',onclick:()=>{verdict=k;mark();save()}},t);btn.dataset.k=k;return btn});
    const mark=()=>btns.forEach(x=>x.setAttribute('aria-pressed',x.dataset.k===verdict));
    const save=async()=>{if(!verdict){msg.textContent='בחרי קודם תשובה.';return}
      try{await put({id,u:'@check',about:c.t,verdict,note:note.value.trim(),at:today()});msg.textContent='נשמר: '+VERDICT[verdict]}catch(e){fail(msg,e)}};
    note.onchange=save;
    if(editing)box.append(el('div',{class:'choice'},...btns),note,msg);else box.append(msg);
    getOne(id).then(r=>r||(c.v?{verdict:c.v,note:''}:null)).then(r=>{if(r){verdict=r.verdict;note.value=r.note;mark();msg.textContent=(editing?'נשמר: ':'הכרעת '+T.meta.editor+': ')+VERDICT[r.verdict]+(!editing&&r.note?' – '+r.note:'')}}).catch(e=>fail(msg,e));
    m.append(box)});
  const many=(title,rows)=>el('details',{class:'panel'},el('summary',{},title+' ('+rows.length+')'),...rows);
  const jump=n=>el('button',{class:'link',onclick:()=>go('person',n)},n);
  m.append(many('קשרים שנקראו לפי מיקום הקו',T.links.filter(l=>l.st==='geo').map(l=>el('p',{},jump(l.p),' ← הורה של ← ',jump(l.c),' · שקופית '+l.s.join(', ')))),
    many('שמות זהים שלא אוחדו – אותו אדם?',T.dup.map(v=>el('p',{},...v.flatMap(n=>[jump(n),' | '])))));
  if(CLOUD.isEditor)m.append(pendingPanel());
  if(editing)m.append(exportPanel())}
const KINDS=['תיקון שם','הורים חסרים או שגויים','ילד חסר','קשר שגוי','אדם חסר','הערה אחרת'];
function fixPanel(n){
  const kind=el('select',{'aria-label':'סוג התיקון'},...KINDS.map(k=>el('option',{},k))), text=el('textarea',{rows:'3',placeholder:'מה צריך להיות?','aria-label':'פירוט התיקון'});
  const msg=el('div',{class:'src','aria-live':'polite'}), list=el('div',{});
  const load=async()=>{const rows=await all_('@fix');list.replaceChildren(...rows.filter(r=>r.about===n).map(r=>el('p',{},el('span',{class:'tag check'},r.kind),' '+r.note+' · '+r.at+' ',el('button',{class:'link',onclick:async()=>{if(confirm('להסיר את ההצעה?')){await del(r.id);load()}}},'הסרה'))))};
  const save=el('button',{class:'btn',onclick:async()=>{if(!text.value.trim()){msg.textContent='כתבי מה צריך לתקן.';return}
    try{await put({u:'@fix',about:n,kind:kind.value,note:text.value.trim(),at:today()});text.value='';msg.textContent='ההצעה נשמרה. העץ ישתנה אחרי ההטמעה.';load()}catch(e){fail(msg,e)}}},'שמירת תיקון');
  load().catch(e=>fail(msg,e));
  return el('div',{class:'panel noprint'},el('h3',{},'תיקון לכרטיס הזה'),list,el('p',{},kind),el('p',{},text),save,msg,el('p',{},el('button',{class:'link',onclick:()=>go('checks')},'לשליחת כל ההכרעות והתיקונים')))}
async function decisions(){
  const c=await all_('@check'), f=await all_('@fix');
  if(!c.length&&!f.length)return '';
  return ['הכרעות ותיקונים של '+T.meta.editor+' – '+today(),'',
    ...c.map(r=>'['+r.id+'] '+r.about+'\n   הכרעה: '+VERDICT[r.verdict]+(r.note?'\n   הסבר: '+r.note:'')),
    ...f.map(r=>'[תיקון] '+r.about+'\n   '+r.kind+': '+r.note)].join('\n')}
function exportPanel(){
  const out=el('textarea',{rows:'8',readonly:'',hidden:'','aria-label':'טקסט לשליחה'}), msg=el('div',{class:'src','aria-live':'polite'});
  const make=el('button',{class:'btn',onclick:async()=>{try{
    const t=await decisions(); if(!t){msg.textContent='עדיין אין הכרעות או תיקונים.';return}
    out.value=t;out.hidden=false;out.select();
    const url=URL.createObjectURL(new Blob(['\ufeff'+t],{type:'text/plain;charset=utf-8'}));
    const a=el('a',{href:url,download:'הכרעות-'+T.meta.editor+'.txt'},'הורדת הקובץ');
    msg.replaceChildren('סמני והעתיקי את הטקסט, או: ',a)}catch(e){fail(msg,e)}}},'הכנת הסיכום לשליחה');
  return el('div',{class:'panel noprint'},el('h3',{},'סיום'),el('p',{class:'src'},'שום דבר לא נשלח מעצמו. שלחי את הסיכום למי שמעדכן את העץ.'),make,msg,out)}
function about(m){
  m.append(el('div',{class:'panel'},el('h2',{},T.meta.aboutTitle),...T.meta.about.map(p=>el('p',{},p)),
    el('p',{},'מקרא: מסגרת מלאה – קו בשקופית. מסגרת מקווקוות אפורה – לפי סידור, מיקום קו או מסמך. מסגרת מקווקוות אדומה – טעון בדיקה.')))}
const {all_,getOne,put,del,filesPanel,fileUrl,pendingPanel}=CLOUD.store(el,go);
function fromHash(){const[v,n]=location.hash.slice(1).split('/');if(TABS.some(t=>t[0]===v))view=v;const d=n&&decodeURIComponent(n);if(d&&units.has(d))cur=d}
onhashchange=()=>{const a=view+cur;fromHash();if(view+cur!==a)render()}; /* ניווט אחורה בלבד */
$('#title').textContent=document.title=T.meta.title;$('#credit').textContent=T.meta.credit;$('#foot').textContent=T.meta.footer;
$('#edit').parentElement.hidden=!CLOUD.isEditor;if(!CLOUD.isEditor)editing=false;
fromHash();render();

};
