'use strict';
const $=(id)=>document.getElementById(id);
const GEM='https://generativelanguage.googleapis.com';
const CDN={
 mont:'https://cdn.jsdelivr.net/gh/JulietaUla/Montserrat@master/fonts/ttf/Montserrat-ExtraBold.ttf',
 anton:'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/anton/Anton-Regular.ttf'
};
const state={raw:null,ref:null,music:null,plan:null,ff:null,dur:0,w:1080,h:1920,busy:false};

function msg(t,bad){const m=$('msg');m.textContent=t||'';m.className=bad?'err':(t?'ok':'');}
function prog(p,t){const d=$('progress');d.classList.remove('hidden');$('barFill').style.width=Math.max(0,Math.min(100,p))+'%';if(t)$('progText').textContent=t;}
const n3=(x)=>Number(x||0).toFixed(3);
const even=(x)=>Math.round(x/2)*2;
const key=()=>$('apiKey').value.trim();

function loadScript(u){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=u;s.onload=res;s.onerror=()=>rej(new Error('Script load fail: '+u));document.head.appendChild(s);});}

/* friendly error messages */
function friendly(e){
 const m=(e&&(e.message||String(e)))||'';
 if(/API[_ ]?key|API_KEY|PERMISSION_DENIED|UNAUTHENTICATED|401|403/i.test(m))return'Google AI Studio key galat ya expire ho gayi. Settings mein key check karo.';
 if(/Failed to fetch|NetworkError|network|offline/i.test(m))return'Internet nahi mila. Connection check karke dobara try karo.';
 if(/FS error|Aborted|abort/i.test(m))return'Render engine ne kaam chhod diya. Chhoti clip ya 1080p quality se try karo.';
 if(/quota|RESOURCE_EXHAUSTED/i.test(m))return'AI Studio ka limit hit ho gaya. Thodi der baad try karo.';
 return m||'Kuch galat ho gaya, dobara try karo.';
}

/* ---------- persistence ---------- */
$('apiKey').value=localStorage.getItem('lr_key')||'';
$('model').value=localStorage.getItem('lr_model')||'gemini-3.5-flash';
$('apiKey').addEventListener('change',e=>localStorage.setItem('lr_key',e.target.value.trim()));
$('model').addEventListener('change',e=>localStorage.setItem('lr_model',e.target.value.trim()));

/* ---------- style presets ---------- */
const PK='lr_presets';
function getPresets(){try{return JSON.parse(localStorage.getItem(PK)||'[]');}catch(e){return[];}}
function setPresets(a){localStorage.setItem(PK,JSON.stringify(a));renderPresets();}
function renderPresets(){
 const a=getPresets();
 $('presetChips').innerHTML=a.length?a.map((p,i)=>`<span class="chip preset" data-pp="${i}">${escH(p.name)}<b class="px" data-px="${i}" title="Delete">×</b></span>`).join(''):'<span class="dim">Koi preset nahi — neeche likh ke save karo</span>';
}
$('savePreset').addEventListener('click',()=>{
 const t=$('prompt').value.trim();
 if(!t){msg('Pehle prompt likho, phir style save karo',true);return;}
 const name=$('presetName').value.trim()||'Life Reset Style';
 const a=getPresets();const ex=a.findIndex(p=>p.name===name);
 const rec={name,prompt:t,aspect:$('aspect').value,quality:$('quality').value};
 if(ex>=0)a[ex]=rec;else a.push(rec);
 setPresets(a);msg('Style save ho gayi: '+name);
});
$('presetChips').addEventListener('click',e=>{
 const pp=e.target.closest('[data-pp]');
 if(pp){const p=getPresets()[+pp.dataset.pp];if(p){$('prompt').value=p.prompt;if(p.aspect)$('aspect').value=p.aspect;if(p.quality)$('quality').value=p.quality;msg('Style apply ho gayi: '+p.name);}return;}
 const px=e.target.closest('[data-px]');
 if(px){const a=getPresets();a.splice(+px.dataset.px,1);setPresets(a);}
});

