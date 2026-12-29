'use strict';
const $=s=>document.querySelector(s),fields=['author','category','title','subtitle','body','caption','color'];
let imageData='',articles=[],demo=true,mode='write',editorId=crypto.randomUUID(),dirty=false,renderId=0;
const images=new Map();
$('#issueDate').value=new Date().toLocaleDateString('sv-SE');
function toast(message){$('#toast').textContent=message;$('#toast').classList.remove('hidden');clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('#toast').classList.add('hidden'),5000);}
function switchTab(next){mode=next;$('#writer').classList.toggle('hidden',next!=='write');$('#assembler').classList.toggle('hidden',next!=='assemble');$('#writeTab').classList.toggle('active',next==='write');$('#assembleTab').classList.toggle('active',next==='assemble');scheduleRender();}
$('#writeTab').onclick=()=>switchTab('write');$('#assembleTab').onclick=()=>switchTab('assemble');$('#helpBtn').onclick=()=>$('#help').showModal();$('#closeHelp').onclick=()=>$('#help').close();
function download(blob,name){const a=document.createElement('a'),url=URL.createObjectURL(blob);a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);}
function safeName(text){return String(text||'신문').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,60);}
function saveJson(data,name){download(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),safeName(name)+'.json');}
function readEditor(){return {...Object.fromEntries(fields.map(f=>[f,$('#'+f).value.trim()])),id:editorId,image:imageData};}
function validate(a){if(!a.title)throw Error('기사 제목을 입력하세요.');if(!a.body&&!a.image)throw Error('본문이나 디자인 이미지를 넣어 주세요.');}
function normalize(a,allowEmpty=false){if(!a||typeof a!=='object')throw Error('기사 파일 형식을 확인하세요.');const out={id:typeof a.id==='string'?a.id.slice(0,100):crypto.randomUUID()};for(const [f,n]of Object.entries({author:25,category:18,title:65,subtitle:100,body:1200,caption:100,color:7}))out[f]=String(a[f]||'').slice(0,n);out.color=/^#[a-f0-9]{6}$/i.test(out.color)?out.color:'#28594c';out.category=out.category||'자유 주제';out.image=String(a.image||'');if(out.image&&(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(out.image)||out.image.length>4500000))throw Error('이미지 형식이나 크기를 확인하세요.');if(!allowEmpty)validate(out);return out;}
const newsKey='press.draft.v2';
const restoreDraft=document.createElement('button');restoreDraft.type='button';restoreDraft.textContent='임시 기사 복구';
let draftTimer;
function saveDraft(){
 clearTimeout(draftTimer);draftTimer=null;
 try {
   const a=readEditor();
   if(a.body||a.title||a.image){
     sessionStorage.setItem(newsKey,JSON.stringify(a));
     restoreDraft.hidden=false;
   }else{
     sessionStorage.removeItem(newsKey);
     restoreDraft.hidden=true;
   }
 }catch{toast('브라우저에 임시 저장할 수 없습니다. 기사 파일로 저장하세요.')}
}
try{restoreDraft.hidden=!sessionStorage.getItem(newsKey)}catch{restoreDraft.hidden=true}
restoreDraft.onclick=async()=>{
 try{
   const saved=JSON.parse(sessionStorage.getItem(newsKey)||'null');
   if(!saved||!confirm('임시 기사로 입력칸을 바꿀까요? 모둠에 연결된 상태라면 복구한 기사도 공유될 수 있어요.'))return;
   const a=normalize(saved,true);
   await loadImage(a.image);
   fill({...a,id:editorId});markDirty();
   toast('임시 기사를 복구했어요. 제목과 사진을 확인하세요.');
 }catch{toast('임시 기사를 읽지 못했습니다. 저장한 기사 파일을 열어 주세요.')}
};
window.addEventListener('pagehide',()=>{if(draftTimer)saveDraft()});
$('#exportArticle').after(restoreDraft);
window.addEventListener('offline',()=>{saveDraft();toast('연결이 끊겼습니다. 기사 파일로 저장한 뒤 다시 연결하세요.')});
function markDirty(){clearTimeout(draftTimer);draftTimer=setTimeout(saveDraft,400);dirty=true;$('#counter').textContent=$('#body').value.length+' / 1,200자';scheduleRender();if(typeof queueOwnUpdate==='function')queueOwnUpdate();}
fields.forEach(f=>$('#'+f).addEventListener('input',markDirty));
['paperTitle','groupName','issueDate','density'].forEach(id=>$('#'+id).addEventListener('input',()=>{dirty=true;scheduleRender();}));
function scheduleRender(){clearTimeout(window.renderTimer);window.renderTimer=setTimeout(()=>render().catch(e=>toast(e.message)),200);}
async function loadImage(src){if(!src)return null;if(images.has(src))return images.get(src);const img=new Image();img.src=src;await img.decode();if(!img.width||!img.height)throw Error('이미지를 읽지 못했습니다.');images.set(src,img);return img;}
async function readImage(file){if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('20MB 이하 PNG/JPG/WebP 이미지를 선택하세요.');const url=URL.createObjectURL(file);try{const img=new Image();img.src=url;await img.decode();if(img.width*img.height>100000000)throw Error('이미지 해상도를 줄여 주세요.');const c=document.createElement('canvas'),r=Math.min(1,2400/Math.max(img.width,img.height));c.width=Math.round(img.width*r);c.height=Math.round(img.height*r);const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);let data=c.toDataURL('image/jpeg',.9);if(data.length>4500000)data=c.toDataURL('image/jpeg',.65);if(data.length>4500000)throw Error('이미지 파일을 더 작게 저장해 주세요.');await loadImage(data);return data;}finally{URL.revokeObjectURL(url);}}
function showImage(){$('#imagePreview').src=imageData;$('#imageWrap').classList.toggle('hidden',!imageData);}
$('#imageInput').onchange=async e=>{try{if(e.target.files[0]){imageData=await readImage(e.target.files[0]);showImage();markDirty();}}catch(e){toast(e.message);}finally{e.target.value='';}};
$('#removeImage').onclick=()=>{imageData='';showImage();markDirty();};
$('#exportArticle').onclick=()=>{try{const a=readEditor();validate(a);saveJson({format:'classroom-press-article',version:1,article:a},a.author+'-'+a.title+'-기사');toast('기사 파일을 저장했습니다. 조장에게 전달해 주세요.');}catch(e){toast(e.message);}};
async function png(canvas,name,scale=1){if(scale===2){const high=document.createElement('canvas');high.width=canvas.width*2;high.height=canvas.height*2;const ctx=high.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(canvas,0,0,high.width,high.height);canvas=high;}
const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('이미지 저장에 실패했습니다.');download(blob,safeName(name)+'.png');}
function articleCanvas(a){const c=document.createElement('canvas');PressEngine.article(c,a,images.get(a.image));return c;}
$('#articlePng').onclick=async()=>{try{const a=readEditor();validate(a);await loadImage(a.image);await png(articleCanvas(a),a.author+'-'+a.title);toast('내 기사 PNG 이미지를 저장했습니다.');}catch(e){toast(e.message);}};
function fill(a){editorId=a.id;for(const f of fields)$('#'+f).value=a[f]||'';imageData=a.image||'';showImage();$('#counter').textContent=$('#body').value.length+' / 1,200자';scheduleRender();}
$('#loadArticleBtn').onclick=()=>$('#articleLoad').click();
async function readJson(file){if(file.size>35*1024*1024)throw Error('35MB 이하 JSON 파일을 선택하세요.');try{return JSON.parse(await file.text());}catch{throw Error('올바른 JSON 파일을 선택하세요.');}}
$('#articleLoad').onchange=async e=>{try{if(!e.target.files[0])return;const j=await readJson(e.target.files[0]);if(j.format!=='classroom-press-article')throw Error('개인 기사 파일을 선택하세요.');const a=normalize(j.article);await loadImage(a.image);if(dirty&&!confirm('현재 작성 내용을 불러온 기사로 바꿀까요?'))return;fill(a);dirty=true;toast('기사 파일을 불러왔습니다.');}catch(e){toast(e.message);}finally{e.target.value='';}};
function ensureReal(){if(demo){articles=[];demo=false;}}
$('#addMine').onclick=async()=>{try{if(typeof liveButtonPublish==='function'&&liveButtonPublish())return;const a=normalize(readEditor());await loadImage(a.image);const old=demo?-1:articles.findIndex(x=>x.id===a.id);if(old<0&&!demo&&articles.length>=6)throw Error('원본 기사는 최대 6개입니다.');ensureReal();if(old>=0)articles[old]=a;else articles.push(a);dirty=true;switchTab('assemble');toast(old>=0?'내 기사를 수정해 반영했습니다.':'내 기사를 모둠 지면에 추가했습니다.');}catch(e){toast(e.message);}};
$('#importBtn').onclick=()=>$('#importFiles').click();
$('#importFiles').onchange=async e=>{const files=[...e.target.files];if(!files.length)return;const incoming=[];const failed=[];
for(const f of files){try{let a;if(/\.json$/i.test(f.name)){const j=await readJson(f);if(j.format!=='classroom-press-article')throw Error('개인 기사 JSON이 아닙니다.');a=normalize(j.article);}else a=normalize({id:crypto.randomUUID(),title:f.name.replace(/\.[^.]+$/,''),author:'',category:'디자인 기사',body:'',image:await readImage(f),color:'#28594c'});await loadImage(a.image);incoming.push(a);}catch(err){failed.push(f.name+': '+err.message);}}
if(incoming.length){let next=demo?[]:articles.slice();for(const a of incoming){const idx=next.findIndex(x=>x.id===a.id);if(idx>=0&&typeof liveMayEdit==='function'&&!liveMayEdit(a.id)){failed.push(a.title+': 현재 배정된 기자가 직접 수정해야 합니다.');continue;}if(idx>=0)next[idx]=a;else if(next.length<6)next.push(a);else failed.push(a.title+': 6개 제한으로 제외했습니다.');}articles=next;demo=false;dirty=true;if(typeof hostCommit==='function')hostCommit();scheduleRender();}
if(failed.length)alert('다음 파일을 불러오지 못했습니다.\n'+failed.join('\n'));else toast(incoming.length+'개 기사 파일을 모았습니다.');e.target.value='';};
function renderList(){const list=$('#articleList');list.replaceChildren();$('#articleCount').textContent=articles.length+' / 6';articles.forEach((a,i)=>{const item=document.createElement('div');item.className='article-item';const n=document.createElement('span');n.className='number';n.textContent=i+1;const meta=document.createElement('div');meta.className='meta';const title=document.createElement('strong');title.textContent=a.title;const author=document.createElement('small');author.textContent=(a.author||'디자인 기사')+' · '+a.category;meta.append(title,author);const actions=document.createElement('div');actions.className='actions';
for(const [text,label,fn,disabled]of[['위','위로 이동',()=>{[articles[i-1],articles[i]]=[articles[i],articles[i-1]];},i===0||(typeof liveMayOrder==='function'&&!liveMayOrder())],['아래','아래로 이동',()=>{[articles[i+1],articles[i]]=[articles[i],articles[i+1]];},i===articles.length-1||(typeof liveMayOrder==='function'&&!liveMayOrder())],['수정','기사 수정',()=>{fill(a);switchTab('write');},typeof liveMayEdit==='function'&&!liveMayEdit(a.id)],['삭제','기사 삭제',()=>{articles.splice(i,1);},typeof liveMayDelete==='function'&&!liveMayDelete(a.id)]]){const b=document.createElement('button');b.textContent=text;b.setAttribute('aria-label',label+': '+a.title);b.disabled=disabled;b.onclick=()=>{if(demo&&text==='삭제'){articles.splice(i,1);}else fn();dirty=true;if(text!=='수정'&&typeof hostCommit==='function')hostCommit();scheduleRender();};actions.append(b);}item.append(n,meta,actions);list.append(item);});if(!articles.length){const p=document.createElement('p');p.className='hint';p.textContent='아직 모은 기사가 없습니다.';list.append(p);}}
function options(page){return {title:$('#paperTitle').value.trim()||'우리들의 신문',group:$('#groupName').value.trim()||'우리 모둠',date:$('#issueDate').value||'',perPage:Number($('#density').value),page};}
async function render(){const id=++renderId;await document.fonts.ready;const live=typeof liveActivated==='function'&&liveActivated();const personal=!live&&mode==='write'&&($('#title').value.trim()||$('#body').value.trim()||imageData);const source=personal?[readEditor()]:articles.slice();await Promise.all(source.map(a=>loadImage(a.image)));if(id!==renderId)return;$('#pages').replaceChildren();$('#empty').classList.toggle('hidden',source.length>0);$('#previewTitle').textContent=personal?'내 기사 미리보기':'신문 지면 미리보기';$('#previewNote').textContent=live?'실시간 모둠 신문 · 각자 자신의 기사를 수정하면 이 지면이 함께 갱신됩니다.':personal?'글과 이미지를 수정하면 미리보기가 바뀝니다. 저장한 기사 파일을 조장에게 전달하세요.':demo?'예시 신문입니다. 파일을 불러오거나 새 신문을 시작하면 예시 기사는 교체됩니다.':'현재 탭에서 편집 중입니다. 작업 파일을 저장하면 다른 기기에서도 이어갈 수 있습니다.';renderList();
if(personal){appendPage(articleCanvas(source[0]),1,null,true);return;}
let queue=source,page=1;while(queue.length){if(page>40)throw Error('기사가 너무 깁니다. 본문을 나누거나 4꼭지 배치를 선택하세요.');const c=document.createElement('canvas'),before=queue;const result=PressEngine.newspaper(c,queue,options(page),images);queue=result.remaining;appendPage(c,page,{items:before,options:options(page)});page++;}}
function appendPage(canvas,number,record,personal=false){const shell=document.createElement('div');shell.className='page-shell';const actions=document.createElement('div');actions.className='page-actions';const label=document.createElement('span');label.textContent=personal?'내 기사 이미지':number+'면 · A3 비율';const right=document.createElement('div');const resolution=document.createElement('select');resolution.setAttribute('aria-label',number+'면 이미지 해상도');for(const [v,t]of[['1','150dpi · 일반 출력'],['2','300dpi · 고해상도']]){const o=document.createElement('option');o.value=v;o.textContent=t;resolution.append(o);}if(personal)resolution.classList.add('hidden');const button=document.createElement('button');button.className='primary';button.textContent='PNG 저장';button.onclick=async()=>{button.disabled=true;button.textContent='이미지 만드는 중…';try{let out=canvas;if(record&&resolution.value==='2')out=highResolution(record);
await png(out,(personal?$('#title').value:record.options.title+'-'+number+'면')+(resolution.value==='2'&&!personal?'-300dpi':''));toast('PNG 이미지를 저장했습니다.');}catch(e){toast(e.message);}finally{button.disabled=false;button.textContent='PNG 저장';}};right.append(resolution,button);actions.append(label,right);shell.append(canvas,actions);$('#pages').append(shell);}
function highResolution(record){const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');canvas.width=3508;canvas.height=4960;const proxy={get width(){return 1754;},set width(v){},get height(){return 2480;},set height(v){},getContext(){ctx.setTransform(2,0,0,2,0,0);return ctx;}};PressEngine.newspaper(proxy,record.items,record.options,images);return canvas;}
$('#backupBtn').onclick=()=>{saveJson({format:'classroom-press-newspaper',version:1,settings:options(1),articles},($('#paperTitle').value||'신문')+'-작업파일');toast('신문 작업을 저장했습니다.');};$('#restoreBtn').onclick=()=>$('#restoreInput').click();
$('#restoreInput').onchange=async e=>{try{if(!e.target.files[0])return;const j=await readJson(e.target.files[0]);if(j.format!=='classroom-press-newspaper'||!Array.isArray(j.articles)||j.articles.length>6)throw Error('신문 작업 파일을 확인하세요.');const next=j.articles.map(a=>normalize(a,true));await Promise.all(next.map(a=>loadImage(a.image)));if(dirty&&!confirm('현재 모둠 지면을 작업 파일로 바꿀까요?'))return;articles=next;demo=false;const s=j.settings||{};$('#paperTitle').value=String(s.title||'우리들의 신문').slice(0,35);$('#groupName').value=String(s.group||'우리 모둠').slice(0,30);if(/^\d{4}-\d{2}-\d{2}$/.test(s.date||''))$('#issueDate').value=s.date;$('#density').value=s.perPage===6?'6':'4';dirty=true;switchTab('assemble');toast('신문 작업을 불러왔습니다.');}catch(e){toast(e.message);}finally{e.target.value='';}};
$('#clearBtn').onclick=()=>{if(articles.length&&!confirm('현재 신문 목록을 비울까요? 저장하지 않은 기사 파일은 먼저 보관하세요.'))return;articles=[];demo=false;dirty=true;scheduleRender();};
$('#printBtn').onclick=()=>{if(!$('#pages canvas'))return toast('먼저 기사를 추가해 주세요.');window.print();};
function sample(){articles=[{id:'demo-1',author:'김하늘',category:'환경·과학',title:'작은 텃밭에서 시작된 커다란 변화',subtitle:'씨앗 한 알에서 배운 함께하는 마음',body:'학교 뒤편의 작은 빈터가 초록빛으로 물들었다. 지난달부터 우리 반 친구들이 가꾸기 시작한 텃밭 덕분이다. 모둠마다 상추와 방울토마토를 심고 돌아가며 물을 주었다.\n\n처음에는 물을 주는 일이 귀찮게 느껴지기도 했다. 하지만 흙을 뚫고 올라온 새싹을 발견한 날, 친구들의 마음도 달라졌다.\n\n“내가 돌본 씨앗이 정말 자라니까 신기했어요.” 작은 실천이 우리 학교를 조금씩 바꾸고 있다.',color:'#28594c',image:''},{id:'demo-2',author:'이서준',category:'인터뷰',title:'“좋아하는 책부터 펼쳐 보세요”',subtitle:'도서관 선생님을 만나다',body:'점심시간이면 책을 읽으러 온 친구들로 도서관이 북적인다. 우리는 선생님께 어린이들에게 추천하고 싶은 책을 물었다.\n\n선생님은 좋아하는 주제부터 읽어 보라고 하셨다. 책 속에서 정답을 찾기보다 새로운 질문을 발견하라는 말씀이 기억에 남았다.',color:'#aa8138',image:''},{id:'demo-3',author:'박지우',category:'문화·예술',title:'복도가 미술관이 되는 시간',subtitle:'친구들의 상상이 모인 작은 전시회',body:'우리 교실 앞 복도에 특별한 전시가 열렸다. ‘내가 꿈꾸는 학교’를 주제로 그린 작품들이 전시된 것이다.\n\n어떤 친구는 옥상 정원을, 어떤 친구는 누구나 쉬어 갈 수 있는 도서관을 그렸다. 우리는 서로의 그림을 보며 더 좋은 학교에 대해 이야기를 나눴다.',color:'#7c658c',image:''},{id:'demo-4',author:'정다은',category:'우리의 생각',title:'함께 정한 약속은 힘이 세다',subtitle:'우리 반 행복 마을 회의',body:'이번 주 학급회의에서는 모두가 행복한 교실을 만드는 방법을 이야기했다.\n\n친구의 말을 끝까지 듣기, 도움이 필요하면 먼저 묻기, 실수한 친구를 기다려 주기. 투표로 정한 세 가지 약속을 교실 앞에 붙였다.\n\n약속을 만드는 일보다 지키는 일이 더 중요하다. 다음 주에는 우리가 얼마나 잘 실천했는지 돌아보기로 했다.',color:'#9b6549',image:''}].map(a=>({...a,caption:''}));demo=true;$('#paperTitle').value='새싹 어린이 신문';$('#groupName').value='6학년 2반 · 초록 모둠';scheduleRender();}
$('#demoBtn').onclick=()=>{if(!demo&&articles.length&&!confirm('현재 목록을 예시 신문으로 바꿀까요? 작업을 먼저 저장해 주세요.'))return;sample();switchTab('assemble');};window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});sample();
