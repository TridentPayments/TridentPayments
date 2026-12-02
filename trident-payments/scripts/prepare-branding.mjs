// Generate brand derivatives from the fixed, approved artwork; do not retouch the photo.
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const file = p => fileURLToPath(new URL(p,root));
const icon=await readFile(file('public/favicon.svg'));
await sharp(icon).resize(32,32).png().toFile(file('public/favicon-32.png'));
await sharp(icon).resize(180,180).png().toFile(file('public/apple-touch-icon.png'));
const brand=await sharp(file('public/trident-brand.svg')).resize(170,44).png().toBuffer();
const ogInput=await readFile(file('public/og.jpg'));
const background=await sharp(ogInput).extract({left:40,top:38,width:1,height:1}).removeAlpha().raw().toBuffer();
const cover=await sharp({create:{width:190,height:55,channels:3,background:{r:background[0],g:background[1],b:background[2]}}}).png().toBuffer();
const photo=await sharp(file('src/assets/hero-field-rep-approved.png')).resize(544,550,{fit:'cover',position:'centre'}).png().toBuffer();
const rounded=await sharp(photo).composite([{input:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="544" height="550"><rect width="544" height="550" rx="24" fill="white"/></svg>'),blend:'dest-in'}]).png().toBuffer();
const panel=await sharp({create:{width:544,height:550,channels:3,background:{r:background[0],g:background[1],b:background[2]}}}).composite([{input:rounded}]).png().toBuffer();
await sharp(ogInput).composite([{input:cover,left:48,top:46},{input:brand,left:56,top:50},{input:panel,left:616,top:40}]).jpeg({quality:92}).toFile(file('public/og-brand.jpg'));