/* ---------- file inputs ---------- */
[['rawFile','raw','rawName'],['refFile','ref','refName'],['musicFile','music','musicName']].forEach(([id,slot,nameId])=>{
 $(id).addEventListener('change',async e=>{
   const f=e.target.files[0];state[slot]=f||null;$(nameId).textContent=f?('✔ '+f.name):'';
   if(slot==='raw'&&f){try{await probe(f);}catch(err){msg('Video ki info nahi mili: '+err.message,true);}}
 });
});
function probe(file){return new Promise((res,rej)=>{
 const v=document.createElement('video');v.preload='metadata';
 v.onloadedmetadata=()=>{state.dur=v.duration;state.w=v.videoWidth||1080;state.h=v.videoHeight||1920;URL.revokeObjectURL(v.src);res();};
 v.onerror=()=>rej(new Error('video not readable'));v.src=URL.createObjectURL(file);});}

/* ---------- Gemini upload ---------- */
async function uploadToGemini(file,k,onProg){
 const type=file.type||'video/mp4';
 const start=await fetch(GEM+'/upload/v1beta/files',{method:'POST',headers:{'x-goog-api-key':k,'x-goog-upload-protocol':'resumable','x-goog-upload-command':'start','x-goog-upload-header':'content-type: '+type+', content-length: '+file.size},body:JSON.stringify({file:{display_name:file.name}})});
 if(start.status===401||start.status===403)throw new Error('API key invalid');
 if(!start.ok)throw new Error('Upload start fail: '+start.status+' '+(await start.text()).slice(0,200));
 const url=start.headers.get('x-goog-upload-url');if(!url)throw new Error('Upload URL nahi mila');
 const CH=16*1024*1024;let off=0,info=null;
 while(off<file.size){
   const end=Math.min(off+CH,file.size);const last=end>=file.size;
   const body=await file.slice(off,end).arrayBuffer();
   const up=await fetch(url,{method:'PUT',headers:{'x-goog-upload-command':last?'upload, finalize':'upload','x-goog-upload-offset':String(off)},body});
   if(!up.ok)throw new Error('Upload fail @'+off+': '+up.status);
   off=end;if(onProg)onProg(off/file.size);
   if(last)info=await up.json();
 }
 if(!info||!info.file)throw new Error('Upload incomplete');
 return info;
}
async function waitActive(name,k){
 for(let i=0;i<80;i++){
   const r=await fetch(GEM+'/v1beta/'+name,{headers:{'x-goog-api-key':k}});
   if(r.status===401||r.status===403)throw new Error('API key invalid');
   if(r.ok){const j=await r.json();if(j.state==='ACTIVE')return j;if(j.state==='FAILED')throw new Error('Video process fail hua');}
   await new Promise(res=>setTimeout(res,3000));
 }
 throw new Error('Video process timeout');
}

/* ---------- analysis ---------- */
const SCHEMA={type:'OBJECT',properties:{
 summary:{type:'STRING'},
 aspect_ratio:{type:'STRING'},
 hook:{type:'OBJECT',properties:{text:{type:'STRING'},t0:{type:'NUMBER'},t1:{type:'NUMBER'}}},
 segments:{type:'ARRAY',items:{type:'OBJECT',properties:{start:{type:'NUMBER'},end:{type:'NUMBER'},speed:{type:'NUMBER'},zoom:{type:'NUMBER'},reason:{type:'STRING'}},required:['start','end']}},
 grade:{type:'OBJECT',properties:{brightness:{type:'NUMBER'},saturation:{type:'NUMBER'},contrast:{type:'NUMBER'},sharpness:{type:'NUMBER'}}},
 captions:{type:'OBJECT',properties:{enabled:{type:'BOOLEAN'},chunks:{type:'ARRAY',items:{type:'OBJECT',properties:{t0:{type:'NUMBER'},t1:{type:'NUMBER'},text:{type:'STRING'},hl:{type:'BOOLEAN'}},required:['t0','t1','text']}}}},
 texts:{type:'ARRAY',items:{type:'OBJECT',properties:{t0:{type:'NUMBER'},t1:{type:'NUMBER'},text:{type:'STRING'},position:{type:'STRING'}}}},
 music_volume:{type:'NUMBER'},
 unfulfilled:{type:'ARRAY',items:{type:'STRING'}}
},required:['summary','segments','grade','captions','texts','unfulfilled']};

