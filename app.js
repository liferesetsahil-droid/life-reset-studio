'use strict';
const $=(id)=>document.getElementById(id);
const GEM='https://generativelanguage.googleapis.com';
const CDN={
 mont:'https://cdn.jsdelivr.net/gh/JulietaUla/Montserrat@master/fonts/ttf/Montserrat-ExtraBold.ttf',
 anton:'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/anton/Anton-Regular.ttf'
};
const state={raw:null,clips:[],ref:null,music:null,plan:null,ff:null,dur:0,w:1080,h:1920,busy:false,chosenHook:null,hookIdeas:[],vo:null};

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

/* ---------- Style DNA ---------- */
const DK='lr_dna';
function getDNA(){try{return JSON.parse(localStorage.getItem(DK)||'null');}catch(e){return null;}}
function learnDNA(plan){
 const segs=(plan&&plan.segments)||[];const n=segs.length||1;
 const dur=Math.max(0.5,state.dur||60);
 const ch=(plan.captions&&plan.captions.chunks)||[];
 const g=plan.grade||{};
 const d0={count:0,avgSpeed:1,zoomRatio:0.3,shakeRatio:0,capDensity:20,avgWords:3,flashRatio:0,sat:1.2,con:1.1,bri:0.03,sharp:0.8,musVol:0.1,sfxPerCut:0.2,hook:1};
 const d=getDNA()||d0;
 const w=1/((d.count||0)+1);
 const mix=(o,k,v)=>o[k]=o[k]==null?v:(o[k]+(v-o[k])*w);
 mix(d,'avgSpeed',segs.reduce((a,s)=>a+(Number(s.speed)||1),0)/n);
 mix(d,'zoomRatio',segs.filter(s=>(Number(s.zoom)||1)>1.02).length/n);
 mix(d,'shakeRatio',segs.filter(s=>(Number(s.shake)||0)>0.02).length/n);
 mix(d,'capDensity',ch.length/Math.max(0.2,dur/60));
 mix(d,'avgWords',ch.length?ch.reduce((a,c)=>a+String(c.text||'').split(/\s+/).length,0)/ch.length:3);
 const trs=segs.slice(1).map(s=>s.transition).filter(Boolean);
 mix(d,'flashRatio',trs.length?trs.filter(t=>t==='flash').length/trs.length:0);
 mix(d,'sat',g.saturation==null?1.15:g.saturation);
 mix(d,'con',g.contrast==null?1.08:g.contrast);
 mix(d,'bri',g.brightness||0);
 mix(d,'sharp',g.sharpness==null?0.7:g.sharpness);
 mix(d,'musVol',plan.music_volume||0);
 mix(d,'sfxPerCut',(plan.sfx||[]).length/n);
 d.hook=d.hook==null?((plan.hook&&plan.hook.text)?1:0):d.hook+(((plan.hook&&plan.hook.text)?1:0)-d.hook)*w;
 d.count=(d.count||0)+1;
 localStorage.setItem(DK,JSON.stringify(d));
 return d;
}
function buildDNAText(){
 const d=getDNA();
 if(!d||!(d.count>0))return'';
 return `

STYLE DNA (learned from ${d.count} edit(s) the user accepted as good). Follow these tendencies unless the user's prompt explicitly says otherwise:
- average segment speed ${d.avgSpeed.toFixed(2)} (1 = normal)
- punch-in zoom on about ${Math.round(d.zoomRatio*100)}% of segments
- camera shake on about ${Math.round(d.shakeRatio*100)}% of segments
- caption density about ${d.capDensity.toFixed(1)} caption chunks per minute, average ${d.avgWords.toFixed(1)} words per chunk
- color grade around brightness ${d.bri.toFixed(3)}, saturation ${d.sat.toFixed(2)}, contrast ${d.con.toFixed(2)}, sharpness ${d.sharp.toFixed(2)}
- white flash transitions on about ${Math.round(d.flashRatio*100)}% of cuts
- background music volume around ${d.musVol.toFixed(2)} (0 = none); sound effects about ${d.sfxPerCut.toFixed(2)} per segment
- hook line: ${d.hook>=0.5?'yes, make it punchy':'only if it truly helps'}`;
}
function renderDNAStatus(){
 const d=getDNA();const el=$('dnaStatus');
 el.innerHTML=(d&&d.count)?`Style DNA: ${d.count} render${d.count>1?'s':''} se seekha hai <button class="mini ghost" id="dnaReset">reset</button>`:'Style DNA: abhi khaali — render pasand aane pe seekhega';
}
$('dnaStatus').addEventListener('click',e=>{
 if(e.target.id==='dnaReset'){localStorage.removeItem(DK);renderDNAStatus();msg('Style DNA reset ho gaya');}
});
$('dnaYes').addEventListener('click',()=>{
 if(state.plan)learnDNA(state.plan);
 renderDNAStatus();$('dnaAsk').classList.add('hidden');
 const d=getDNA();msg('Style DNA update ho gaya ('+(d?d.count:0)+' renders)');
});
$('dnaNo').addEventListener('click',()=>{$('dnaAsk').classList.add('hidden');});

/* ---------- file inputs ---------- */
function probeMeta(file){return new Promise((res,rej)=>{
 const v=document.createElement('video');v.preload='metadata';
 v.onloadedmetadata=()=>{const m={dur:v.duration,w:v.videoWidth||1080,h:v.videoHeight||1920};URL.revokeObjectURL(v.src);res(m);};
 v.onerror=()=>rej(new Error('video not readable'));v.src=URL.createObjectURL(file);});}
