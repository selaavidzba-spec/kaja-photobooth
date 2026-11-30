import type { VisualEffect } from './types'
export function createPassThrough(): VisualEffect {
  return {init(){},reset(){},dispose(){},render(f,o){o.drawImage(f.source,0,0)}}
}
export function createRandom(): VisualEffect {
  let layer: HTMLCanvasElement, mask: HTMLCanvasElement
  return {
    init(w,h){layer=document.createElement('canvas'); mask=document.createElement('canvas'); layer.width=mask.width=w; layer.height=mask.height=h}, reset(){}, dispose(){},
    render(f,o){
      const {width:w,height:h}=f
      o.save(); o.filter='saturate(0.88) contrast(0.91) brightness(1.06)'; o.drawImage(f.source,0,0); o.filter='none'; o.fillStyle='rgba(125,175,220,.075)'; o.fillRect(0,0,w,h)
      const lm=f.face?.landmarks
      if(lm?.length){
        const ids=[10,152,234,454,127,356,172,397]; const pts=ids.map(i=>lm[i]).filter(Boolean)
        const xs=pts.map(p=>p.x*w), ys=pts.map(p=>p.y*h)
        const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2
        const rx=Math.max(12,(Math.max(...xs)-Math.min(...xs))*.61),ry=Math.max(16,(Math.max(...ys)-Math.min(...ys))*.59)
        const c=layer.getContext('2d')!,m=mask.getContext('2d')!
        c.clearRect(0,0,w,h); c.filter=`blur(${Math.max(10,rx*.32)}px)`; c.drawImage(f.source,0,0); c.filter='none'; c.fillStyle='rgba(245,248,250,.52)'; c.fillRect(0,0,w,h)
        m.clearRect(0,0,w,h); m.save(); m.translate(x,y); m.scale(rx,ry); const g=m.createRadialGradient(0,0,.55,0,0,1); g.addColorStop(0,'white');g.addColorStop(1,'transparent');m.fillStyle=g;m.fillRect(-1,-1,2,2);m.restore()
        c.globalCompositeOperation='destination-in';c.drawImage(mask,0,0);c.globalCompositeOperation='source-over';o.drawImage(layer,0,0)
        o.translate(x,y); const k=rx/75; o.scale(k,k); o.strokeStyle='rgba(65,65,65,.8)';o.fillStyle='rgba(65,65,65,.8)';o.lineWidth=2.2; o.beginPath();o.moveTo(-25,-18);o.quadraticCurveTo(0,-43,25,-18);o.quadraticCurveTo(0,7,-25,-18);o.stroke();o.beginPath();o.arc(0,-18,9,0,Math.PI*2);o.stroke();o.beginPath();o.moveTo(-23,4);o.lineTo(23,-40);o.stroke();o.textAlign='center';o.font='12px Arial';o.fillText('Sensitive content',0,17);o.font='7px Arial';o.fillText('This photo may contain graphic or violent content',0,32,145)
      }
      o.restore()
    }
  }
}