function INSTR(up,asp){
 return `You are a professional video editor. Input 1 is the RAW video (the user's own footage that must be edited). Input 2, if present, is a REFERENCE video (an already-edited video whose style, pace and energy the edit should match). Below is the user's prompt describing the edit they want.

USER PROMPT:
${up||'(no prompt: make a clean, punchy, professional edit with captions)'}

Produce a complete machine-executable edit plan as JSON.
Rules:
- segments: the ordered list of KEPT source-time ranges in seconds covering the whole video from start to end. Remove long silences, dead pauses and retakes when a tight, punchy edit is asked (or the reference is fast-paced); otherwise keep the video whole with speed 1. speed: 1 = normal, 0.6-0.9 = slow-mo on impactful moments, 1.05-1.3 = slightly faster for energy. zoom: 1 = none, 1.05-1.25 = punch-in on emphasized points (return to 1 after).
- hook: ONE punchy Hinglish hook line, max 8 words, that grabs attention in the video's opening: show it from t0 (0-0.3s) until at most t1 3.2s. Write it in LATIN script only, never Devanagari. This is the scroll-stopper line for the first 3 seconds.
- captions.enabled true unless the prompt says no captions. chunks: MANDATORY and complete: include the full chunk list for the entire speech of the video, short caption pieces of at most 4 words each, with accurate source-time t0/t1 in seconds taken from the video's actual audio, text in Hinglish written in LATIN script only (never Devanagari), hl=true on emphasized hook words. Follow the transcription of the actual speech; if speech is unclear, best-effort. IMPORTANT: the renderer automatically colors hl caption chunks yellow and supports caption styling fully, so NEVER list caption color, highlight styling or captions in general in unfulfilled.
- texts: short on-screen title/CTA overlays (max 6 words, LATIN script), t0/t1 in seconds, position one of top/center/bottom. Do not duplicate the hook line here.
- grade: bright, saturated, sharp iPhone-style look: brightness 0.00-0.06, saturation 1.10-1.40, contrast 1.05-1.20, sharpness 0.6-1.0, unless the prompt or reference clearly demands otherwise.
- music_volume: 0 unless music is requested (0.08-0.20 when requested).
- aspect_ratio: "${asp}".
- Match the reference video's pace, cut rhythm, caption and text style when a reference is provided.
- EVERY item the user wrote in the prompt must be addressed by some part of the plan. If something cannot be expressed through cuts, speed, zoom, captions, text overlays, color grade or music, list it in unfulfilled with a one-line reason.
- All times in seconds as plain numbers. Output only the JSON.`;
}

