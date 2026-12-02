// Generate local image derivatives from the original photo and supplied brand artwork.
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const file = p => fileURLToPath(new URL(p,root));
// Reconstruct the entire printed area as one continuous piece of fabric.
// This avoids the individual letter-shaped patches left by the earlier algorithm.
async function removePrint(input, bounds, output, overlays = []) {
  const {data,info} = await sharp(input).removeAlpha().toColourspace('srgb').raw().toBuffer({resolveWithObject:true});
  const {width:w,height:h,channels:c}=info;
  const [x0,y0,x1,y1]=bounds.map((v,i)=>Math.round(v*(i%2?h:w)));
  const f=Math.max(8,Math.round(w*.012));
  const l=x0-f,r=x1+f,t=y0-f,b=y1+f;
  const at=(x,y)=> (y*w+x)*c;
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  // Sample broad, clean fabric strips outside the entire graphic.
  function sample(x,y,q) {
    let n=0,sum=0;
    const radius=Math.max(3,Math.round(w*.004));
    for(let dy=-radius;dy<=radius;dy+=2)for(let dx=-radius;dx<=radius;dx+=2){
      const xx=Math.max(0,Math.min(w-1,x+dx)),yy=Math.max(0,Math.min(h-1,y+dy));
      const k=at(xx,yy);
      if(Math.max(data[k],data[k+1],data[k+2])<75){sum+=data[k+q];n++;}
    }
    return n?sum/n:18;
  }
  const top=[],bottom=[],left=[],right=[];
  for(let x=l;x<r;x++){top.push([0,1,2].map(q=>sample(x,t-f,q)));bottom.push([0,1,2].map(q=>sample(x,b+f,q)));}
  for(let y=t;y<b;y++){left.push([0,1,2].map(q=>sample(l-f,y,q)));right.push([0,1,2].map(q=>sample(r+f,y,q)));}
  const copy=Buffer.from(data);
  for(let y=t;y<b;y++)for(let x=l;x<r;x++){
    const u=(x-l)/(r-l-1),v=(y-t)/(b-t-1),k=at(x,y);
    const a=smooth(Math.min((x-l)/f,(r-1-x)/f,(y-t)/f,(b-1-y)/f));
    // Continuous shading across the whole area; no hard or letter-shaped masks.
    for(let q=0;q<3;q++){
      const vertical=(1-v)*top[x-l][q]+v*bottom[x-l][q];
      const horizontal=(1-u)*left[y-t][q]+u*right[y-t][q];
      const cloth=.78*vertical+.22*horizontal;
      // A tiny, deterministic fabric grain, not broad mottling.
      const grain=(((x*37+y*71)%17)-8)*.095;
      copy[k+q]=Math.max(0,Math.min(255,Math.round((1-a)*data[k+q]+a*(cloth+grain))));
    }
  }
  let img=sharp(copy,{raw:{width:w,height:h,channels:c}});
  if(overlays.length)img=img.composite(overlays);
  await img.jpeg({quality:94,mozjpeg:true}).toFile(output);
  console.log('Continuous black fabric retouch generated:',w,h);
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
