(function(root){
'use strict';
const LIMITS={author:25,category:18,title:65,subtitle:100,body:1200,caption:100,color:7};
function cleanArticle(a,id){
 if(!a||typeof a!=='object'||Array.isArray(a))throw Error('기사 형식을 확인하세요.');const out={id};
 for(const [k,n]of Object.entries(LIMITS)){if(a[k]!==undefined&&typeof a[k]!=='string')throw Error('기사 필드 형식이 올바르지 않습니다.');out[k]=String(a[k]||'').slice(0,n);}
 out.color=/^#[a-f\d]{6}$/i.test(out.color)?out.color:'#28594c';out.category=out.category||'자유 주제';
 out.image=a.image||'';if(typeof out.image!=='string'||out.image.length>4500000||(out.image&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(out.image)))throw Error('이미지 형식이나 크기를 확인하세요.');return out;
}
function cleanSettings(s){return{title:String(s?.title||'우리들의 신문').slice(0,35),group:String(s?.group||'우리 모둠').slice(0,30),date:/^\d{4}-\d{2}-\d{2}$/.test(s?.date||'')?s.date:'',perPage:Number(s?.perPage)===6?6:4};}
class RoomModel{
 constructor({hostKey,ownId,articles=[],settings={},makeId}){this.hostKey=hostKey;this.makeId=makeId;this.settings=cleanSettings(settings);this.members=new Map();this.rev=0;this.articles=articles.slice(0,6).map(a=>cleanArticle(a,a.id));if(new Set(this.articles.map(a=>a.id)).size!==this.articles.length)throw Error('기사 ID가 중복되었습니다.');
 let own=this.articles.find(a=>a.id===ownId);if(!own){if(this.articles.length>=6)own=this.articles[0];else{own=cleanArticle({},ownId);this.articles.unshift(own);}}
 this.members.set(hostKey,{id:own.id,name:own.author||'조장',online:true,seq:0});}
 join(key,name){if(typeof key!=='string'||key.length<24||key.length>100)throw Error('참여자 키가 올바르지 않습니다.');let member=this.members.get(key);
 if(!member){const claimed=new Set([...this.members.values()].map(x=>x.id));let available=this.articles.find(a=>!claimed.has(a.id));if(!available){if(this.articles.length>=6)throw Error('이 모둠의 6개 기사 자리가 모두 배정되었습니다.');available=cleanArticle({author:String(name||'').slice(0,25)},this.makeId());this.articles.push(available);}
 member={id:available.id,name:String(name||'모둠원').slice(0,25),online:true,seq:0};this.members.set(key,member);}member.online=true;this.rev++;return {...member};}
 disconnect(key){const m=this.members.get(key);if(m){m.online=false;this.rev++;}}
 patch(key,delta,seq){const m=this.members.get(key);if(!m||!m.online)throw Error('먼저 모둠에 참여하세요.');if(!Number.isSafeInteger(seq)||seq<=m.seq)return null;const index=this.articles.findIndex(a=>a.id===m.id);if(index<0)throw Error('기사 자리가 삭제되었습니다. 다시 참여하세요.');
 const allowed={};for(const k of [...Object.keys(LIMITS),'image'])if(Object.hasOwn(delta,k))allowed[k]=delta[k];if(Object.keys(delta).some(k=>!Object.hasOwn(allowed,k)))throw Error('자신의 기사 내용만 수정할 수 있습니다.');
 const a=cleanArticle({...this.articles[index],...allowed},m.id);this.articles[index]=a;m.seq=seq;m.name=a.author||m.name;this.rev++;return a;}
 hostCommit(articles,settings){if(!Array.isArray(articles)||articles.length>6)throw Error('기사 원본은 최대 6개입니다.');const ids=new Set();const next=articles.map(a=>{if(typeof a.id!=='string'||ids.has(a.id))throw Error('기사 ID를 확인하세요.');ids.add(a.id);const owner=[...this.members.entries()].find(([k,m])=>k!==this.hostKey&&m.id===a.id);if(owner?.[1].online)return this.articles.find(x=>x.id===a.id);return cleanArticle(a,a.id);});
 const remove=[];for(const [key,m]of this.members){if(!ids.has(m.id)){if(key===this.hostKey||m.online)throw Error('접속 중인 기자의 기사는 삭제할 수 없습니다.');remove.push(key);}}
 this.articles=next;this.settings=cleanSettings(settings);for(const key of remove)this.members.delete(key);this.rev++;}
 own(key){return this.members.get(key)?.id;}
 mayEdit(key,id){const owner=[...this.members.entries()].find(([,m])=>m.id===id);return !owner||owner[0]===key;}
 mayDelete(id){const m=[...this.members.entries()].find(([,x])=>x.id===id);return !m||(!m[1].online&&m[0]!==this.hostKey);}
 snapshot(){return {rev:this.rev,settings:{...this.settings},articles:this.articles.map(a=>({...a})),members:[...this.members.entries()].map(([key,m])=>({id:m.id,name:m.name,online:m.online,host:key===this.hostKey}))};}
}
root.PressRoom={RoomModel,cleanArticle,cleanSettings};if(typeof module!=='undefined')module.exports=root.PressRoom;
})(typeof window!=='undefined'?window:globalThis);