async function analyze(){
 const k=key();
 if(!state.raw)throw new Error('Pehle raw video daalo');
 if(!k)throw new Error('Pehle Google AI Studio key daalo (Settings mein)');
 const parts=[];
 const up=async(f,label,a,b)=>{prog(a,label);const j=await uploadToGemini(f,k,p=>prog(a+(b-a)*p,label+' '+Math.round(p*100)+'%'));const act=await waitActive(j.file.name,k);return{fileData:{fileUri:act.uri,mimeType:act.mimeType}};};
 parts.push(await up(state.raw,'Raw video upload ho rahi hai…',2,18));
 if(state.ref)parts.push(await up(state.ref,'Reference video upload…',18,30));
 prog(34,'AI dono videos aur prompt padh raha hai… (2-5 min lag sakte hain)');
 const r=await fetch(GEM+'/v1beta/models/'+encodeURIComponent($('model').value.trim()||'gemini-3.5-flash')+':generateContent',{method:'POST',headers:{'x-goog-api-key':k,'content-type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts:[...parts,{text:INSTR($('prompt').value.trim(),$('aspect').value)}]}],generationConfig:{temperature:0.35,responseMimeType:'application/json',responseSchema:SCHEMA}})});
 const j=await r.json();
 if(!r.ok)throw new Error((j.error&&j.error.message)||('AI error '+r.status));
 const cand=j.candidates&&j.candidates[0];
 const txt=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('');
 if(!txt)throw new Error('AI ne khaali jawab diya, dobara try karo');
 state.plan=JSON.parse(txt);
}

/* ---------- timeline mapping ---------- */
function buildMap(segs,dur){
 const kept=(segs||[]).filter(s=>s&&s.end>s.start).sort((a,b)=>a.start-b.start);
 const base=kept.length?kept:[{start:0,end:dur||10,speed:1,zoom:1}];
 const M=base.map(s=>{const sp=Math.max(0.25,Math.min(3,Number(s.speed)||1));return{start:s.start,end:s.end,speed:sp,zoom:Math.max(1,Math.min(1.6,Number(s.zoom)||1)),fStart:0,fLen:(s.end-s.start)/sp};});
 let acc=0;M.forEach(s=>{s.fStart=acc;acc+=s.fLen;});
 const contiguous=M[0].start<0.2&&M.every((s,i)=>i===0||s.start-M[i-1].end<0.2);
 if(contiguous)M.forEach(s=>{s.fStart=s.start;});
 const map=(t)=>{for(const s of M){if(t>=s.start-0.02&&t<=s.end+0.02)return s.fStart+(t-s.start)/s.speed;}if(t<M[0].start)return 0;const l=M[M.length-1];return l.fStart+l.fLen;};
 return {segs:M,map,total:acc};
}

/* ---------- drawtext ---------- */
function esc(t){return String(t).replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/:/g,'\\:').replace(/,/g,'\\,').replace(/%/g,'\\%').replace(/\n/g,' ');}
function fmtDraw(o){
 if(!(o.t1>o.t0+0.05)||!o.text)return null;
 const col=o.hl?'0xFFD60A':'0xFFFFFF';
 const font=o.font==='anton'?'/anton.ttf':'/mont.ttf';
 const a=`alpha='if(lt(t,${o.t0.toFixed(2)}+0.1),0,if(lt(t,${o.t1.toFixed(2)}-0.1),1,max(0,(${o.t1.toFixed(2)}-t)/0.1)))'`;
 return `drawtext=fontfile=${font}:text='${esc(o.text)}':fontsize=${o.fs}:fontcolor=${col}:borderw=${o.border||4}:bordercolor=black@0.85:box=${o.box?1:0}:boxcolor=0x0B0F1A@0.55:boxborderw=14:x=(w-text_w)/2:y=${o.y}:enable='between(t,${o.t0.toFixed(2)},${o.t1.toFixed(2)})':${a}`;
}
function tempoChain(s){s=Number(s)||1;if(Math.abs(s-1)<0.01)return'';const p=[];let x=s;while(x<0.5){p.push('atempo=0.5');x/=0.5;}while(x>2){p.push('atempo=2');x/=2;}p.push('atempo='+x.toFixed(4));return p.join(',');}

/* ---------- render graph ---------- */
function targetDims(){
 const q=parseInt($('quality').value,10)||1080;const a=$('aspect').value;
 if(a==='9:16')return[even(q),even(q*16/9)];
 if(a==='16:9')return[even(q*16/9),even(q)];
 return[even(q),even(q)];
}
function buildGraph(M){
 const p=state.plan,w=state.w,h=state.h;
 const[TW,TH]=targetDims();
 const segs=M.segs,n=segs.length;
 let g='';const labels=[];
 segs.forEach((s,i)=>{
   const z=s.zoom;
   let v=`[0:v]trim=start=${s.start.toFixed(3)}:end=${s.end.toFixed(3)},setpts=(PTS-STARTPTS)/${s.speed.toFixed(4)}`;
   if(z>1.02){const sw=even(w*z),sh=even(h*z);v+=`,scale=${sw}:${sh}:flags=lanczos,crop=${even(w)}:${even(h)}`;}
   g+=v+`[v${i}];`;
   let a=`[0:a]atrim=start=${s.start.toFixed(3)}:end=${s.end.toFixed(3)},asetpts=PTS-STARTPTS`;
   const tc=tempoChain(s.speed);if(tc)a+=','+tc;
   g+=a+`[a${i}];`;
   labels.push(`[v${i}][a${i}]`);
 });
 g+=labels.join('')+`concat=n=${n}:v=1:a=1[cv][ca];`;
 const gr=p.grade||{};
 g+=`[cv]eq=brightness=${n3(gr.brightness||0)}:saturation=${n3(gr.saturation==null?1.15:gr.saturation)}:contrast=${n3(gr.contrast==null?1.08:gr.contrast)},unsharp=5:5:${n3(gr.sharpness==null?0.7:gr.sharpness)}[g1];`;
 g+=`[g1]scale=${TW}:${TH}:force_original_aspect_ratio=increase,crop=${TW}:${TH},setsar=1[g2];`;
 let cur='g2',idx=0;
 if($('capToggle').checked&&p.captions&&p.captions.enabled!==false){
   const fs=Math.round(TH*0.042);
   for(const c of (p.captions.chunks||[]).slice(0,500)){
     if(!(c.f1>c.f0)||!c.text)continue;
     const d=fmtDraw({t0:c.f0,t1:c.f1,text:c.text,hl:c.hl,fs,font:'mont',y:Math.round(TH*0.76),box:1});
     if(!d)continue;
     g+=`[${cur}]${d}[c${idx}];`;cur='c'+idx;idx++;
   }
 }
 (p.texts||[]).slice(0,20).forEach((t,i)=>{
   if(!(t.f1>t.f0)||!t.text)return;
   const pos=t.position||'center';
   const y=pos==='top'?Math.round(TH*0.16):pos==='bottom'?Math.round(TH*0.85):Math.round(TH*0.45);
   const d=fmtDraw({t0:t.f0,t1:t.f1,text:t.text,hl:true,fs:Math.round(TH*0.075),font:'anton',y,border:8,box:0});
   if(!d)return;
   g+=`[${cur}]${d}[t${i}];`;cur='t'+i;
 });
 g+=`[${cur}]null[vout];`;
 g+=`[ca]loudnorm=I=-14:TP=-1.5:LRA=11[al];`;
 const mv=parseFloat($('musVol').value)||0;
 if(state.music&&mv>0){g+=`[1:a]volume=${mv.toFixed(3)},apad[mm];[al][mm]amix=inputs=2:duration=first:normalize=0[aout];`;}
 else{g+=`[al]anull[aout];`;}
 return g.replace(/;+/g,';').replace(/;$/,'');
}

/* ---------- ffmpeg ---------- */
async function loadFF(){
 if(state.ff)return state.ff;
 await loadScript('./vendor/ffmpeg.js');
 const ff=new window.FFmpegWASM.FFmpeg();
 ff.on('log',({message})=>{try{console.log('FFLOG| '+message);}catch(e){}});
 ff.on('progress',({progress})=>{if(progress>0&&progress<=1)prog(10+progress*88,'Render chal raha hai… '+Math.round(progress*100)+'%');});
 await ff.load({coreURL:new URL('vendor/core/ffmpeg-core.js',location.href).href,wasmURL:new URL('vendor/core/ffmpeg-core.wasm',location.href).href});
 state.ff=ff;return ff;
}

/* ---------- history (IndexedDB) ---------- */
function idb(){return new Promise((res,rej)=>{
 const r=indexedDB.open('lrstudio',1);
 r.onupgradeneeded=()=>{try{r.result.createObjectStore('renders',{keyPath:'id'});}catch(e){}};
 r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});}
async function idbAll(){const db=await idb();return new Promise((res,rej)=>{const t=db.transaction('renders','readonly');const rq=t.objectStore('renders').getAll();rq.onsuccess=()=>res(rq.result||[]);rq.onerror=()=>rej(rq.error);});}
async function idbGet(id){const db=await idb();return new Promise((res,rej)=>{const t=db.transaction('renders','readonly');const rq=t.objectStore('renders').get(id);rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});}
async function idbPut(rec){const db=await idb();return new Promise((res,rej)=>{const t=db.transaction('renders','readwrite');t.objectStore('renders').put(rec);t.oncomplete=()=>res();t.onerror=()=>rej(t.error);});}
async function idbDel(id){const db=await idb();return new Promise((res,rej)=>{const t=db.transaction('renders','readwrite');t.objectStore('renders').delete(id);t.oncomplete=()=>res();t.onerror=()=>rej(t.error);});}
async function saveHistory(blob,dims,durS){
 try{
  const rec={id:Date.now(),ts:Date.now(),size:blob.size,dims,dur:durS,blob,summary:(state.plan&&state.plan.summary)||''};
  await idbPut(rec);
  const all=await idbAll();all.sort((a,b)=>b.ts-a.ts);
  for(const r of all.slice(10))await idbDel(r.id);
  renderHistory();
 }catch(e){console.warn('history save fail',e);}
}
function fmtDate(ts){try{return new Date(ts).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});}catch(e){return new Date(ts).toLocaleString();}}
async function renderHistory(){
 try{
  const all=(await idbAll()).sort((a,b)=>b.ts-a.ts).slice(0,10);
  const sec=$('histSection');
  if(!all.length){sec.classList.add('hidden');return;}
  sec.classList.remove('hidden');
  $('histList').innerHTML=all.map(r=>`<div class="hist-item"><div class="hi-meta"><b>${escH(fmtDate(r.ts))}</b><span>${(r.size/1048576).toFixed(1)} MB${r.dims?' · '+r.dims:''}${r.dur?' · '+r.dur:''}</span></div><div class="hi-btns"><button class="mini" data-hd="${r.id}">Download</button><button class="mini ghost" data-hx="${r.id}" title="Delete">✕</button></div></div>`).join('');
 }catch(e){console.warn('history read fail',e);}
}
$('histList').addEventListener('click',async e=>{
 const hd=e.target.closest('[data-hd]');
 if(hd){const r=await idbGet(Number(hd.dataset.hd));if(r&&r.blob){const u=URL.createObjectURL(r.blob);const a=document.createElement('a');a.href=u;a.download='life-reset-edit.mp4';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);}return;}
 const hx=e.target.closest('[data-hx]');
 if(hx){await idbDel(Number(hx.dataset.hx));renderHistory();}
});

