'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useWebcam } from '@/hooks/use-webcam'
import { EFFECTS } from '@/lib/effects'
import { EffectEngine, type EngineStatus } from '@/lib/effects/engine'
import { GestureController, type HandTrackingStatus } from './gesture-controller'
import type { GestureEvent } from '@/lib/gestures/interpreter'
import { loadImage, renderCollage, slots, CW, CH } from '@/lib/collage/render'

export function PhotoBooth(){
 const video=useRef<HTMLVideoElement>(null), canvas=useRef<HTMLCanvasElement>(null), collage=useRef<HTMLCanvasElement>(null), file=useRef<HTMLInputElement>(null), engine=useRef<EffectEngine|null>(null)
 const camera=useWebcam(video), active=camera.status==='active'
 const [index,setIndex]=useState(0), [hand,setHand]=useState(false), [handStatus,setHandStatus]=useState<HandTrackingStatus>('off')
 const [image,setImage]=useState<HTMLImageElement|null>(null), [shot,setShot]=useState<string|null>(null), [count,setCount]=useState<number|null>(null), [flash,setFlash]=useState(0), [error,setError]=useState('')
 const [photos,setPhotos]=useState<(HTMLImageElement|null)[]>([null,null,null,null,null]), [slot,setSlot]=useState(0), [framing,setFraming]=useState(false)
 const [series,setSeries]=useState<string[]>([]), [pending,setPending]=useState(false)
 const [tap,setTap]=useState(-1)
 const [engineStatus,setEngineStatus]=useState<EngineStatus|null>(null)
 const isCollage=index===5, ready=active||!!image
 const latest=useRef({index,image}); latest.current={index,image}
 useEffect(()=>{if(!ready||!video.current||!canvas.current)return;const e=new EffectEngine(video.current,canvas.current,setEngineStatus);engine.current=e;e.setEffect(latest.current.index);e.setImage(latest.current.image);e.start();return()=>{e.dispose();engine.current=null}},[ready])
 useEffect(()=>{engine.current?.setEffect(index);setShot(null);setSeries([]);setPending(false);setCount(null);setFraming(false)},[index])
 useEffect(()=>{engine.current?.setImage(image);setShot(null)},[image])
 useEffect(()=>{if(isCollage&&collage.current)void renderCollage(collage.current,photos).catch(()=>setError('Collage template could not load.'))},[isCollage,photos])
 const insert=useCallback((im:HTMLImageElement)=>{setPhotos(p=>p.map((v,i)=>i===slot?im:v));const next=photos.findIndex((v,i)=>!v&&i!==slot);setSlot(next<0?(slot+1)%slots.length:next)},[photos,slot])
 const start=useCallback(()=>{if(count!==null||pending)return;setError('');if(isCollage){if(!active){void camera.start();setFraming(true);return}setImage(null);if(!framing){setFraming(true);return}}else{setSeries([]);setImage(null);if(!active){setPending(true);void camera.start();return}}setShot(null);setCount(3)},[isCollage,active,framing,camera.start,count,pending])
 useEffect(()=>{if(!pending)return;if(active){setPending(false);setCount(3)}else if(!['idle','requesting'].includes(camera.status)){setPending(false);setError('Camera unavailable. Please allow camera access and try again.')}},[pending,active,camera.status])
 const cancel=useCallback(()=>{setCount(null);setPending(false);setSeries([]);setFraming(false)},[])
 useEffect(()=>{if(count===null)return;const timer=window.setTimeout(()=>{if(count>1){setCount(count-1);return}try{const c=canvas.current,v=video.current;if(!c||!c.width||!c.height||!v||v.readyState<2||!v.videoWidth||!engine.current?.hasFrame())throw new Error('Camera not ready');const src=c.toDataURL('image/png');if(src==='data:,')throw new Error('Empty frame');setFlash(v=>v+1);if(isCollage){setCount(null);setFraming(false);void loadImage(src).then(insert).catch(()=>setError('Capture failed.'))}else{const next=[...series,src];setSeries(next);if(next.length===4){setCount(null);setShot(src)}else setCount(3)}}catch{setCount(null);setFraming(false);setError('Camera frame unavailable. Tap the camera to try again.')}},1000);return()=>clearTimeout(timer)},[count,isCollage,insert,series])
 const gesture=useCallback((g:GestureEvent)=>{if(!hand)return;if(g==='next'||g==='previous'){if(count!==null)return;setIndex(i=>(i+(g==='next'?1:5))%6)}else if(g==='capture')start();else cancel()},[hand,count,start,cancel])
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.target as HTMLElement).closest('button,input,a'))return;if(count!==null&&e.key!=='Escape')return;if(e.key==='ArrowRight')setIndex(i=>(i+1)%6);if(e.key==='ArrowLeft')setIndex(i=>(i+5)%6);if(e.key==='Escape')cancel();if(e.code==='Space'){e.preventDefault();start()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[start,cancel,count])
 async function upload(f?:File){if(!f||count!==null||pending)return;setSeries([]);setError('');const url=URL.createObjectURL(f);try{const im=await loadImage(url);if(isCollage)insert(im);else setImage(im)}catch{setError('Unable to open this image. Try PNG, JPEG or WebP.')}finally{URL.revokeObjectURL(url)}}
 const [strip,setStrip]=useState<string|null>(null)
 useEffect(()=>{setStrip(null);if(series.length!==4)return;let cancelled=false;void (async()=>{const images=await Promise.all(series.map(loadImage));const c=document.createElement('canvas');c.width=760;c.height=2490;const ctx=c.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);try{await document.fonts.load('48px "Instrument Serif"');await document.fonts.load('italic 48px "Instrument Serif"')}catch{}ctx.fillStyle='#000';ctx.font='48px "Instrument Serif", serif';const parts=['KA','J','A'];const widths=parts.map((p,i)=>{ctx.font=`${i===1?'italic ':''}48px "Instrument Serif", serif`;return ctx.measureText(p).width});let x=(760-widths.reduce((a,b)=>a+b,0))/2;parts.forEach((p,i)=>{ctx.font=`${i===1?'italic ':''}48px "Instrument Serif", serif`;ctx.fillText(p,x,62);x+=widths[i]});images.forEach((im,i)=>{const w=704,h=528,scale=Math.max(w/im.width,h/im.height),y=90+i*578;ctx.save();ctx.beginPath();ctx.rect(28,y,w,h);ctx.clip();ctx.drawImage(im,28+(w-im.width*scale)/2,y+(h-im.height*scale)/2,im.width*scale,im.height*scale);ctx.restore()});ctx.font='30px "Instrument Serif", serif';ctx.textAlign='center';ctx.fillText("KAJA's photobooth",380,2435);ctx.font='22px "Instrument Serif", serif';ctx.fillText('four moments of you',380,2465);if(!cancelled)setStrip(c.toDataURL('image/png'))})().catch(()=>{if(!cancelled)setError('Unable to prepare photo strip.')});return()=>{cancelled=true}},[series])
 function download(src?:string){const result=src||(isCollage?collage.current?.toDataURL('image/png'):strip||shot||(ready?canvas.current?.toDataURL('image/png'):null));if(!result)return;const a=document.createElement('a');a.href=result;a.download=`KAJA-${EFFECTS[index].name.replaceAll(' ','-')}-${Date.now()}.png`;document.body.appendChild(a);a.click();a.remove()}
 function select(i:number){if(count!==null||pending)return;setSeries([]);setIndex(i);setShot(null);setTap(i);window.setTimeout(()=>setTap(-1),650)}
 function toggle(){setHand(v=>!v);if(!hand&&!active)void camera.start()}
 return <main className="kaja">
  <div className="kaja-logo top">KA<em>J</em>A</div><div className="kaja-logo bottom">KA<em>J</em>A</div>
  <section className="kaja-center" aria-label="KAJA photo booth">
   <div className="kaja-frame">
    <div className="kaja-preview">
     <video ref={video} muted playsInline autoPlay className="kaja-hidden-video"/>
     <canvas ref={canvas} onPointerDown={e=>{if(index!==4||!ready)return;const r=e.currentTarget.getBoundingClientRect();engine.current?.setManualFace((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}} className="kaja-canvas" style={{visibility:ready&&(!isCollage||framing)?'visible':'hidden'}}/>
     {shot&&!isCollage&&<img className="kaja-canvas" src={shot} alt="Captured photograph"/>}
     {isCollage&&<div className="kaja-collage" style={{visibility:framing?'hidden':'visible'}}><canvas ref={collage}/><svg viewBox={`0 0 ${CW} ${CH}`} aria-label="Collage photo slots">{slots.map((p,i)=><polygon key={i} points={p.map(([x,y])=>`${x*CW},${y*CH}`).join(' ')} fill="transparent" stroke={slot===i?'#2400ff':'transparent'} strokeWidth="2" strokeDasharray="5 4" role="button" tabIndex={0} aria-label={`Photo slot ${i+1}`} onClick={()=>setSlot(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSlot(i)}}}/>)}</svg></div>}
     {!ready&&(!isCollage||framing)&&<div className="kaja-message"><button onClick={()=>void camera.start()}>{camera.status==='requesting'?'waiting for camera…':'enable camera'}</button>{!['idle','requesting'].includes(camera.status)&&<small>Camera: {camera.status}. You can upload a photo instead.</small>}</div>}
     {count!==null&&<div className="kaja-count">{count}</div>}{flash>0&&<div key={flash} className="kaja-flash"/>}
    </div>
    <div className="kaja-controls">
     <button className="kaja-round upload" aria-label="Upload photograph" title="Upload photograph" disabled={count!==null||pending} onClick={()=>file.current?.click()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3.5" width="18" height="17" rx="3"/><circle cx="8.5" cy="9" r="1.7"/><path d="m4 17 5-5 4 4 3-3 4 4"/></svg></button>
     <input ref={file} type="file" accept="image/*" hidden onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>
     <button className="kaja-round shutter" aria-label="Take photograph" title="Take photograph" disabled={count!==null||pending} onClick={start}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d="M5 7h3l1.6-2.5h4.8L16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="3.7"/></svg></button>
     {(image||shot)&&!isCollage&&<button className="kaja-live" onClick={()=>{setImage(null);setShot(null);setSeries([]);if(!active)void camera.start()}}>live</button>}
     {!isCollage&&count!==null&&<span className="kaja-progress">{series.length+1}/4</span>}
    </div>
   </div>
   <nav className="kaja-effects" aria-label="Effects">{EFFECTS.map((e,i)=><button key={e.id} data-tap={tap===i} aria-pressed={index===i} onClick={()=>select(i)}><span>{e.name}</span></button>)}</nav>
   <button className="kaja-download" onClick={()=>download()} disabled={(!ready&&!isCollage)||count!==null||pending||(series.length===4&&!strip)}>download</button>
   {!isCollage&&series.length===4&&<div className="kaja-strip-result">{strip?<><img src={strip} alt="Four photograph strip"/><button onClick={()=>download(strip)}>download strip</button><div className="kaja-individual">{series.map((src,i)=><button key={i} onClick={()=>download(src)}>photo {i+1}</button>)}</div></>:<small>Preparing photo strip…</small>}</div>}
   {count!==null&&<button className="kaja-note" onClick={cancel}>cancel</button>}
   {isCollage&&<small className="kaja-note">slot {slot+1} / {slots.length} · select a slot, upload or take a photo</small>}
   {index===4&&ready&&<small className="kaja-note">{engineStatus?.faceFound?"Click face to adjust blur":"Face not detected? Click the centre of the face."} <button onClick={()=>engine.current?.clearManualFace()}>auto</button></small>}
   {error&&<small role="alert" className="kaja-note">{error}</small>}
  </section>
  <aside className="kaja-gestures"><div className="kaja-toggle-row"><span>HAND TRACKING</span><button role="switch" aria-checked={hand} aria-label="Hand tracking" className="kaja-toggle" onClick={toggle}><span/></button></div><div>Open hand swipe left<br/>Open hand swipe right<br/>Victory sign<br/>Closed fist</div>{hand&&handStatus!=='ready'&&<small>{handStatus==='error'?'Tracking unavailable': 'Loading tracking…'}</small>}</aside>
  <GestureController videoRef={video} enabled={hand&&active} paused={false} previewAspect={4/3} onGesture={gesture} onHand={()=>{}} onStatus={setHandStatus}/>
 </main>
}
