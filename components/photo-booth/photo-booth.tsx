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
 const [engineStatus,setEngineStatus]=useState<EngineStatus|null>(null)
 const isCollage=index===5, ready=active||!!image
 const latest=useRef({index,image}); latest.current={index,image}
 useEffect(()=>{if(!ready||!video.current||!canvas.current)return;const e=new EffectEngine(video.current,canvas.current,setEngineStatus);engine.current=e;e.setEffect(latest.current.index);e.setImage(latest.current.image);e.start();return()=>{e.dispose();engine.current=null}},[ready])
 useEffect(()=>{engine.current?.setEffect(index);setShot(null);setCount(null);setFraming(false)},[index])
 useEffect(()=>{engine.current?.setImage(image);setShot(null)},[image])
 useEffect(()=>{if(isCollage&&collage.current)void renderCollage(collage.current,photos).catch(()=>setError('Collage template could not load.'))},[isCollage,photos])
 const insert=useCallback((im:HTMLImageElement)=>{setPhotos(p=>p.map((v,i)=>i===slot?im:v));const next=photos.findIndex((v,i)=>!v&&i!==slot);setSlot(next<0?(slot+1)%slots.length:next)},[photos,slot])
 const start=useCallback(()=>{if(isCollage){if(!active){void camera.start();setFraming(true);return}setImage(null);if(!framing){setFraming(true);return}}else if(!ready){void camera.start();return}setShot(null);setCount(c=>c===null?3:c)},[isCollage,active,ready,framing,camera.start])
 const cancel=useCallback(()=>{setCount(null);setFraming(false)},[])
 useEffect(()=>{if(count===null)return;const timer=window.setTimeout(()=>{if(count>1){setCount(count-1);return}const src=canvas.current?.toDataURL('image/png');setCount(null);setFraming(false);setFlash(v=>v+1);if(src){if(isCollage)void loadImage(src).then(insert).catch(()=>setError('Capture failed.'));else setShot(src)}},1000);return()=>clearTimeout(timer)},[count,isCollage,insert])
 const gesture=useCallback((g:GestureEvent)=>{if(!hand)return;if(g==='next'||g==='previous'){if(count!==null)return;setIndex(i=>(i+(g==='next'?1:5))%6)}else if(g==='capture')start();else cancel()},[hand,count,start,cancel])
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.target as HTMLElement).closest('button,input,a'))return;if(e.key==='ArrowRight')setIndex(i=>(i+1)%6);if(e.key==='ArrowLeft')setIndex(i=>(i+5)%6);if(e.key==='Escape')cancel();if(e.code==='Space'){e.preventDefault();start()}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[start,cancel])
 async function upload(f?:File){if(!f)return;setError('');const url=URL.createObjectURL(f);try{const im=await loadImage(url);if(isCollage)insert(im);else setImage(im)}catch{setError('Unable to open this image. Try PNG, JPEG or WebP.')}finally{URL.revokeObjectURL(url)}}
 function download(){const src=isCollage?collage.current?.toDataURL('image/png'):shot||(ready?canvas.current?.toDataURL('image/png'):null);if(!src)return;const a=document.createElement('a');a.href=src;a.download=`KAJA-${EFFECTS[index].name.replaceAll(' ','-')}-${Date.now()}.png`;a.click()}
 function select(i:number){setIndex(i);setShot(null)}
 function toggle(){setHand(v=>!v);if(!hand&&!active)void camera.start()}
 return <main className="kaja">
  <div className="kaja-logo top">KA<em>J</em>A</div><div className="kaja-logo bottom">KA<em>J</em>A</div>
  <section className="kaja-center" aria-label="KAJA photo booth">
   <div className="kaja-frame">
    <div className="kaja-preview">
     <video ref={video} muted playsInline className="kaja-hidden-video"/>
     <canvas ref={canvas} onPointerDown={e=>{if(index!==4||!ready)return;const r=e.currentTarget.getBoundingClientRect();engine.current?.setManualFace((e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height)}} className="kaja-canvas" style={{visibility:ready&&(!isCollage||framing)?'visible':'hidden'}}/>
     {shot&&!isCollage&&<img className="kaja-canvas" src={shot} alt="Captured photograph"/>}
     {isCollage&&<div className="kaja-collage" style={{visibility:framing?'hidden':'visible'}}><canvas ref={collage}/><svg viewBox={`0 0 ${CW} ${CH}`} aria-label="Collage photo slots">{slots.map((p,i)=><polygon key={i} points={p.map(([x,y])=>`${x*CW},${y*CH}`).join(' ')} fill="transparent" stroke={slot===i?'#2400ff':'transparent'} strokeWidth="2" strokeDasharray="5 4" role="button" tabIndex={0} aria-label={`Photo slot ${i+1}`} onClick={()=>setSlot(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSlot(i)}}}/>)}</svg></div>}
     {!ready&&(!isCollage||framing)&&<div className="kaja-message"><button onClick={()=>void camera.start()}>{camera.status==='requesting'?'waiting for camera…':'enable camera'}</button>{!['idle','requesting'].includes(camera.status)&&<small>Camera: {camera.status}. You can upload a photo instead.</small>}</div>}
     {count!==null&&<div className="kaja-count">{count}</div>}{flash>0&&<div key={flash} className="kaja-flash"/>}
    </div>
    <div className="kaja-controls">
     <button className="kaja-round upload" aria-label="Upload photograph" title="Upload photograph" onClick={()=>file.current?.click()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="2"/><path d="m3 17 6-5 4 4 3-3 5 5"/></svg></button>
     <input ref={file} type="file" accept="image/*" hidden onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>
     <button className="kaja-round shutter" aria-label="Take photograph" title="Take photograph" onClick={start}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 7h5l2-3h4l2 3h5v13H3z"/><circle cx="12" cy="13" r="4"/></svg></button>
     {(image||shot)&&!isCollage&&<button className="kaja-live" onClick={()=>{setImage(null);setShot(null);if(!active)void camera.start()}}>live</button>}
    </div>
   </div>
   <nav className="kaja-effects" aria-label="Effects">{EFFECTS.map((e,i)=><button key={e.id} aria-pressed={index===i} onClick={()=>select(i)}><span>{e.name}</span></button>)}</nav>
   <button className="kaja-download" onClick={download} disabled={!ready&&!isCollage}>download</button>
   {isCollage&&<small className="kaja-note">slot {slot+1} / {slots.length} · select a slot, upload or take a photo</small>}
   {index===4&&ready&&<small className="kaja-note">{engineStatus?.faceFound?"Click face to adjust blur":"Face not detected? Click the centre of the face."} <button onClick={()=>engine.current?.clearManualFace()}>auto</button></small>}
   {error&&<small role="alert" className="kaja-note">{error}</small>}
  </section>
  <aside className="kaja-gestures"><div className="kaja-toggle-row"><span>HAND TRACKING</span><button role="switch" aria-checked={hand} aria-label="Hand tracking" className="kaja-toggle" onClick={toggle}><span/></button></div><div>Open hand swipe left<br/>Open hand swipe right<br/>Victory sign<br/>Closed fist</div>{hand&&handStatus!=='ready'&&<small>{handStatus==='error'?'Tracking unavailable': 'Loading tracking…'}</small>}</aside>
  <GestureController videoRef={video} enabled={hand&&active} paused={false} previewAspect={4/3} onGesture={gesture} onHand={()=>{}} onStatus={setHandStatus}/>
 </main>
}
