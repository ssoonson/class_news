'use strict';
const Live={role:null,ready:false,peer:null,room:null,ownId:null,key:crypto.randomUUID(),model:null,connections:new Map(),hostConn:null,peers:[],rev:-1,seq:0,acked:0,lastSent:null,pending:false,suppress:false,timer:null,retry:null,connectTimer:null,libraryPromise:null};
try{Live.key=sessionStorage.getItem('press-session-key')||Live.key;sessionStorage.setItem('press-session-key',Live.key);}catch{}
const ROOM_FORMAT=/^press-[a-f0-9]{24}\.[a-f0-9]{32}$/;
function setLiveStatus(message,kind='idle'){$('#liveStatus').textContent=message;$('#liveStatus').dataset.kind=kind;}
function liveCode(){return Live.room?.code||'';}
async function loadPeerLibrary(){if(window.Peer)return; if(Live.libraryPromise)return Live.libraryPromise;Live.libraryPromise=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js';script.crossOrigin='anonymous';script.onload=()=>window.Peer?resolve():reject(Error('연결 라이브러리를 불러오지 못했습니다.'));script.onerror=()=>{script.remove();Live.libraryPromise=null;reject(Error('연결 라이브러리 접속이 차단되었습니다. 인터넷 연결을 확인하세요.'));};const timer=setTimeout(()=>{script.remove();Live.libraryPromise=null;reject(Error('연결 라이브러리를 불러오는 시간이 초과되었습니다. 다시 시도해 주세요.'));},15000);const onload=script.onload,onerror=script.onerror;script.onload=()=>{clearTimeout(timer);onload();};script.onerror=()=>{clearTimeout(timer);onerror();};document.head.append(script);});return Live.libraryPromise;}
function roomInput(value){let text=value.trim();try{if(/^https?:/.test(text))text=new URL(text).hash.slice(1);}catch{}text=text.replace(/^#?room=/,'');if(!ROOM_FORMAT.test(text))throw Error('초대 링크 또는 전체 참여 코드를 확인하세요.');const [host,secret]=text.split('.');return {host,secret,code:text};}
function cleanDraft(a,id){return PressRoom.cleanArticle(a,id);}
function activeSnapshot(){return {settings:options(1),articles:articles.map(a=>({...a}))};}
function applyRoom(snapshot,welcome=false){
 if(!snapshot||!Array.isArray(snapshot.articles)||snapshot.articles.length>6||!Array.isArray(snapshot.members)||snapshot.members.length>6||!Number.isSafeInteger(snapshot.rev))throw Error('모둠 데이터 형식이 올바르지 않습니다.');
 if(!welcome&&snapshot.rev<Live.rev)return;const next=snapshot.articles.map(a=>cleanDraft(a,a.id));if(new Set(next.map(a=>a.id)).size!==next.length)throw Error('중복 기사 데이터입니다.');
 Live.rev=snapshot.rev;Live.peers=snapshot.members;Live.suppress=true;articles=next;demo=false;const s=PressRoom.cleanSettings(snapshot.settings);$('#paperTitle').value=s.title;$('#groupName').value=s.group;$('#issueDate').value=s.date;$('#density').value=String(s.perPage);
 if(welcome){const a=articles.find(x=>x.id===Live.ownId);if(a&&!Live.pending){fill(a);Live.lastSent={...a};}editorId=Live.ownId;}
 Live.suppress=false;dirty=true;syncLiveUI();scheduleRender();
}
function send(conn,message){if(!conn?.open)return false;try{conn.send(message);return true;}catch{ return false;}}
function broadcast(message){for(const {conn}of Live.connections.values())send(conn,message);}
function hostSnapshot(){const snapshot=Live.model.snapshot();applyRoom(snapshot);broadcast({type:'state',snapshot});}
function membersBroadcast(){const snapshot=Live.model.snapshot();Live.peers=snapshot.members;syncLiveUI();broadcast({type:'roster',members:snapshot.members});}
function acceptConnection(conn){if(Live.role!=='host'){conn.close();return;}let key=null;let count=0,lastWindow=Date.now();const helloTimer=setTimeout(()=>{if(!key)conn.close();},15000);
 conn.on('data',message=>{try{if(!message||typeof message!=='object')return;
 if(!key){if(message.type!=='hello'||message.secret!==Live.room.secret)throw Error('참여 코드가 일치하지 않습니다.');const existing=Live.connections.get(message.key);const m=Live.model.join(message.key,message.name);key=message.key;clearTimeout(helloTimer);Live.connections.set(key,{conn});if(existing&&existing.conn!==conn)existing.conn.close();send(conn,{type:'welcome',ownId:m.id,seq:m.seq,snapshot:Live.model.snapshot()});hostSnapshot();return;}
 if(Live.connections.get(key)?.conn!==conn)return;
 if(message.type==='ping'){send(conn,{type:'pong'});return;}
 if(Date.now()-lastWindow>1000){count=0;lastWindow=Date.now();}if(++count>15)throw Error('전송이 너무 잦습니다. 잠시 후 다시 입력하세요.');
 if(message.type==='patch'){if(!message.delta||JSON.stringify(message.delta).length>4520000)throw Error('기사 데이터가 너무 큽니다.');const a=Live.model.patch(key,message.delta,message.seq);if(a){applyRoom(Live.model.snapshot());broadcast({type:'article',rev:Live.model.rev,id:a.id,delta:message.delta,members:Live.model.snapshot().members});}send(conn,{type:'ack',seq:message.seq});}
 }catch(e){send(conn,{type:'error',message:e.message});if(!key){clearTimeout(helloTimer);setTimeout(()=>conn.close(),300);}}});
 conn.on('close',()=>{clearTimeout(helloTimer);if(key&&Live.connections.get(key)?.conn===conn){Live.connections.delete(key);Live.model?.disconnect(key);if(Live.role==='host')membersBroadcast();}});conn.on('error',()=>conn.close());
}
function peerErrors(peer){peer.on('error',e=>{const text=e.type==='peer-unavailable'?'조장의 편집실을 찾지 못했습니다. 조장 탭과 참여 코드를 확인하세요.':'실시간 연결에 문제가 있습니다. 학교망의 WebRTC 제한 또는 인터넷 연결을 확인하세요.';setLiveStatus(text,'error');if(!Live.ready)toast(text);});peer.on('disconnected',()=>{if(Live.role==='host')setLiveStatus('새 참여자 연결이 끊겼습니다. 기존 모둠원과의 작업은 유지됩니다.','error');if(!peer.destroyed)setTimeout(()=>{if(peer.disconnected)try{peer.reconnect();}catch{}},2000);});}
async function startRoom(){if(Live.role)return;if(!window.isSecureContext)throw Error('실시간 모둠은 HTTPS로 배포한 GitHub Pages에서 열어 주세요.');setLiveStatus('실시간 연결을 준비하는 중…','connecting');await loadPeerLibrary();if(Live.role)return;
 const source=demo?[]:articles.slice(),draft=readEditor();if(draft.title||draft.body||draft.image){const clean=cleanDraft(draft,draft.id);const idx=source.findIndex(a=>a.id===clean.id);if(idx>=0)source[idx]=clean;else if(source.length<6)source.unshift(clean);}
 const id='press-'+crypto.randomUUID().replaceAll('-','').slice(0,24);const secret=crypto.randomUUID().replaceAll('-','');Live.room={host:id,secret,code:id+'.'+secret};Live.role='host';Live.ownId=editorId;Live.model=new PressRoom.RoomModel({hostKey:Live.key,ownId:editorId,articles:source,settings:options(1),makeId:()=>crypto.randomUUID()});Live.ownId=Live.model.own(Live.key);Live.seq=0;Live.rev=-1;Live.pending=false;Live.lastSent=null;const peer=new Peer(id,{secure:true,debug:0});Live.peer=peer;peerErrors(peer);peer.on('connection',acceptConnection);setLiveStatus('모둠 편집실을 여는 중…','connecting');
 Live.connectTimer=setTimeout(()=>{if(!Live.ready){setLiveStatus('연결 시간이 초과되었습니다. 다시 시도하거나 학교망 연결을 확인하세요.','error');stopRoom(false);}},25000);
 peer.on('open',()=>{if(Live.peer!==peer)return;clearTimeout(Live.connectTimer);Live.ready=true;applyRoom(Live.model.snapshot(),true);setLiveStatus('조장 연결됨 · 초대 링크를 모둠원에게 보내세요.','ok');$('#inviteCode').value=liveCode();syncLiveUI();if(Live.pending)queueOwnUpdate(true);toast('실시간 편집실을 열었습니다. 조장 탭을 계속 열어 두세요.');});syncLiveUI();
}
function connectHost(){if(Live.role!=='guest'||!Live.peer||Live.peer.destroyed)return;const peer=Live.peer;const old=Live.hostConn;if(old){Live.hostConn=null;old.close();}Live.ready=false;
 const conn=peer.connect(Live.room.host,{reliable:true,serialization:'binary'});Live.hostConn=conn;setLiveStatus('조장의 편집실에 연결하는 중…','connecting');
 clearTimeout(Live.connectTimer);Live.connectTimer=setTimeout(()=>{if(!Live.ready&&Live.hostConn===conn){setLiveStatus('조장에게 연결되지 않습니다. 조장 탭과 학교망을 확인하고 다시 연결하세요.','error');conn.close();}},25000);
 conn.on('open',()=>{if(Live.hostConn!==conn)return;send(conn,{type:'hello',secret:Live.room.secret,key:Live.key,name:$('#author').value||'모둠원'});});
 conn.on('data',message=>{if(Live.hostConn!==conn)return;try{
 if(message.type==='welcome'){clearTimeout(Live.connectTimer);Live.ownId=message.ownId;Live.seq=Math.max(Live.seq,message.seq||0);Live.acked=message.seq||0;Live.ready=true;Live.rev=-1;applyRoom(message.snapshot,true);setLiveStatus('모둠 연결됨 · 내 기사 변경이 자동으로 공유됩니다.','ok');if(Live.pending)queueOwnUpdate(true);}
 else if(message.type==='state'){applyRoom(message.snapshot);}
 else if(message.type==='article'){if(message.rev<Live.rev)return;const idx=articles.findIndex(x=>x.id===message.id);if(idx<0)throw Error('기사 동기화가 필요합니다. 다시 연결하세요.');const a=cleanDraft({...articles[idx],...message.delta},message.id);articles[idx]=a;Live.rev=message.rev;Live.peers=message.members||Live.peers;demo=false;dirty=true;syncLiveUI();scheduleRender();}
 else if(message.type==='roster'){Live.peers=message.members;syncLiveUI();}
 else if(message.type==='ack'){Live.acked=Math.max(Live.acked,message.seq);if(message.seq===Live.seq&&!Live.timer){Live.pending=false;setLiveStatus('모둠 연결됨 · 최신 입력까지 전송 완료','ok');}}
 else if(message.type==='pong'){Live.lastPong=Date.now();}
 else if(message.type==='ended'){toast('조장이 실시간 편집을 종료했습니다. 현재 신문은 파일로 저장할 수 있습니다.');stopRoom(false);}
 else if(message.type==='error'){toast(message.message);setLiveStatus(message.message,'error');}
 }catch(e){toast(e.message);}});
 conn.on('close',()=>{if(Live.hostConn!==conn||Live.role!=='guest')return;clearTimeout(Live.connectTimer);Live.ready=false;Live.pending=true;setLiveStatus('조장과 연결이 끊겼습니다. 입력은 남아 있습니다. 다시 연결해 주세요.','error');syncLiveUI();});conn.on('error',()=>{if(Live.hostConn===conn){Live.ready=false;setLiveStatus('조장 연결 오류 · 다시 연결을 눌러 주세요.','error');syncLiveUI();}});
}
async function joinRoom(value){if(Live.role)throw Error('현재 연결을 끝낸 뒤 다른 모둠에 참여하세요.');if(!window.isSecureContext)throw Error('HTTPS로 배포한 GitHub Pages에서 열어 주세요.');const room=roomInput(value);setLiveStatus('실시간 연결을 준비하는 중…','connecting');await loadPeerLibrary();if(Live.role)return;if(dirty&&!confirm('모둠에 참여하면 현재 편집실이 바뀝니다. 필요한 작업을 파일로 저장했나요?'))return;
 Live.role='guest';Live.room=room;Live.pending=false;Live.seq=0;Live.rev=-1;Live.lastSent=null;Live.peer=new Peer(undefined,{secure:true,debug:0});peerErrors(Live.peer);setLiveStatus('모둠 연결을 준비하는 중…','connecting');Live.peer.on('open',()=>{if(Live.role==='guest')connectHost();});syncLiveUI();$('#joinLiveDialog').close();
}
function stopRoom(announce=true){clearTimeout(Live.timer);clearTimeout(Live.connectTimer);clearInterval(Live.retry);if(Live.role==='host'&&announce&&Live.ready)flushOwnUpdate(true);if(Live.pending&&Live.ownId){try{const a=cleanDraft(readEditor(),Live.ownId),i=articles.findIndex(x=>x.id===Live.ownId);if(i>=0)articles[i]=a;}catch{}}if(Live.role==='host'&&announce)broadcast({type:'ended'});const peer=Live.peer;Live.role=null;Live.ready=false;Live.hostConn=null;Live.connections.clear();Live.model=null;Live.peer=null;Live.room=null;Live.peers=[];Live.pending=false;Live.lastSent=null;Live.ownId=null;peer?.destroy();setLiveStatus('실시간 연결 종료 · 현재 작업을 파일로 저장할 수 있어요.');syncLiveUI();scheduleRender();}
function queueOwnUpdate(force=false){if(!Live.role||Live.suppress)return;Live.pending=true;if(Live.timer&&!force)return;clearTimeout(Live.timer);Live.timer=setTimeout(()=>{Live.timer=null;try{flushOwnUpdate(force);}catch(e){toast(e.message);}},force?0:450);}
function flushOwnUpdate(force=false){if(!Live.role||!Live.ready)return;const a=cleanDraft(readEditor(),Live.ownId);const delta={};for(const key of [...fields,'image'])if(force||!Live.lastSent||a[key]!==Live.lastSent[key])delta[key]=a[key];if(!Object.keys(delta).length){Live.pending=Live.role==='guest'&&Live.acked<Live.seq;return;}
 if(Live.role==='host'){const updated=Live.model.patch(Live.key,delta,++Live.seq);if(updated){Live.lastSent={...a};Live.pending=false;applyRoom(Live.model.snapshot());broadcast({type:'article',rev:Live.model.rev,id:updated.id,delta,members:Live.model.snapshot().members});setLiveStatus('조장 연결됨 · 최신 입력까지 반영 완료','ok');}}
 else{if(send(Live.hostConn,{type:'patch',delta,seq:++Live.seq})){Live.lastSent={...a};setLiveStatus('모둠 연결됨 · 변경 내용 전송 중…','connecting');}}
}
function hostCommit(){if(Live.role!=='host'||Live.suppress||!Live.ready)return;try{Live.model.hostCommit(articles,options(1));hostSnapshot();}catch(e){toast(e.message);applyRoom(Live.model.snapshot());}}
function syncLiveUI(){const on=!!Live.role,guest=Live.role==='guest';$('#createLive').disabled=on;$('#joinLive').disabled=on;$('#leaveLive').classList.toggle('hidden',!on);$('#copyLive').classList.toggle('hidden',!on||!Live.ready);$('#reconnectLive').classList.toggle('hidden',!guest||Live.ready);$('#inviteWrap').classList.toggle('hidden',!on);$('#inviteCode').value=liveCode();$('#livePeople').replaceChildren();
 for(const m of Live.peers){const chip=document.createElement('span');chip.className='person'+(m.online?' online':'');chip.textContent=(m.name||'기자')+(m.host?' · 조장':'')+(m.online?'':' · 오프라인');$('#livePeople').append(chip);}
 for(const id of ['paperTitle','groupName','issueDate','density','importBtn','restoreBtn','clearBtn','demoBtn'])$('#'+id).disabled=guest||(on&&['restoreBtn','clearBtn','demoBtn'].includes(id));$('#loadArticleBtn').disabled=on;$('#addMine').textContent=on?'지금 모둠에 반영':'모둠 지면에 추가';
 $('#liveHint').textContent=on?'각자 배정된 기사 한 꼭지를 동시에 수정합니다. 전체 신문이 함께 갱신됩니다.':'조장이 방을 만들고 초대 링크를 공유하면 각자 한 꼭지를 동시에 편집할 수 있어요.';
}
function liveMayEdit(id){if(!Live.role)return true;if(Live.role==='guest')return id===Live.ownId;return id===Live.ownId;}
function liveMayDelete(id){if(!Live.role)return true;if(Live.role==='guest')return false;return Live.model.mayDelete(id);}
function liveMayOrder(){return Live.role!=='guest';}
function liveActivated(){return !!Live.role;}
function liveButtonPublish(){if(!Live.role)return false;queueOwnUpdate(true);switchTab('assemble');return true;}
['paperTitle','groupName','issueDate','density'].forEach(id=>$('#'+id).addEventListener('input',()=>{if(Live.role==='host')hostCommit();}));
$('#createLive').onclick=()=>startRoom().catch(e=>{toast(e.message);if(Live.role)stopRoom(false);});$('#joinLive').onclick=()=>$('#joinLiveDialog').showModal();$('#closeJoinLive').onclick=()=>$('#joinLiveDialog').close();$('#joinLiveForm').onsubmit=e=>{e.preventDefault();joinRoom($('#joinLiveCode').value).catch(e=>{toast(e.message);if(Live.role&&!Live.ready)stopRoom(false);});};
$('#copyLive').onclick=async()=>{const base=new URL(location.href);base.hash='room='+liveCode();try{await navigator.clipboard.writeText(base.href);toast('초대 링크를 복사했습니다. 모둠원에게 전달하세요.');}catch{prompt('초대 링크를 복사하세요.',base.href);}};$('#leaveLive').onclick=()=>{if(confirm(Live.role==='host'?'실시간 편집을 종료할까요? 필요한 신문 작업은 먼저 저장하세요.':'모둠에서 나갈까요? 내 기사와 현재 신문은 파일로 저장할 수 있습니다.'))stopRoom();};$('#reconnectLive').onclick=()=>{if(!Live.peer||Live.peer.destroyed){Live.peer=new Peer(undefined,{secure:true,debug:0});peerErrors(Live.peer);Live.peer.on('open',connectHost);}else if(Live.peer.disconnected){try{Live.peer.reconnect();}catch(e){toast(e.message);}}else connectHost();};
const invite=location.hash.replace(/^#room=/,'');if(ROOM_FORMAT.test(invite)){$('#joinLiveCode').value=invite;$('#joinLiveDialog').showModal();}
setInterval(()=>{if(Live.role==='guest'&&Live.ready&&Live.hostConn){if(Live.lastPong&&Date.now()-Live.lastPong>35000){Live.hostConn.close();return;}send(Live.hostConn,{type:'ping'});}},10000);
syncLiveUI();