async function probe(file){const m=await probeMeta(file);state.dur=m.dur;state.w=m.w;state.h=m.h;return m;}
function detectSilence(ff,idx){
 return new Promise((res)=>{
   const ranges=[];let cur=null;
   const onLog=({message})=>{
     if(!message)return;
     let m=message.match(/silence_start:\s*(-?[\d.]+)/);
     if(m)cur=parseFloat(m[1]);
     m=message.match(/silence_end:\s*([\d.]+)/);
     if(m&&cur!=null){if(parseFloat(m[1])>cur+0.05)ranges.push({start:Math.max(0,cur),end:parseFloat(m[1])});cur=null;}
   };
   try{ff.on('log',onLog);}catch(e){}
   const done=()=>{try{if(ff.off)ff.off('log',onLog);}catch(e){}if(cur!=null)ranges.push({start:Math.max(0,cur),end:1e9});res(ranges);};
   ff.exec(['-i','clip'+idx+'.mp4','-af','silencedetect=noise=-35dB:d=0.4','-f','null','-']).then(done).catch(()=>done());
 });
}
[['refFile','ref','refName'],['musicFile','music','musicName']].forEach(([id,slot,nameId])=>{
 $(id).addEventListener('change',async e=>{
   const f=e.target.files[0];state[slot]=f||null;$(nameId).textContent=f?('✔ '+f.name):'';
 });
});
$('rawFile').addEventListener('change',async e=>{
 const files=[...e.target.files].slice(0,6);
 if(!files.length){state.raw=null;state.clips=[];$('rawName').textContent='';return;}
 state.raw=files[0];
 state.clips=files.map(f=>({file:f,name:f.name,dur:0,w:0,h:0}));
 $('rawName').textContent=files.length>1?('✔ '+files.length+' clips — '+files.map(f=>f.name).join(', ').slice(0,90)):('✔ '+files[0].name);
 try{for(const c of state.clips){const m=await probeMeta(c.file);c.dur=m.dur;c.w=m.w;c.h=m.h;}
     if(files.length>1){state.dur=state.clips.reduce((a,c)=>a+c.dur,0);msg(files.length+' clips loaded — AI inhe order karega');}
     else{state.dur=state.clips[0].dur;state.w=state.clips[0].w;state.h=state.clips[0].h;}
 }catch(err){msg('Video ki info nahi mili: '+err.message,true);}
});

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
 hook:{type:'OBJECT',properties:{text:{type:'STRING'},t0:{type:'NUMBER'},t1:{type:'NUMBER'},clip:{type:'INTEGER'}}},
 segments:{type:'ARRAY',items:{type:'OBJECT',properties:{start:{type:'NUMBER'},end:{type:'NUMBER'},speed:{type:'NUMBER'},zoom:{type:'NUMBER'},shake:{type:'NUMBER'},transition:{type:'STRING'},ramp:{type:'STRING'},freeze:{type:'NUMBER'},reverse:{type:'BOOLEAN'},reason:{type:'STRING'}},required:['start','end']}},
 sfx:{type:'ARRAY',items:{type:'OBJECT',properties:{t:{type:'NUMBER'},kind:{type:'STRING'},clip:{type:'INTEGER'}},required:['t','kind']}},
 grade:{type:'OBJECT',properties:{brightness:{type:'NUMBER'},saturation:{type:'NUMBER'},contrast:{type:'NUMBER'},sharpness:{type:'NUMBER'}}},
 captions:{type:'OBJECT',properties:{enabled:{type:'BOOLEAN'},chunks:{type:'ARRAY',items:{type:'OBJECT',properties:{t0:{type:'NUMBER'},t1:{type:'NUMBER'},text:{type:'STRING'},hl:{type:'BOOLEAN'},clip:{type:'INTEGER'}},required:['t0','t1','text']}}}},
 texts:{type:'ARRAY',items:{type:'OBJECT',properties:{t0:{type:'NUMBER'},t1:{type:'NUMBER'},text:{type:'STRING'},position:{type:'STRING'},clip:{type:'INTEGER'}}}},
 music_volume:{type:'NUMBER'},
 unfulfilled:{type:'ARRAY',items:{type:'STRING'}}
},required:['summary','segments','grade','captions','texts','unfulfilled']};

function INSTR(up,asp,dnaText,chosen){
 return `You are a professional video editor. Input 1 is the RAW video (the user's own footage that must be edited). Input 2, if present, is a REFERENCE video (an already-edited video whose style, pace and energy the edit should match). Below is the user's prompt describing the edit they want.

USER PROMPT:
${up||'(no prompt: make a clean, punchy, professional edit with captions)'}${dnaText||''}

Produce a complete machine-executable edit plan as JSON.
Rules:
- segments: the ordered list of KEPT source-time ranges in seconds covering the whole video from start to end. Remove long silences, dead pauses and retakes when a tight, punchy edit is asked (or the reference is fast-paced); otherwise keep the video whole with speed 1. speed: 1 = normal, 0.6-0.9 = slow-mo on impactful moments, 1.05-1.3 = slightly faster for energy. zoom: 1 = none, 1.05-1.25 = punch-in on emphasized points (return to 1 after).
- transition (per segment, the transition INTO that segment; always 'cut' for the first segment): 'cut' = hard cut, 'flash' = very quick white flash (~0.12s) for high-energy section changes, 'fade' = quick dip to black (~0.2s). Default 'cut'; use flash/fade sparingly.
- shake: 0 = none; 0.5-1 = short handheld camera shake on very high-impact moments only. Default 0, use sparingly.
- sfx: sound effects at cut points or impact moments, each {t, kind}: kind 'whoosh' for fast cuts and zoom punches, 'impact' for dramatic emphasis. Maximum 10; use [] when the style is clean or minimal.
- hook: ONE punchy Hinglish hook line, max 8 words, that grabs attention in the video's opening: show it from t0 (0-0.3s) until at most t1 3.2s. Write it in LATIN script only, never Devanagari. This is the scroll-stopper line for the first 3 seconds.
- captions.enabled true unless the prompt says no captions. chunks: MANDATORY and complete: include the full chunk list for the entire speech of the video, short caption pieces of at most 4 words each, with accurate source-time t0/t1 in seconds taken from the video's actual audio, text in Hinglish written in LATIN script only (never Devanagari), hl=true on emphasized hook words. Follow the transcription of the actual speech; if speech is unclear, best-effort. IMPORTANT: the renderer automatically colors hl caption chunks yellow and supports caption styling fully, so NEVER list caption color, highlight styling or captions in general in unfulfilled.
- texts: short on-screen title/CTA overlays (max 6 words, LATIN script), t0/t1 in seconds, position one of top/center/bottom. Do not duplicate the hook line here.
- speed ramp: set ramp to 'slow-fast' or 'fast-slow' on a segment that should dramatically speed up or slow down within itself (around its base speed); leave it out for flat speed.
- freeze: set freeze to 0.3-1.5 seconds on at most 2 segments to hold the last frame at the end for emphasis, e.g. after a punchline or key moment.
- reverse: set reverse true ONLY on a short segment (max 4 seconds) that reads better backwards, like a quick action replay; it will play backwards including its audio.
- grade: bright, saturated, sharp iPhone-style look: brightness 0.00-0.06, saturation 1.10-1.40, contrast 1.05-1.20, sharpness 0.6-1.0, unless the prompt or reference clearly demands otherwise.
- music_volume: 0 unless music is requested (0.08-0.20 when requested).
- aspect_ratio: "${asp}".
- Match the reference video's pace, cut rhythm, caption and text style when a reference is provided.
- EVERY item the user wrote in the prompt must be addressed by some part of the plan. If something cannot be expressed through cuts, speed, zoom, shake, transitions, sfx, captions, text overlays, color grade or music, list it in unfulfilled with a one-line reason.
- If more than one raw video is provided, they are CLIPS: the first video is clip 0, the next clip 1, and so on in the given order. In every segment set 'clip' to that clip's index, and ALL times (segment start/end, caption chunk t0/t1, texts, sfx and hook times) are in seconds WITHIN that clip. The segments array order is the final output order: choose the best narrative order, which may use clips out of their given order. Each segment must stay inside one clip. With one video, use clip 0 everywhere (default).
- All times in seconds as plain numbers. Output only the JSON.`+(chosen?`\n\nIMPORTANT: The user has already chosen this hook line: "`+chosen+`" - use exactly this text as hook.text.`:'');
}