async function doRender(){
 if(!state.plan)throw new Error('Pehle edit plan banao');
 if(state.raw.size>650*1024*1024)msg('Badi file hai — render slow ya fail ho sakta hai. 10-15 min ki clip se start karo.',true);
 state.plan.music_volume=parseFloat($('musVol').value)||0;
 prog(2,'Render engine load ho raha hai… (page kholna mat band karna)');
 const ff=await loadFF();
 prog(6,'Files load ho rahi hain…');
 await ff.writeFile('raw.mp4',new Uint8Array(await state.raw.arrayBuffer()));
 if(state.music)await ff.writeFile('music.mp3',new Uint8Array(await state.music.arrayBuffer()));
 try{await ff.writeFile('mont.ttf',new Uint8Array(await (await fetch(CDN.mont)).arrayBuffer()));
     await ff.writeFile('anton.ttf',new Uint8Array(await (await fetch(CDN.anton)).arrayBuffer()));}
 catch(e){msg('Caption font load nahi hua, captions skip ho sakte hain',true);}
 if(!state.dur)await probe(state.raw);
 const M=buildMap(state.plan.segments||[],state.dur);
 const cap=state.plan.captions;
 if(cap&&cap.chunks)cap.chunks.forEach(c=>{c.f0=M.map(c.t0);c.f1=M.map(c.t1);});
 const texts=[...(state.plan.texts||[])];
 if($('hookToggle')&&$('hookToggle').checked&&state.plan.hook&&state.plan.hook.text){
   texts.unshift({t0:Math.max(0,Number(state.plan.hook.t0)||0),t1:Math.min(3.5,Number(state.plan.hook.t1)||3),text:state.plan.hook.text,position:'top'});
 }
 state.plan.texts=texts;
 texts.forEach(t=>{t.f0=M.map(t.t0);t.f1=M.map(t.t1);});
 const graph=buildGraph(M);
 const[TW,TH]=targetDims();
 const args=['-y','-i','raw.mp4'];
 if(state.music)args.push('-i','music.mp3');
 args.push('-filter_complex',graph,'-map','[vout]','-map','[aout]','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','192k','final.mp4');
 const code=await ff.exec(args);
 const dir=await ff.listDir('.').catch(()=>[]);
 const hasOut=!!(dir&&dir.some&&dir.some(f=>f.name==='final.mp4'));
 if(!hasOut||code!==0)throw new Error(hasOut?('render exit '+code):'FS error: output file nahi bana');
 prog(97,'Final video pack ho rahi hai…');
 const data=await ff.readFile('final.mp4');
 if(!data||!data.length)throw new Error('FS error: output khaali mila');
 const blob=new Blob([data.buffer],{type:'video/mp4'});
 const url=URL.createObjectURL(blob);
 const v=$('outPlayer');v.src=url;v.classList.remove('hidden');
 const aEl=$('downloadLink');aEl.href=url;
 $('outRow').classList.remove('hidden');
 const durS=M.total.toFixed(1)+'s';
 saveHistory(blob,TW+'x'+TH,durS);
 prog(100,'Done! Neeche dekho, download ya caption copy karo.');
}

