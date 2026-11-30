// Usage: node scripts/20261130-vision-probe.mjs goat|workbuddy|trae [model ...]
// Set VISION_BASE_URL and VISION_API_KEY, or VISION_CONFIG and VISION_PROVIDER
// to an existing OpenCode JSON configuration and provider name. Never commit credentials.
// Optional: VISION_OUTPUT, VISION_CONCURRENCY (default 3), VISION_TIMEOUT_MS (default 45000).
// Output contains model names and test results only; it deliberately excludes URLs and keys.
import { readFile, writeFile } from 'node:fs/promises';
import { deflateSync } from 'node:zlib';
import { randomInt } from 'node:crypto';

const [channel, ...selected] = process.argv.slice(2);
if (!['goat', 'workbuddy', 'trae'].includes(channel)) {
  console.error('Usage: node 20261130-vision-probe.mjs goat|workbuddy|trae [model ...]');
  process.exit(2);
}

let base = process.env.VISION_BASE_URL, key = process.env.VISION_API_KEY;
if ((!base || !key) && process.env.VISION_CONFIG && process.env.VISION_PROVIDER) {
  const config = JSON.parse(await readFile(process.env.VISION_CONFIG, 'utf8'));
  const options = config.provider?.[process.env.VISION_PROVIDER]?.options;
  base = options?.baseURL; key = options?.apiKey;
}
if (!base || !key || /^\{env:/.test(key)) {
  console.error('Supply VISION_BASE_URL and VISION_API_KEY, or VISION_CONFIG and VISION_PROVIDER.');
  process.exit(2);
}

const traeModels = ['Seed-Code','DeepSeek-V4.1-Flash','GLM-5.3-Flash','GLM-5.3-FlashX','Kimi-K2.8-Preview','Kimi-K3','MiMo-V2.6-Flash','MiMo-V2.6-Pro','MiniMax-M3','Qwen3.7-Plus','Qwen3.8-Flash','Qwen3.8-Max','Seed-2.1-Pro-0915','Seed-2.1-Turbo','Seed-Evolving','Step-5-Preview','DeepSeek-V4-Flash','DeepSeek-V4-Pro','GLM-5.2','GLM-5.3','Doubao-1.5-pro','Doubao-1.5-thinking-pro','DeepSeek-Reasoner（R1）','DeepSeek-V3','DeepSeek-V3-0324'];
let models = selected;
if (!models.length && channel === 'trae') models = traeModels;
if (!models.length) {
  const source = await readFile(new URL('../src/components/ModelHub.vue', import.meta.url), 'utf8');
  const name = channel === 'goat' ? 'goatRawModels' : 'wbRawModels';
  const section = source.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\]\\.map`));
  if (!section) throw new Error('Could not find model list in ModelHub.vue');
  models = [...section[1].matchAll(/\bid:\s*"([^"]+)"/g)].map(m => m[1]);
}
models = [...new Set(models)];

// PNG with four randomized colored quadrants, generated locally; no external images.
const colors = { red: [255,0,0], green: [0,180,0], blue: [0,0,255], yellow: [255,255,0] };
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) { c ^= b; for (let i=0;i<8;i++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const t=Buffer.from(type), n=Buffer.alloc(4), crc=Buffer.alloc(4);
  n.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([t,data])));
  return Buffer.concat([n,t,data,crc]);
}
function image(order) {
  const w=96,h=96, raw=Buffer.alloc((w*3+1)*h);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const rgb=colors[order[(y>=h/2?2:0)+(x>=w/2?1:0)]];
    const i=y*(w*3+1)+1+x*3; raw[i]=rgb[0];raw[i+1]=rgb[1];raw[i+2]=rgb[2];
  }
  const hdr=Buffer.alloc(13); hdr.writeUInt32BE(w,0);hdr.writeUInt32BE(h,4);hdr[8]=8;hdr[9]=2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);
}
function shuffle() {
  const a=Object.keys(colors);
  for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}
  return a;
}
const endpoint = base.replace(/\/+$/, '') + '/chat/completions';
const timeout = Math.max(1000, Number(process.env.VISION_TIMEOUT_MS) || 45000);
async function attempt(model) {
  const expected=shuffle();
  const data='data:image/png;base64,'+image(expected).toString('base64');
  const request={model,messages:[{role:'user',content:[{type:'text',text:'Identify the four quadrant colors in order: top left, top right, bottom left, bottom right. Reply with only four English color names separated by commas.'},{type:'image_url',image_url:{url:data}}]}],max_tokens:128,temperature:0};
  try {
    const r=await fetch(endpoint,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify(request),signal:AbortSignal.timeout(timeout)});
    if (!r.ok) return {http:r.status, outcome:'http_error'};
    const body=await r.json();
    const text=typeof body.choices?.[0]?.message?.content==='string' ? body.choices[0].message.content : '';
    const answer=(text.toLowerCase().match(/\b(red|green|blue|yellow)\b/g)||[]).slice(0,4);
    return {http:r.status, responseModel:typeof body.model==='string'?body.model:null, expected, answer, outcome:answer.length===4 && answer.every((x,i)=>x===expected[i])?'correct':'inconclusive'};
  } catch(e) { return {outcome:e.name==='TimeoutError'?'timeout':'network_or_parse_error'}; }
}
const results=Array(models.length); let next=0;
const concurrency=Math.min(8,Math.max(1,Number(process.env.VISION_CONCURRENCY)||3));
async function worker(){while(true){const i=next++;if(i>=models.length)return;const model=models[i];const first=await attempt(model);const tests=[first];if(first.outcome==='correct') tests.push(await attempt(model));const verdict=tests.length===2 && tests.every(t=>t.outcome==='correct')?'visual_test_passed':'inconclusive';results[i]={model,verdict,tests};console.log(`${i+1}/${models.length} ${model}: ${verdict} (${tests.map(t=>t.http||t.outcome).join(',')})`);}}
await Promise.all(Array.from({length:Math.min(concurrency,models.length)},worker));
const output={date:new Date().toISOString(),channel,method:'two independent randomized four-quadrant image tests; channel routing must be verified separately',results};
if(process.env.VISION_OUTPUT) await writeFile(process.env.VISION_OUTPUT,JSON.stringify(output,null,2)+'\n',{mode:0o600});
console.log(`Done: ${results.filter(r=>r.verdict==='visual_test_passed').length}/${results.length} passed; other outcomes are inconclusive.`);
