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
      o.save(); o.drawImage(f.source,0,0);
      // Pixel grading works on Safari even without CanvasRenderingContext2D.filter.
      const graded=o.getImageData(0,0,w,h), d=graded.data;
      for(let i=0;i<d.length;i+=4){const l=.299*d[i]+.587*d[i+1]+.114*d[i+2];for(let j=0;j<3;j++){const v=l+(d[i+j]-l)*.88;d[i+j]=(v-128)*1.12+142+(j===0?4:j===2?-3:0)}}
      o.putImageData(graded,0,0)
      const lm=f.face?.landmarks
      if(lm?.length || f.manualFace){
        const ids=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
        const pts=ids.map(i=>lm?.[i]).filter((p):p is NonNullable<typeof p>=>!!p)
        const xs=pts.map(p=>p.x*w),ys=pts.map(p=>p.y*h)
        const x=f.manualFace?f.manualFace.x*w:(Math.min(...xs)+Math.max(...xs))/2
        const y=f.manualFace?f.manualFace.y*h:(Math.min(...ys)+Math.max(...ys))/2
        const rx=pts.length?Math.max(18,(Math.max(...xs)-Math.min(...xs))*1.02):w*.16
        const ry=pts.length?Math.max(24,(Math.max(...ys)-Math.min(...ys))*.96):h*.28
        const c=layer.getContext('2d')!,m=mask.getContext('2d')!
        // Downsample then upscale for a strong blur on all mobile browsers.
        const sw=Math.max(2,Math.round(w/Math.max(18,rx*.55))),sh=Math.max(2,Math.round(h/Math.max(18,rx*.55)));
        m.clearRect(0,0,w,h);m.imageSmoothingEnabled=true;m.drawImage(o.canvas,0,0,sw,sh);
        c.clearRect(0,0,w,h);c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(mask,0,0,sw,sh,0,0,w,h);
        c.fillStyle='rgba(255,255,255,.76)';c.fillRect(0,0,w,h);
        m.clearRect(0,0,w,h);m.save();m.translate(x,y);m.scale(rx,ry);
        const g=m.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'white');g.addColorStop(.38,'white');g.addColorStop(.60,'rgba(255,255,255,.98)');g.addColorStop(.78,'rgba(255,255,255,.55)');g.addColorStop(.92,'rgba(255,255,255,.10)');g.addColorStop(1,'transparent');m.fillStyle=g;m.fillRect(-1,-1,2,2);m.restore();
        c.globalCompositeOperation='destination-in';c.drawImage(mask,0,0);c.globalCompositeOperation='source-over';o.drawImage(layer,0,0);
        o.translate(x,y);const k=Math.min(rx/105,ry/120);o.scale(k,k);o.strokeStyle='rgba(75,70,66,.68)';o.fillStyle='rgba(75,70,66,.68)';o.lineWidth=1.8;o.lineCap='round';o.lineJoin='round';
        o.beginPath();o.moveTo(-30,-28);o.quadraticCurveTo(0,-63,30,-28);o.quadraticCurveTo(0,7,-30,-28);o.stroke();o.beginPath();o.arc(0,-28,12,0,Math.PI*2);o.stroke();o.beginPath();o.moveTo(-25,-4);o.lineTo(25,-53);o.stroke();
        o.textAlign='center';o.font='10px Arial';o.fillText('Sensitive content',0,10);o.font='8px Arial';o.fillText('This photo may contain graphic or violent content',0,43,170);
      }
      o.restore()
    }
  }
}