/* ---------- plan UI ---------- */
function escH(s){const d=document.createElement('div');d.textContent=String(s);return d.innerHTML;}
function showPlan(){
 const p=state.plan;const c=((p.captions&&p.captions.chunks)||[]).length;
 const n=(p.segments||[]).length;const t=(p.texts||[]).length;
 let h=`<p>${escH(p.summary||'Edit plan ready hai.')}</p><div class="chips"><span class="chip">${n} segments</span><span class="chip">${c} caption lines</span><span class="chip">${t} text overlays</span></div>`;
 if(p.hook&&p.hook.text)h+=`<div class="hook"><b>Hook line (pehle 3 sec):</b> ${escH(p.hook.text)}</div>`;
 if(p.unfulfilled&&p.unfulfilled.length)h+=`<div class="warn"><b>Prompt ke ye points is version mein render nahi hue:</b><ul>${p.unfulfilled.map(u=>'<li>'+escH(u)+'</li>').join('')}</ul></div>`;
 h+=`<label class="tog"><input type="checkbox" id="hookToggle" checked> Hook line pehle 3 sec dikhao</label><label class="tog"><input type="checkbox" id="capToggle" checked> Captions render karo</label><label class="tog">Music volume: <input type="range" id="musVol" min="0" max="0.4" step="0.01" value="${p.music_volume==null?0.12:p.music_volume}"></label>`;
 $('planView').innerHTML=h;
 $('planSection').classList.remove('hidden');
 $('renderBtn').classList.remove('hidden');
 $('planSection').scrollIntoView({behavior:'smooth',block:'start'});
}

