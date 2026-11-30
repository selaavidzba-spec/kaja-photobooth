import layout from './slots.json'
export const slots=layout.slots
export const CW=layout.width, CH=layout.height
export function loadImage(src:string):Promise<HTMLImageElement>{return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=src})}
let assets:Promise<HTMLImageElement[]>|undefined
export async function renderCollage(canvas:HTMLCanvasElement,photos:(HTMLImageElement|null)[]){
  const a=await (assets??=Promise.all(['/collage/template-original.png',...slots.map((_,i)=>`/collage/mask-${i+1}.png`)].map(loadImage)))
  canvas.width=CW;canvas.height=CH;const c=canvas.getContext('2d')!;c.drawImage(a[0],0,0,CW,CH)
  const tmp=document.createElement('canvas');tmp.width=CW;tmp.height=CH;const t=tmp.getContext('2d')!;t.imageSmoothingQuality="high";c.imageSmoothingQuality="high"
  photos.forEach((im,i)=>{if(!im)return;const p=slots[i].map(([x,y])=>[x*CW,y*CH]);const [a0,b,,d]=p;const w=Math.hypot(b[0]-a0[0],b[1]-a0[1]),h=Math.hypot(d[0]-a0[0],d[1]-a0[1]);t.clearRect(0,0,CW,CH);t.save();t.transform((b[0]-a0[0])/w,(b[1]-a0[1])/w,(d[0]-a0[0])/h,(d[1]-a0[1])/h,a0[0],a0[1]);const s=Math.max((w+8)/im.naturalWidth,(h+8)/im.naturalHeight);const iw=im.naturalWidth*s,ih=im.naturalHeight*s;t.drawImage(im,(w-iw)/2,(h-ih)/2,iw,ih);t.restore();t.globalCompositeOperation='destination-in';t.drawImage(a[i+1],0,0,CW,CH);t.globalCompositeOperation='source-over';c.drawImage(tmp,0,0,CW,CH)})
}
