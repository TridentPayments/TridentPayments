// Generate local image derivatives from the original photo and supplied brand artwork.
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const file = p => fileURLToPath(new URL(p,root));
// Remove the light ink from a tightly bounded shirt region, not the person or scene.
// Interpolate each masked pixel from the nearest unprinted fabric in four directions.
async function removePrint(input, bounds, output, overlays = []) {
  const {data,info} = await sharp(input).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const {width:w,height:h,channels:c}=info;
  const [x0,y0,x1,y1] = bounds.map((v,i)=>Math.round(v*(i%2?h:w)));
  const rw=x1-x0,rh=y1-y0, n=rw*rh;
  const seed=new Uint8Array(n), mask=new Uint8Array(n);
  const at=(x,y)=>((y+y0)*w+x+x0)*c;
  for(let y=0;y<rh;y++)for(let x=0;x<rw;x++){
    const k=at(x,y); const lo=Math.min(data[k],data[k+1],data[k+2]), hi=Math.max(data[k],data[k+1],data[k+2]);
    if(lo>51 && hi-lo<55)seed[y*rw+x]=1;
  }
  const rad=Math.max(3,Math.round(w/380));
  let ink=0;
  for(let y=0;y<rh;y++)for(let x=0;x<rw;x++)if(seed[y*rw+x]){
    ink++;
    for(let dy=-rad;dy<=rad;dy++)for(let dx=-rad;dx<=rad;dx++){
      if(dx*dx+dy*dy>rad*rad)continue; const xx=x+dx,yy=y+dy;
      if(xx>=0&&xx<rw&&yy>=0&&yy<rh)mask[yy*rw+xx]=1;
    }
  }
  if(!ink)throw Error('No shirt print identified in original image');
  const copy=Buffer.from(data), dirs=[[-1,0],[1,0],[0,-1],[0,1]];
  for(let y=0;y<rh;y++)for(let x=0;x<rw;x++)if(mask[y*rw+x]){
    const sums=[0,0,0];let total=0;
    for(const [dx,dy] of dirs){let xx=x,yy=y,dist=0;
      do{xx+=dx;yy+=dy;dist++;}while(xx>=0&&xx<rw&&yy>=0&&yy<rh&&mask[yy*rw+xx]);
      if(xx+x0<0||xx+x0>=w||yy+y0<0||yy+y0>=h)continue;
      const k=at(xx,yy), weight=1/(dist*dist);
      for(let q=0;q<3;q++)sums[q]+=data[k+q]*weight; total+=weight;
    }
    if(total)for(let q=0;q<3;q++)copy[at(x,y)+q]=Math.round(sums[q]/total);
  }
  let img=sharp(copy,{raw:{width:w,height:h,channels:c}});
  if(overlays.length)img=img.composite(overlays);
  await img.jpeg({quality:92,mozjpeg:true}).toFile(output);
  console.log('Blank-shirt image generated:',w,h,'print pixels removed:',ink);
}
await removePrint(file('src/assets/hero-field-rep.jpg'),[.373,.528,.553,.695],file('src/assets/hero-field-rep-blank.jpg'));
const icon=await readFile(file('public/favicon.svg'));
await sharp(icon).resize(32,32).png().toFile(file('public/favicon-32.png'));
await sharp(icon).resize(180,180).png().toFile(file('public/apple-touch-icon.png'));
const brand=await sharp(file('public/trident-brand.svg')).resize(170,44).png().toBuffer();
// Preserve the existing link-preview typography and imagery, replacing only its old mark and shirt print.
const ogInput=await readFile(file('public/og.jpg'));
const background=await sharp(ogInput).extract({left:40,top:38,width:1,height:1}).removeAlpha().raw().toBuffer();
const cover=await sharp({create:{width:190,height:55,channels:3,background:{r:background[0],g:background[1],b:background[2]}}}).png().toBuffer();
await removePrint(ogInput,[.650,.527,.779,.672],file('public/og-brand.jpg'),[{input:cover,left:48,top:46},{input:brand,left:56,top:50}]);