async function analyze(){
 const k=key();
 if(!state.raw)throw new Error('Pehle raw video daalo');
 if(!k)throw new Error('Pehle Google AI Studio key daalo (Settings mein)');
 const parts=[];
 const up=async(f,label,a,b)=>{prog(a,label);const j=await uploadToGemini(f,k,p=>prog(a+(b-a)*p,label+' '+Math.round(p*100)+'%'));const act=await waitActive(j.file.name,k);return{fileData:{fileUri:act.uri,mimeType:act.mimeType}};};
 const nClips=(state.clips&&state.clips.length>1)?state.clips.length:1;
 for(let i=0;i<nClips;i++){
   const f=nClips>1?state.clips[i].file:state.raw;
   parts.push(await up(f,'Clip '+(i+1)+'/'+nClips+' upload ho rahi hai…',2+i*16/nClips,2+(i+1)*16/nClips));
 }
 if(state.ref)parts.push(await up(state.ref,'Reference video upload…',18,30));
 prog(34,'AI dono videos aur prompt padh raha hai… (2-5 min lag sakte hain)');
 const r=await fetch(GEM+'/v1beta/models/'+encodeURIComponent($('model').value.trim()||'gemini-3.5-flash')+':generateContent',{method:'POST',headers:{'x-goog-api-key':k,'content-type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts:[...parts,{text:INSTR($('prompt').value.trim(),$('aspect').value,buildDNAText(),state.chosenHook)}]}],generationConfig:{temperature:0.35,responseMimeType:'application/json',responseSchema:SCHEMA}})});
 const j=await r.json();
 if(!r.ok)throw new Error((j.error&&j.error.message)||('AI error '+r.status));
 const cand=j.candidates&&j.candidates[0];
 const txt=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('');
 if(!txt)throw new Error('AI ne khaali jawab diya, dobara try karo');
 state.plan=JSON.parse(txt);
}

/* ---------- timeline mapping ---------- */
function buildMap(segs,dur,clipDurs,opts){
 opts=opts||{};
 const multi=!!(clipDurs&&clipDurs.length>1);
 let raw=(segs||[]).filter(s=>s&&s.end>s.start);
 if(opts.jumpCut){
   const jc=[];const N=opts.jumpCut,G=0.25;
   for(const s0 of raw){let a=s0.start,first=true;
     while(s0.end-a>N){jc.push({...s0,start:a,end:a+N,transition:first?s0.transition:'cut'});first=false;a+=N+G;}
     if(s0.end-a>0.4)jc.push({...s0,start:a,end:s0.end,transition:first?s0.transition:'cut'});
   }
   raw=jc;
 }
 if(opts.silence&&opts.silence.length){
   const out=[];
   for(const s0 of raw){
     const rs=opts.silence.filter(r=>r.clip===(s0.clip||0)).slice().sort((a,b)=>a.start-b.start);
     let cur=s0.start;
     for(const r of rs){
       if(r.end<=cur+0.05||r.start>=s0.end-0.05)continue;
       if(r.start>cur+0.15)out.push({...s0,start:cur,end:Math.min(r.start,s0.end)});
       cur=Math.max(cur,Math.min(r.end,s0.end));
       if(cur>=s0.end-0.05){cur=s0.end;break;}
     }
     if(s0.end-cur>0.15)out.push({...s0,start:cur,end:s0.end});
   }
   if(out.length)raw=out;
 }
 const exp=[];
 for(const s0 of raw){
   const sp=Math.max(0.25,Math.min(3,Number(s0.speed)||1));
   if((s0.ramp==='slow-fast'||s0.ramp==='fast-slow')&&(s0.end-s0.start)>=0.9){
     const d=(s0.end-s0.start),third=d/3;
     const f=s0.ramp==='slow-fast'?[0.65,1,1.5]:[1.5,1,0.65];
     for(let i=0;i<3;i++)exp.push({...s0,start:s0.start+i*third,end:s0.start+(i+1)*third,speed:Math.max(0.25,Math.min(3,sp*f[i])),transition:i===0?s0.transition:'cut'});
   }else exp.push(s0);
 }
 const kept=multi?exp:exp.slice().sort((a,b)=>a.start-b.start);
 const base=kept.length?kept:[{clip:0,start:0,end:multi?(clipDurs[0]||10):(dur||10),speed:1,zoom:1}];
 const M=base.map(s=>{const ci=multi?Math.max(0,Math.min(clipDurs.length-1,Math.round(Number(s.clip)||0))):0;const cd=(multi?clipDurs[ci]:dur)||s.end||10;const sp=Math.max(0.25,Math.min(3,Number(s.speed)||1));const fz=Math.max(0,Math.min(2,Number(s.freeze)||0));return{clip:ci,start:s.start,end:Math.min(s.end,cd),speed:sp,zoom:Math.max(1,Math.min(1.6,Number(s.zoom)||1)),shake:Math.max(0,Math.min(1,Number(s.shake)||0)),transition:s.transition,freeze:fz,rev:(s.reverse===true&&(Math.min(s.end,cd)-s.start)<=6)?1:0,fStart:0,fLen:(Math.min(s.end,cd)-s.start)/sp+fz};});
 let acc=0;M.forEach(s=>{s.fStart=acc;acc+=s.fLen;});
 if(!multi&&!M.some(s=>s.freeze>0)){const contiguous=M[0].start<0.2&&M.every((s,i)=>i===0||s.start-M[i-1].end<0.2);if(contiguous)M.forEach(s=>{s.fStart=s.start;});}
 const map=(t)=>{for(const s of M){if(t>=s.start-0.02&&t<=s.end+0.02)return s.fStart+(t-s.start)/s.speed;}if(t<M[0].start)return 0;const l=M[M.length-1];return l.fStart+l.fLen;};
 const mapClip=(ci,t)=>{for(const s of M){if(s.clip===(ci||0)&&t>=s.start-0.02&&t<=s.end+0.02)return s.fStart+(t-s.start)/s.speed;}return null;};
 return {segs:M,map,mapClip,total:acc};
}

/* ---------- caption style: presets, word highlight, hinglish fix, emoji ---------- */
const CAP_DEF={preset:'punchy',size:1,pos:'bottom',karaoke:true,hinglish:true,emoji:true};
const CAP_PRESETS={
 punchy:{font:'anton',fsBase:0.055,border:5,box:0},
 clean:{font:'mont',fsBase:0.042,border:3,box:1},
 boldbox:{font:'anton',fsBase:0.05,border:3,box:1}
};
function loadCapStyle(){try{return Object.assign({},CAP_DEF,JSON.parse(localStorage.getItem('lr_cap')||'{}'));}catch(e){return Object.assign({},CAP_DEF);}}
function saveCapStyle(){
 const s={
  preset:$('capPreset')?$('capPreset').value:'punchy',
  size:$('capSize')?(parseFloat($('capSize').value)||1):1,
  pos:$('capPos')?$('capPos').value:'bottom',
  karaoke:!!($('capKaraoke')&&$('capKaraoke').checked),
  hinglish:!!($('capHing')&&$('capHing').checked),
  emoji:!!($('capEmoji')&&$('capEmoji').checked)
 };
 try{localStorage.setItem('lr_cap',JSON.stringify(s));}catch(e){}
 return s;
}
function capStyle(){return $('capPreset')?saveCapStyle():loadCapStyle();}
const HING_FIX={krna:'karna',kr:'kar',krte:'karte',krta:'karta',krti:'karti',krke:'karke',krne:'karne',kro:'karo',krenge:'karenge',krnaa:'karna',hna:'haan',haina:'hai na',nai:'nahi',nhi:'nahi',ni:'nahi',nahii:'nahi',nii:'nahi',tm:'tum',ap:'aap',apko:'aap ko',aapko:'aap ko',mje:'mujhe',muje:'mujhe',hy:'hai',hn:'haan',yr:'yaar',fr:'phir',pr:'par',ldki:'ladki',kese:'kaise',aysa:'aisa',jyada:'zyada',esliye:'isliye',kyonki:'kyunki',kyuki:'kyunki',kyunke:'kyunki',bhut:'bahut',sabko:'sab ko',wrna:'warna',gya:'gaya',huya:'hua'};
function fixHinglish(t){
 return String(t).split(/(\s+)/).map(tok=>{
  if(!tok||/^\s+$/.test(tok))return tok;
  const m=tok.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
  if(!m||!m[2])return tok;
  let w=m[2];
  if(w.length>3&&/(.)\1{2,}$/u.test(w))w=w.replace(/(.)\1{2,}$/u,'$1');
  const rep=HING_FIX[w.toLowerCase()];
  return m[1]+(rep?rep:w)+m[3];
 }).join('');
}
const EMOJI_MAP=[['paisa','1f4b0'],['paise','1f4b0'],['rupay','1f4b0'],['rupaye','1f4b0'],['money','1f4b0'],['crore','1f4b8'],['ameer','1f4b8'],['rich','1f4b8'],['lakh','1f4b8'],['success','1f680'],['safalta','1f680'],['jeet','1f3c6'],['win','1f3c6'],['trophy','1f3c6'],['gym','1f4aa'],['fitness','1f4aa'],['workout','1f4aa'],['mehnat','1f4aa'],['body','1f4aa'],['zabardast','1f525'],['best','1f525'],['aag','1f525'],['fire','1f525'],['idea','1f4a1'],['dimag','1f4a1'],['brain','1f4a1'],['soch','1f914'],['sochna','1f914'],['think','1f914'],['khush','1f600'],['happy','1f600'],['smile','1f600'],['rona','1f62d'],['sad','1f62d'],['dukh','1f62d'],['pareshan','1f62d'],['padhai','1f4da'],['study','1f4da'],['book','1f4da'],['exam','1f4da'],['dhyan','26a0'],['warning','26a0'],['ruk','26a0'],['careful','26a0'],['shukriya','1f64f'],['thanks','1f64f'],['sahi','2705'],['perfect','2705'],['bilkul','2705'],['done','2705'],['subah','1f31e'],['morning','1f31e'],['raat','1f319'],['night','1f319'],['turant','26a1'],['fast','26a1'],['bijli','26a1'],['chai','2615'],['coffee','2615'],['time','23f0'],['samay','23f0'],['jaldi','23f0'],['late','23f0']];
function pickEmoji(text){
 const t=' '+String(text).toLowerCase()+' ';
 for(const [kw,code] of EMOJI_MAP){
  if(new RegExp('(^|[^\\p{L}\\p{N}])'+kw.replace(/ /g,'\\s+')+'($|[^\\p{L}\\p{N}])','u').test(t))return code;
 }
 return null;
}
let _meas=null;
function measCtx(){if(!_meas){_meas=document.createElement('canvas').getContext('2d');}return _meas;}
function wrapWords(text,fs,fam,TW,emoFactor){
 try{const ctx=measCtx();ctx.font=(fam==='anton'?'':'800 ')+fs+'px '+(fam==='anton'?'Anton':'Montserrat');}catch(e){}
 const raw=String(text).split(/\s+/).filter(Boolean);
 const gap=fs*0.28,maxW=TW*0.88*(emoFactor||1);
 const ws=raw.map(t=>({text:t,w:(function(){try{return measCtx().measureText(t).width;}catch(e){return t.length*fs*0.55;}})()}));
 const wid=a=>a.reduce((x,w)=>x+w.w,0)+gap*Math.max(0,a.length-1);
 const lines=[];let cur=[],acc=0;
 for(const w of ws){const add=cur.length?gap+w.w:w.w;
  if(cur.length&&acc+add>maxW){lines.push(cur);cur=[w];acc=w.w;}else{cur.push(w);acc+=add;}}
 if(cur.length)lines.push(cur);
 if(lines.length===2){
  let go=true;
  while(go&&lines[0].length>1){
   const last=lines[0][lines[0].length-1];
   const w0=wid(lines[0]),nw0=w0-last.w-gap,nw1=last.w+gap+wid(lines[1]);
   if(nw0>=nw1&&nw1<=maxW){lines[1].unshift(lines[0].pop());}else go=false;
  }
 }
 return lines;
}
function capYBase(TH,cs,nLines){
 const base=cs.pos==='top'?0.12:cs.pos==='center'?0.44:0.72;
 return Math.round(TH*(base-(Math.max(1,nLines)-1)*0.058));
}
function layoutCaptions(p,TW,TH){
 const cs=capStyle();
 const pr=CAP_PRESETS[cs.preset]||CAP_PRESETS.punchy;
 const fs=Math.max(14,Math.round(TH*pr.fsBase*(cs.size||1)));
 const draws=[],emojis=[];let budget=760;
 const chunks=((p.captions&&p.captions.chunks)||[]).filter(c=>c.f1>c.f0&&c.text).slice(0,500);
 for(const c of chunks){
  const lines=wrapWords(c.text,fs,pr.font,TW,c.emoji?0.76:1);
  const words=[];
  lines.forEach((ln,li)=>ln.forEach(w=>words.push({text:w.text,w:w.w,li})));
  const nL=lines.length,lineH=fs*1.12,y0=capYBase(TH,cs,nL);
  const tws=words.map(w=>Math.max(1,w.text.length)+1);
  const tot=tws.reduce((a,b)=>a+b,0),dur=c.f1-c.f0;
  let acc=c.f0;
  words.forEach((w,i)=>{w.t0=acc;w.t1=acc+dur*tws[i]/tot;acc=w.t1;});
  for(const li of Array.from(new Set(words.map(w=>w.li)))){
   const lw=words.filter(w=>w.li===li);
   const lwid=lw.reduce((a,w)=>a+w.w,0)+fs*0.28*(lw.length-1);
   let x=(TW-lwid)/2;
   for(const w of lw){w.x=x;w.y=y0+li*lineH;x+=w.w+fs*0.28;}
  }
  if(cs.karaoke&&words.length&&words.length<=6&&budget>=words.length*2+2){
   for(const w of words){
    draws.push({t0:c.f0,t1:c.f1,text:w.text,fs,font:pr.font,color:'0xFFFFFF',border:pr.border,box:0,x:w.x,y:w.y,fade:false});
    draws.push({t0:w.t0,t1:w.t1,text:w.text,fs,font:pr.font,color:'0xFFD60A',border:pr.border,box:0,x:w.x,y:w.y,fade:false});
    budget-=2;
   }
  }else{
   for(const li of Array.from(new Set(words.map(w=>w.li)))){
    const txt=words.filter(w=>w.li===li).map(w=>w.text).join(' ');
    if(!txt)continue;
    draws.push({t0:c.f0,t1:c.f1,text:txt,fs,font:pr.font,color:c.hl?'0xFFD60A':'0xFFFFFF',border:pr.border,box:pr.box,center:true,y:y0+li*lineH,fade:true});
   }
   budget-=2;
  }
  if(c.emoji&&budget>0&&words.length){
   const last=words[words.length-1];
   const ex=Math.min(TW-fs-4,last.x+last.w+fs*0.3);
   emojis.push({code:c.emoji,t0:c.f0,t1:c.f1,x:ex,y:y0+((nL-1)*lineH),fs:Math.max(20,Math.round(fs*1.05))});
   budget-=1;
  }
 }
 return {draws,emojis};
}
function fmtDrawK(o){
 if(!(o.t1>o.t0+0.05)||!o.text)return null;
 const font=o.font==='anton'?'/anton.ttf':'/mont.ttf';
 const x=o.center?'(w-text_w)/2':Math.round(o.x);
 const a=o.fade?`alpha='if(lt(t,${o.t0.toFixed(2)}+0.08),0,if(lt(t,${o.t1.toFixed(2)}-0.08),1,max(0,(${o.t1.toFixed(2)}-t)/0.08)))'`:'';
 const base=`drawtext=fontfile=${font}:text='${esc(o.text)}':fontsize=${Math.round(o.fs)}:fontcolor=${o.color}:borderw=${o.border}:bordercolor=black@0.85:box=${o.box?1:0}:boxcolor=0x0B0F1A@0.55:boxborderw=12:x=${x}:y=${Math.round(o.y)}:enable='between(t,${o.t0.toFixed(2)},${o.t1.toFixed(2)})'`;
 return a?base+':'+a:base;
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
function buildGraph(M,p,sfxList,whooshIdx,impactIdx,voIdx,musicIdx,emojiIdx){
 const w=state.w,h=state.h;
 const[TW,TH]=targetDims();
 const multi=!!M.multi;
 const segs=M.segs,n=segs.length;
 let g='';const labels=[];
 segs.forEach((s,i)=>{
   const ci=multi?s.clip:0;
   const z=s.zoom;
   let v=`[${ci}:v]trim=start=${s.start.toFixed(3)}:end=${s.end.toFixed(3)},setpts=(PTS-STARTPTS)/${s.speed.toFixed(4)}`;
   const shk=Number(s.shake)||0;
   if(shk>0.02){const A=Math.round(Math.min(1,shk)*30);v+=`,crop=iw-${2*A}:ih-${2*A}:x='${A}+${A}*sin(t*27)':y='${A}+${A}*cos(t*23)'`;}
   if(z>1.02){const sw=even(w*z),sh=even(h*z);v+=`,scale=${sw}:${sh}:flags=lanczos,crop=${even(w)}:${even(h)}`;}
   if(s.rev)v+=`,reverse`;
   const tr=s.transition;
   if(i>0&&tr==='flash')v+=`,fade=t=in:st=0:d=0.12:color=white`;
   else if(i>0&&tr==='fade')v+=`,fade=t=in:st=0:d=0.2:color=black`;
   if(s.freeze>0)v+=`,tpad=stop_mode=clone:stop_duration=${s.freeze.toFixed(2)}`;
   if(multi)v+=`,scale=${TW}:${TH}:force_original_aspect_ratio=increase,crop=${TW}:${TH}`;
   g+=v+`,setsar=1[v${i}];`;
   let a=`[${ci}:a]atrim=start=${s.start.toFixed(3)}:end=${s.end.toFixed(3)},asetpts=PTS-STARTPTS`;
   const tc=tempoChain(s.speed);if(tc)a+=','+tc;
   if(s.rev)a+=',areverse';
   g+=a+`[a${i}];`;
   labels.push(`[v${i}][a${i}]`);
 });
 g+=labels.join('')+`concat=n=${n}:v=1:a=1[cv][ca];`;
 const gr=p.grade||{};
 const holdTail=$('holdTail')&&$('holdTail').checked;
 g+=`[cv]${holdTail?'tpad=stop_mode=clone:stop_duration=0.6,':''}eq=brightness=${n3(gr.brightness||0)}:saturation=${n3(gr.saturation==null?1.15:gr.saturation)}:contrast=${n3(gr.contrast==null?1.08:gr.contrast)},unsharp=5:5:${n3(gr.sharpness==null?0.7:gr.sharpness)}[g1];`;
 g+=`[g1]scale=${TW}:${TH}:force_original_aspect_ratio=increase,crop=${TW}:${TH},setsar=1[g2];`;
 let cur='g2',idx=0;
 let capEmojis=[];
 if($('capToggle')&&$('capToggle').checked&&p.captions&&p.captions.enabled!==false){
   const L=layoutCaptions(p,TW,TH);
   for(const d of L.draws){
     const dd=fmtDrawK(d);
     if(!dd)continue;
     g+=`[${cur}]${dd}[c${idx}];`;cur='c'+idx;idx++;
   }
   capEmojis=L.emojis;
 }
 (p.texts||[]).slice(0,20).forEach((t,i)=>{
   if(!(t.f1>t.f0)||!t.text)return;
   const pos=t.position||'center';
   const y=pos==='top'?Math.round(TH*0.16):pos==='bottom'?Math.round(TH*0.85):Math.round(TH*0.45);
   const d=fmtDraw({t0:t.f0,t1:t.f1,text:t.text,hl:true,fs:Math.round(TH*0.075),font:'anton',y,border:8,box:0});
   if(!d)return;
   g+=`[${cur}]${d}[t${i}];`;cur='t'+i;
 });
 if(emojiIdx&&capEmojis&&capEmojis.length){
   capEmojis.forEach((e,i)=>{
     const ii=emojiIdx[e.code];
     if(ii==null)return;
     g+=`[${ii}:v]scale=${e.fs}:${e.fs}[es${i}];`;
     g+=`[${cur}][es${i}]overlay=x=${Math.round(e.x)}:y=${Math.round(e.y)}:enable='between(t,${e.t0.toFixed(2)},${e.t1.toFixed(2)})'[ev${i}];`;cur='ev'+i;
   });
 }
 g+=`[${cur}]null[vout];`;
 g+=`[ca]${holdTail?'apad=pad_dur=0.6,':''}loudnorm=I=-14:TP=-1.5:LRA=11,aformat=sample_rates=44100:channel_layouts=stereo[al];`;
 let aOut='al';
 if(sfxList&&sfxList.length){
   sfxList.forEach((s,i)=>{
     const idx=s.kind==='impact'?impactIdx:whooshIdx;
     g+=`[${idx}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.55,adelay=${Math.round(s.t*1000)}:all=1[s${i}];`;
   });
   g+=`[al]${sfxList.map((_,i)=>`[s${i}]`).join('')}amix=inputs=${sfxList.length+1}:duration=first:normalize=0[am];`;
   aOut='am';
 }
 const mv=parseFloat($('musVol').value)||0;
 if(state.music&&mv>0){
   g+=`[${musicIdx}:a]volume=${mv.toFixed(3)},aformat=sample_rates=44100:channel_layouts=stereo,apad[mm];`;
   if($('duckToggle')&&$('duckToggle').checked){
     g+=`[mm]asplit=2[m1][m2];[${aOut}][m1]sidechaincompress=threshold=0.06:ratio=6:attack=10:release=350[duck];[duck][m2]amix=inputs=2:duration=first:normalize=0[aout];`;
   }else{
     g+=`[${aOut}][mm]amix=inputs=2:duration=first:normalize=0[aout];`;
   }
 }else{g+=`[${aOut}]anull[aout];`;}
 let audio='aout';
 if(voIdx!=null&&voIdx>=0){
   g+=`[${voIdx}:a]loudnorm=I=-16:TP=-1.5:LRA=11,aformat=sample_rates=44100:channel_layouts=stereo,apad[vo];[aout][vo]amix=inputs=2:duration=first:normalize=0[aoutF];`;
   audio='aoutF';
 }
 return {graph:g.replace(/;+/g,';').replace(/;$/,''),audio,emojis:capEmojis};
}

/* ---------- SFX synth (on-device) ---------- */
function makeWav(samples,rate){
 const n=samples.length;const buf=new ArrayBuffer(44+n*2);const dv=new DataView(buf);
 const ws=(o,s)=>{for(let i=0;i<s.length;i++)dv.setUint8(o+i,s.charCodeAt(i));};
 ws(0,'RIFF');dv.setUint32(4,36+n*2,true);ws(8,'WAVE');ws(12,'fmt ');
 dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
 dv.setUint32(24,rate,true);dv.setUint32(28,rate*2,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);
 ws(36,'data');dv.setUint32(40,n*2,true);
 for(let i=0;i<n;i++){const v=Math.max(-1,Math.min(1,samples[i]));dv.setInt16(44+i*2,v*32767,true);}
 return new Uint8Array(buf);
}
function synthSfx(kind){
 const rate=44100;
 if(kind==='impact'){
   const len=Math.floor(rate*0.4);const out=new Float32Array(len);
   for(let i=0;i<len;i++){const t=i/rate;const env=Math.exp(-t*14);
     out[i]=(Math.sin(2*Math.PI*65*t)*0.9+Math.sin(2*Math.PI*130*t)*0.3+(i<200?(1-i/200):0)*0.5)*env*0.8;}
   return makeWav(out,rate);
 }
 const len=Math.floor(rate*0.45);const out=new Float32Array(len);let lp=0;
 for(let i=0;i<len;i++){const t=i/rate;const x=Math.random()*2-1;
   const k=0.04+0.3*Math.sin(Math.PI*Math.min(1,t/0.45));
   lp+=k*(x-lp);
   out[i]=lp*Math.sin(Math.PI*Math.min(1,t/0.45))*1.4;}
 return makeWav(out,rate);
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
async function saveHistory(blob,dims,durS,label){
 try{
  const rec={id:Date.now()+(label==='B'?1:0),ts:Date.now()+(label==='B'?1:0),size:blob.size,dims,dur:durS,blob,ver:label||'A',summary:(state.plan&&state.plan.summary)||''};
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
  $('histList').innerHTML=all.map(r=>`<div class="hist-item"><div class="hi-meta"><b>${escH(fmtDate(r.ts))}${r.ver?' · v'+escH(String(r.ver)):''}</b><span>${(r.size/1048576).toFixed(1)} MB${r.dims?' · '+r.dims:''}${r.dur?' · '+r.dur:''}</span></div><div class="hi-btns"><button class="mini" data-hd="${r.id}">Download</button><button class="mini ghost" data-hx="${r.id}" title="Delete">✕</button></div></div>`).join('');
 }catch(e){console.warn('history read fail',e);}
}
$('planView').addEventListener('change',e=>{try{if(e.target&&/^cap/.test(e.target.id||''))saveCapStyle();}catch(err){}});
$('histList').addEventListener('click',async e=>{
 const hd=e.target.closest('[data-hd]');
 if(hd){const r=await idbGet(Number(hd.dataset.hd));if(r&&r.blob){const u=URL.createObjectURL(r.blob);const a=document.createElement('a');a.href=u;a.download=r.ver?`life-reset-edit-v${r.ver}.mp4`:'life-reset-edit.mp4';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);}return;}
 const hx=e.target.closest('[data-hx]');
 if(hx){await idbDel(Number(hx.dataset.hx));renderHistory();}
});

/* ---------- thumbnail ---------- */
function makeThumb(url){
 return new Promise(res=>{
   const v=document.createElement('video');v.muted=true;v.preload='auto';v.src=url;
   v.onloadedmetadata=()=>{
     v.currentTime=Math.min(1,v.duration/3);
     v.onseeked=()=>{
       try{
         const c=document.createElement('canvas');c.width=v.videoWidth;c.height=v.videoHeight;
         c.getContext('2d').drawImage(v,0,0);
         c.toBlob(b=>{res(b);URL.revokeObjectURL(url);},'image/jpeg',0.9);
       }catch(e){res(null);}
     };
   };
   v.onerror=()=>res(null);
 });
}

async function doRender(p,label){
 if(!p)throw new Error('Pehle edit plan banao');
 if(!state.raw)throw new Error('Pehle raw video daalo');
 const clips=(state.clips&&state.clips.length>1)?state.clips:[{file:state.raw,dur:state.dur,w:state.w,h:state.h}];
 const multi=clips.length>1;
 for(const c of clips)if(c.file.size>650*1024*1024)msg('Badi file hai ('+c.name+') — render slow ya fail ho sakta hai. 10-15 min ki clip se start karo.',true);
 p.music_volume=parseFloat($('musVol').value)||0;
 prog(2,'Render engine load ho raha hai… (page kholna mat band karna)');
 const ff=await loadFF();
 prog(6,'Files load ho rahi hain…');
 for(let i=0;i<clips.length;i++){await ff.writeFile('clip'+i+'.mp4',new Uint8Array(await clips[i].file.arrayBuffer()));}
 if(state.music)await ff.writeFile('music.mp3',new Uint8Array(await state.music.arrayBuffer()));
 try{await ff.writeFile('mont.ttf',new Uint8Array(await (await fetch(CDN.mont)).arrayBuffer()));
     await ff.writeFile('anton.ttf',new Uint8Array(await (await fetch(CDN.anton)).arrayBuffer()));}
 catch(e){msg('Caption font load nahi hua, captions skip ho sakte hain',true);}
 if(!state.dur){let tot=0;for(const c of clips){if(!c.dur){const m=await probeMeta(c.file);c.dur=m.dur;}tot+=c.dur;}state.dur=tot;}
 const clipDurs=clips.map(c=>c.dur||0);
 let silenceRanges=[];
 if($('silenceCut')&&$('silenceCut').checked){
   for(let i=0;i<clips.length;i++){
     const rs=await detectSilence(ff,i);
     rs.forEach(r=>silenceRanges.push({clip:i,start:r.start,end:r.end}));
   }
   if(silenceRanges.length)prog(8,'Silence auto-cut: '+silenceRanges.length+' chup hisse hataye…');
 }
 const M=buildMap(p.segments||[],state.dur,multi?clipDurs:null,{silence:silenceRanges,jumpCut:($('jumpCut')&&$('jumpCut').value!=='off')?parseFloat($('jumpCut').value):0});
 M.multi=multi;
 const T=(ci,t)=>multi?M.mapClip(ci,t):M.map(t);
 const cs=capStyle();
 if(p.captions&&p.captions.chunks)for(const c of p.captions.chunks){if(cs.hinglish)c.text=fixHinglish(c.text||'');if(cs.emoji)c.emoji=pickEmoji(c.text||'');}
 try{await document.fonts.load('100px Anton');await document.fonts.load('800 100px Montserrat');}catch(e){}
 const cap=p.captions;
 if(cap&&cap.chunks){cap.chunks.forEach(c=>{c.f0=T(c.clip,c.t0);c.f1=T(c.clip,c.t1);});cap.chunks=cap.chunks.filter(c=>c.f0!=null&&c.f1>c.f0);}
 const texts=[...(p.texts||[])];
 if($('hookToggle')&&$('hookToggle').checked&&p.hook&&p.hook.text){
   const h0=T(p.hook.clip,Math.max(0,Number(p.hook.t0)||0));
   if(h0!=null)texts.unshift({clip:p.hook.clip,t0:h0,t1:Math.min(h0+3.5,h0+Math.max(0,(Number(p.hook.t1)||3)-(Number(p.hook.t0)||0))),text:p.hook.text,position:'top'});
 }
 p.texts=texts;
 texts.forEach(t=>{t.f0=T(t.clip,t.t0);t.f1=T(t.clip,t.t1);});
 p.texts=texts.filter(t=>t.f0!=null&&t.f1>t.f0);
 const sfxList=(p.sfx||[]).slice(0,12)
   .map(e=>({t:T(e.clip,Number(e.t)||0),kind:(e.kind==='impact'?'impact':'whoosh')}))
   .filter(e=>e.t!=null&&e.t>=0.1&&e.t<M.total-0.4);
 if(sfxList.length){
   await ff.writeFile('sfx_whoosh.wav',synthSfx('whoosh'));
   await ff.writeFile('sfx_impact.wav',synthSfx('impact'));
 }
 if(state.vo)await ff.writeFile('vo.webm',new Uint8Array(await state.vo.arrayBuffer()));
 let inIdx=1,musicIdx=-1,voIdx=-1,whooshIdx=-1,impactIdx=-1;
 if(state.music){musicIdx=inIdx++;}
 if(state.vo){voIdx=inIdx++;}
 if(sfxList.length){whooshIdx=inIdx++;impactIdx=inIdx++;}
 let emojiIdx=null,emojiCodes=[];
 if($('capToggle')&&$('capToggle').checked&&p.captions&&p.captions.enabled!==false&&cs.emoji){
   emojiCodes=Array.from(new Set((p.captions.chunks||[]).map(c=>c.emoji).filter(Boolean)));
   if(emojiCodes.length){
     for(const code of emojiCodes){try{await ff.writeFile('e_'+code+'.png',new Uint8Array(await (await fetch('./assets/emoji/'+code+'.png')).arrayBuffer()));}catch(e){}}
     emojiIdx={};for(const code of emojiCodes)emojiIdx[code]=inIdx++;
   }
 }
 const bg=buildGraph(M,p,sfxList,whooshIdx,impactIdx,voIdx,musicIdx,emojiIdx);
 const[TW,TH]=targetDims();
 const args=['-y'];
 for(let i=0;i<clips.length;i++)args.push('-i','clip'+i+'.mp4');
 if(musicIdx>=0)args.push('-i','music.mp3');
 if(voIdx>=0)args.push('-i','vo.webm');
 if(sfxList.length)args.push('-i','sfx_whoosh.wav','-i','sfx_impact.wav');
 for(const code of emojiCodes)args.push('-i','e_'+code+'.png');
 args.push('-filter_complex',bg.graph,'-map','[vout]','-map','['+bg.audio+']','-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-r','30','-c:a','aac','-b:a','192k','-ar','44100','final.mp4');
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
 $('downloadLink').href=url;$('downloadLink').download=`life-reset-edit-v${label||'A'}.mp4`;
 $('outRow').classList.remove('hidden');
 makeThumb(url).then(b=>{if(b){$('thumbBtn').href=URL.createObjectURL(b);}});
 const durS=(M.total+(($('holdTail')&&$('holdTail').checked)?0.6:0)).toFixed(1)+'s';
 saveHistory(blob,TW+'x'+TH,durS,label);
 prog(100,'Done! Neeche dekho, download, thumbnail ya caption copy karo.');
}

/* ---------- plan UI ---------- */
function escH(s){const d=document.createElement('div');d.textContent=String(s);return d.innerHTML;}
function showPlan(){
 const p=state.plan;const c=((p.captions&&p.captions.chunks)||[]).length;
 const n=(p.segments||[]).length;const t=(p.texts||[]).length;
 const dna=getDNA();
 const nClips=(state.clips&&state.clips.length>1)?state.clips.length:0;
 let h=`<p>${escH(p.summary||'Edit plan ready hai.')}</p><div class="chips">${nClips?`<span class="chip">${nClips} clips</span>`:''}<span class="chip">${n} segments</span><span class="chip">${c} caption lines</span><span class="chip">${t} text overlays</span>${(dna&&dna.count)?`<span class="chip">Style DNA · ${dna.count} renders</span>`:''}</div>`;
 if(p.hook&&p.hook.text)h+=`<div class="hook"><b>Hook line (pehle 3 sec):</b> ${escH(p.hook.text)}</div>`;
 if(p.unfulfilled&&p.unfulfilled.length)h+=`<div class="warn"><b>Prompt ke ye points is version mein render nahi hue:</b><ul>${p.unfulfilled.map(u=>'<li>'+escH(u)+'</li>').join('')}</ul></div>`;
 h+=`<label class="tog"><input type="checkbox" id="hookToggle" checked> Hook line pehle 3 sec dikhao</label><label class="tog"><input type="checkbox" id="capToggle" checked> Captions render karo</label><label class="tog"><input type="checkbox" id="duckToggle" checked> Music auto-ducking (bolne pe music neeche)</label><label class="tog">Music volume: <input type="range" id="musVol" min="0" max="0.4" step="0.01" value="${p.music_volume==null?0.12:p.music_volume}"></label><label class="tog"><input type="checkbox" id="abToggle"> A/B version: do alag versions banao (double time)</label><label class="tog"><input type="checkbox" id="silenceCut"> Silence auto-cut (chup wale hisse hatao)</label><label class="tog">Jump cut har: <select id="jumpCut" style="background:#0e1626;color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:8px;padding:2px 6px"><option value="off">off</option><option value="2">2 sec</option><option value="3">3 sec</option><option value="5">5 sec</option></select></label><label class="tog"><input type="checkbox" id="holdTail"> Last frame hold (end pe 0.6s freeze)</label><label class="tog">Caption style: <select id="capPreset" class="mini-sel"><option value="punchy">Punchy (Anton, yellow)</option><option value="clean">Clean (Montserrat, box)</option><option value="boldbox">Bold Box (Anton, box)</option></select></label><label class="tog">Caption size: <input type="range" id="capSize" min="0.6" max="1.6" step="0.05"></label><label class="tog">Caption position: <select id="capPos" class="mini-sel"><option value="top">Upar</option><option value="center">Beech</option><option value="bottom">Neeche</option></select></label><label class="tog"><input type="checkbox" id="capKaraoke"> Word-by-word highlight (bolte waqt word yellow)</label><label class="tog"><input type="checkbox" id="capHing"> Hinglish spelling auto-fix</label><label class="tog"><input type="checkbox" id="capEmoji"> Emoji auto-add (matlab wale word pe)</label>`;
 $('planView').innerHTML=h;
 const capS=loadCapStyle();
 const _sv=(id,v)=>{const el=$(id);if(el)el.value=v;};
 const _sc=(id,v)=>{const el=$(id);if(el)el.checked=v;};
 _sv('capPreset',capS.preset);_sv('capSize',capS.size);_sv('capPos',capS.pos);
 _sc('capKaraoke',capS.karaoke);_sc('capHing',capS.hinglish);_sc('capEmoji',capS.emoji);
 $('planSection').classList.remove('hidden');
 $('renderBtn').classList.remove('hidden');
 $('planSection').scrollIntoView({behavior:'smooth',block:'start'});
}

/* ---------- buttons ---------- */
$('autoBtn').addEventListener('click',async()=>{
 if(state.busy)return;
 if(!state.raw&&!(state.clips&&state.clips.length)){msg('Pehle video daalo, phir Auto Edit dabao.',true);return;}
 state.busy=true;$('autoBtn').disabled=true;msg('');
 try{
   msg('Auto Edit: plan AI se ban raha hai…');
   await analyze();
   showPlan();
   const sc=$('silenceCut');if(sc)sc.checked=true;
   msg('Plan ban gaya! Ab final reel render ho rahi hai…');
   $('renderBtn').click();
 }catch(e){msg(friendly(e),true);}
 finally{state.busy=false;$('autoBtn').disabled=false;}
});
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
 $('renderBtn').disabled=true;msg('');$('dnaAsk').classList.add('hidden');
 try{
   const ab=$('abToggle')&&$('abToggle').checked;
   await doRender(state.plan,'A');
   if(ab){
     msg('Version A ready. Ab Version B render ho rahi hai…');
     const pb=JSON.parse(JSON.stringify(state.plan));
     pb.segments=(pb.segments||[]).map(s=>({...s,speed:Math.min(1.6,(Number(s.speed)||1)*1.15)}));
     if(pb.grade){
       pb.grade.saturation=Math.min(1.6,(pb.grade.saturation==null?1.15:pb.grade.saturation)+0.08);
       pb.grade.contrast=(pb.grade.contrast==null?1.08:pb.grade.contrast)+0.03;
     }
     await doRender(pb,'B');
     prog(100,'Dono versions ready!');
   }
   msg(ab?'Ho gaya! Version A aur B dono neeche player/history mein hain.':'Ho gaya! Video neeche player mein hai.');
   $('dnaAsk').classList.remove('hidden');
 }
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
renderDNAStatus();

/* ---------- hook ideas (AI) ---------- */
const HOOK_SCHEMA={type:'ARRAY',items:{type:'STRING'}};
function renderHookIdeas(){
 const box=$('hookIdeas');
 if(!state.hookIdeas.length){box.innerHTML='';return;}
 box.innerHTML=state.hookIdeas.map((h,i)=>`<span class="chip hi-chip${state.chosenHook===h?' sel':''}" data-hi="${i}">${escH(h)}</span>`).join('');
}
$('hookIdeasBtn').addEventListener('click',async()=>{
 const btn=$('hookIdeasBtn');if(btn.disabled)return;btn.disabled=true;
 try{
   const k=key();
   if(!k)throw new Error('Pehle Google AI Studio key daalo (Settings mein)');
   const up=$('prompt').value.trim();
   if(!up)throw new Error('Pehle prompt likho — hook usi se banega');
   btn.textContent='AI hook soch raha hai…';msg('');
   const ctx=state.plan?('Video plan summary: '+(state.plan.summary||'')+'. Existing hook: '+((state.plan.hook&&state.plan.hook.text)||'none')+'. Opening captions: '+(((state.plan.captions&&state.plan.captions.chunks)||[]).slice(0,6).map(c=>c.text).join(' '))):'No edit plan yet; go only from the prompt below.';
   const r=await fetch(GEM+'/v1beta/models/'+encodeURIComponent($('model').value.trim()||'gemini-3.5-flash')+':generateContent',{method:'POST',headers:{'x-goog-api-key':k,'content-type':'application/json'},body:JSON.stringify({contents:[{role:'user',parts:[{text:'You write scroll-stopping Hinglish hook lines for the "Life Reset" self-improvement content brand: bright, punchy, motivational, specific. Context: '+ctx+'\nUser prompt: '+up+'\nWrite 5 different hook lines. Rules: each max 8 words, Hinglish in LATIN script only (never Devanagari), scroll-stopping, no personal/family/age information. Output only the JSON array of 5 strings.'}]}],generationConfig:{temperature:0.9,responseMimeType:'application/json',responseSchema:HOOK_SCHEMA}})});
   const j=await r.json();
   if(!r.ok)throw new Error((j.error&&j.error.message)||('AI error '+r.status));
   const cand=j.candidates&&j.candidates[0];
   const txt=cand&&cand.content&&cand.content.parts&&cand.content.parts.map(p=>p.text||'').join('');
   const arr=JSON.parse(txt);
   if(!Array.isArray(arr)||!arr.length)throw new Error('AI ne ideas nahi diye, dobara try karo');
   state.hookIdeas=arr.slice(0,5);renderHookIdeas();
   msg('5 hook ideas ready — tap karke choose karo');
 }catch(e){msg(friendly(e),true);}
 finally{btn.disabled=false;btn.textContent='Hook ideas le ao (AI)';}
});
$('hookIdeas').addEventListener('click',e=>{
 const c=e.target.closest('[data-hi]');if(!c)return;
 const h=state.hookIdeas[+c.dataset.hi];if(!h)return;
 if(state.plan&&state.plan.hook){state.plan.hook.text=h;showPlan();msg('Hook replace ho gayi: '+h);}
 else{state.chosenHook=h;renderHookIdeas();msg('Hook choose ho gayi — render pe ye use hogi');}
});

/* ---------- voice-over ---------- */
let mediaRec=null,voChunks=[],voStream=null;
$('voRec').addEventListener('click',async()=>{
 if(mediaRec&&mediaRec.state==='recording'){mediaRec.stop();return;}
 try{
   voStream=await navigator.mediaDevices.getUserMedia({audio:true});
   mediaRec=new MediaRecorder(voStream);voChunks=[];
   mediaRec.ondataavailable=ev=>{if(ev.data.size)voChunks.push(ev.data);};
   mediaRec.onstop=()=>{
     voStream.getTracks().forEach(t=>t.stop());
     const blob=new Blob(voChunks,{type:mediaRec.mimeType||'audio/webm'});
     if(blob.size>1000){state.vo=blob;$('voName').textContent='✔ Voice-over '+(blob.size/1024|0)+' KB';$('voRec').textContent='Dobara record karo';$('voClear').classList.remove('hidden');msg('Voice-over record ho gaya — render mein mix ho jayega');}
     else{msg('Recording bahut chhoti thi, dobara try karo',true);$('voRec').textContent='Voice-over record karo';}
   };
   mediaRec.start();$('voRec').textContent='Recording… rokne ke liye dobara dabao';msg('Recording chal rahi hai…');
 }catch(e){msg('Mic nahi mila: '+friendly(e),true);}
});
$('voClear').addEventListener('click',()=>{state.vo=null;$('voName').textContent='';$('voClear').classList.add('hidden');$('voRec').textContent='Voice-over record karo';});