/* ---------- buttons ---------- */
$('analyzeBtn').addEventListener('click',async()=>{
 if(state.busy)return;state.busy=true;
 $('analyzeBtn').disabled=true;$('renderBtn').classList.add('hidden');$('planSection').classList.add('hidden');
 msg('');
 try{await analyze();showPlan();msg('Plan ready hai! Neeche check karo, phir render karo.');}
 catch(e){msg(friendly(e),true);}
 finally{state.busy=false;$('analyzeBtn').disabled=false;}
});
$('renderBtn').addEventListener('click',async()=>{
 if(state.busy)return;state.busy=true;
 $('renderBtn').disabled=true;msg('');
 try{await doRender();msg('Ho gaya! Video neeche player mein hai.');}
 catch(e){msg('Render fail: '+friendly(e),true);console.error('RENDER_ERR',e&&(e.stack||e));}
 finally{state.busy=false;$('renderBtn').disabled=false;}
});
$('copyCaption').addEventListener('click',async()=>{
 try{
  const p=state.plan||{};let t='';
  if(p.hook&&p.hook.text)t+=p.hook.text+'\n';
  const ch=(p.captions&&p.captions.chunks)||[];
  if(ch.length)t+=ch.map(c=>c.text).join(' ');
  if(!t)t=p.summary||'';
  await navigator.clipboard.writeText(t.trim());
  msg('Captions copy ho gayi!');
 }catch(e){msg('Copy nahi hua: '+friendly(e),true);}
});

/* ---------- init ---------- */
renderPresets();
renderHistory();
