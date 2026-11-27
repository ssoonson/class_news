(function(root){
'use strict';
const FONT='"Malgun Gothic","Apple SD Gothic Neo",sans-serif';
const SERIF='"Batang","Noto Serif KR",serif';
function wrap(ctx,text,width){
 const lines=[];
 for(const paragraph of String(text||'').replace(/\r/g,'').split('\n')){
  let line='';
  for(const char of paragraph){if(line&&ctx.measureText(line+char).width>width){lines.push(line);line=char;}else line+=char;}
  lines.push(line);
 }
 return lines;
}
function font(ctx,size,bold=false,serif=false){ctx.font=(bold?'700 ':'400 ')+size+'px '+(serif?SERIF:FONT);ctx.textBaseline='top';}
function write(ctx,lines,x,y,lineHeight){for(const line of lines){ctx.fillText(line,x,y);y+=lineHeight;}return y;}
function fitImage(ctx,img,x,y,w,h){const ratio=Math.min(w/img.width,h/img.height);const iw=img.width*ratio,ih=img.height*ratio;ctx.drawImage(img,x+(w-iw)/2,y,iw,ih);return ih;}
function tile(ctx,a,box,images){
 const {x,y,w,h}=box,s=h<750?.82:1,lineHeight=38*s;let top=y+20;ctx.fillStyle=a.color||'#28594c';font(ctx,19*s,true);ctx.fillText(a.category||'우리의 이야기',x,top);top+=35*s;
 ctx.fillStyle='#172922';font(ctx,33*s,true,true);const title=wrap(ctx,a.title+(a.continued?' (계속)':''),w);top=write(ctx,title,x,top,46*s)+12;
 if(a.subtitle&&!a.continued){font(ctx,21*s);ctx.fillStyle='#66736a';top=write(ctx,wrap(ctx,a.subtitle,w),x,top,31*s)+12;}
 font(ctx,19*s);ctx.fillStyle='#6d796f';ctx.fillText((a.author||'우리 모둠')+' 기자',x,top);top+=35*s;
 if(a.image&&!a.continued&&images.get(a.image)){const img=images.get(a.image);font(ctx,17*s);const caption=a.caption?wrap(ctx,a.caption,w):[],captionHeight=caption.length*25*s+(caption.length?12:0);const limit=Math.max(1,Math.min(h*.43,y+h-top-captionHeight-lineHeight-40));top+=fitImage(ctx,img,x,top,w,limit)+12;
  if(caption.length){font(ctx,17*s);ctx.fillStyle='#66736a';top=write(ctx,caption,x,top,25*s)+12;}}
 ctx.fillStyle='#27342b';font(ctx,24*s,false,true);const lines=a.lines||wrap(ctx,a.body,w);const count=Math.max(1,Math.floor((y+h-25-top)/lineHeight));
 const visible=lines.slice(0,count);write(ctx,visible,x,top,lineHeight);const remaining=lines.slice(count);
 if(remaining.length){font(ctx,17);ctx.fillStyle='#7b8a7e';ctx.fillText('다음 꼭지에 계속',x,y+h-17);}
 ctx.strokeStyle='#a8afa9';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y+h+7);ctx.lineTo(x+w,y+h+7);ctx.stroke();
 return remaining.length?{...a,continued:true,lines:remaining}:null;
}
function newspaper(canvas,items,options,images){
 const ctx=canvas.getContext('2d'),W=1754,H=2480;canvas.width=W;canvas.height=H;ctx.fillStyle='#fffefa';ctx.fillRect(0,0,W,H);const M=100;
 ctx.strokeStyle='#1c3026';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(M,75);ctx.lineTo(W-M,75);ctx.stroke();font(ctx,18);ctx.fillStyle='#476251';ctx.fillText('우리의 눈으로 바라본 세상',M,94);ctx.textAlign='right';ctx.fillText('함께 만드는 모둠 신문',W-M,94);ctx.textAlign='left';
 font(ctx,88,true,true);let fs=88;while(ctx.measureText(options.title).width>W-2*M&&fs>32){fs-=2;font(ctx,fs,true,true);}ctx.textAlign='center';ctx.fillStyle='#172d22';ctx.fillText(options.title,W/2,146);font(ctx,19);ctx.fillStyle='#6b786d';ctx.fillText('작은 목소리를 모아, 더 넓은 세상으로',W/2,255);ctx.textAlign='left';
 ctx.strokeStyle='#213c2b';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(M,300);ctx.lineTo(W-M,300);ctx.stroke();ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(M,308);ctx.lineTo(W-M,308);ctx.moveTo(M,365);ctx.lineTo(W-M,365);ctx.stroke();font(ctx,20);ctx.fillStyle='#4f5e52';ctx.fillText(options.group,M,326);ctx.textAlign='right';ctx.fillText(options.date+' · '+options.page+'면',W-M,326);ctx.textAlign='left';
 const rows=options.perPage===6?3:2,gapX=48,gapY=30,w=(W-2*M-gapX)/2,h=(H-440-100-gapY*(rows-1))/rows;
 const queue=items.slice(),used=[];
 for(let i=0;i<options.perPage&&queue.length;i++){const a=queue.shift();used.push(a.id);const continuation=tile(ctx,a,{x:M+(i%2)*(w+gapX),y:403+Math.floor(i/2)*(h+gapY),w,h},images);if(continuation)queue.unshift(continuation);}
 ctx.strokeStyle='#1c3026';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(M,H-75);ctx.lineTo(W-M,H-75);ctx.stroke();font(ctx,18);ctx.fillStyle='#687b6c';ctx.fillText(options.title+' · '+options.group,M,H-53);ctx.textAlign='right';ctx.fillText(String(options.page).padStart(2,'0'),W-M,H-53);ctx.textAlign='left';
 return {remaining:queue,used};
}
function article(canvas,a,image){const ctx=canvas.getContext('2d');canvas.width=1400;const margin=90,w=1220;font(ctx,51,true,true);const title=wrap(ctx,a.title,w);font(ctx,28);const body=wrap(ctx,a.body,w),sub=wrap(ctx,a.subtitle,w);const imgH=image?Math.min(1300,w*image.height/image.width):0;canvas.height=Math.ceil(240+title.length*72+sub.length*43+body.length*48+imgH+(image?80:0));ctx.fillStyle='#fffefa';ctx.fillRect(0,0,canvas.width,canvas.height);let y=70;ctx.fillStyle=a.color;font(ctx,23,true);ctx.fillText(a.category,y,y);y+=55;font(ctx,51,true,true);ctx.fillStyle='#172d22';y=write(ctx,title,margin,y,72)+20;font(ctx,28);ctx.fillStyle='#697a6e';y=write(ctx,sub,margin,y,43)+15;ctx.fillText((a.author||'우리 모둠')+' 기자',margin,y);y+=60;if(image){y+=fitImage(ctx,image,margin,y,w,imgH)+18;font(ctx,21);y=write(ctx,wrap(ctx,a.caption,w),margin,y,32)+20;}font(ctx,28,false,true);ctx.fillStyle='#26382b';write(ctx,body,margin,y,48);}
root.PressEngine={wrap,newspaper,article};if(typeof module!=='undefined')module.exports=root.PressEngine;
})(typeof window!=='undefined'?window:globalThis);
