import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createDecipheriv,createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {publicationReadiness,requiredProjects} from './readiness.mjs';

const sha=raw=>createHash('sha256').update(raw).digest('hex');
export async function receive({metadata,cipher,key,output,now=new Date()}) {
  if (metadata.contract!=='treageweb-encrypted-python-stage-v1' || !/^[a-f0-9]{32}$/.test(metadata.stage_id) ||
      metadata.secret_name!=='TREAGEWEB_STAGE_'+metadata.stage_id.toUpperCase() || sha(cipher)!==metadata.ciphertext_sha256)
    throw new Error('Publiceringspaketets identitet eller kontrollsumma avviker.');
  const secret=Buffer.from(key,'base64');
  const iv=Buffer.from(metadata.iv,'base64');
  if(secret.length!==32 || iv.length!==12 || cipher.length<16)throw new Error('Ogiltigt skyddat publiceringspaket.');
  const decipher=createDecipheriv('aes-256-gcm',secret,iv);
  decipher.setAAD(Buffer.from('treageweb-python-stage-v1:'+metadata.stage_id));
  decipher.setAuthTag(cipher.subarray(-16));
  let raw;
  try {raw=Buffer.concat([decipher.update(cipher.subarray(0,-16)),decipher.final()]);}
  finally {secret.fill(0);}
  const value=JSON.parse(gunzipSync(raw,{maxOutputLength:256*1024*1024}).toString('utf8'));
  if(value.contract!=='treageweb-verified-python-snapshot-v1' || value.stage_id!==metadata.stage_id ||
     !value.source_verification.all_hashes_match || !value.source_verification.http_200 ||
     value.source_verification.batch_date!==value.batch_date)throw new Error('Verifierad ordinarie Python-batch krävs.');
  const fileMap=new Map();
  for(const entry of value.files){
    if(!entry.path.startsWith('dist/') || entry.path.split('/').some(p=>!p || p==='.' || p==='..' || p.startsWith('.')) ||
       entry.path.includes('\\') || fileMap.has(entry.path))throw new Error('Otillåten filsökväg i webbpaketet.');
    const body=Buffer.from(entry.body_base64,'base64');
    if(sha(body)!==entry.sha256)throw new Error('Webbfilens hash avviker.');
    fileMap.set(entry.path,body);
  }
  for(const producer of requiredProjects){
    const oldRaw=Buffer.from(value.parent_receipts[producer],'base64'),parent=JSON.parse(oldRaw.toString('utf8'));
    const current=JSON.parse(fileMap.get('dist/'+producer+'/evening.json').toString('utf8'));
    if(current.parent_web_receipt_sha256!==sha(oldRaw) || !isDeepStrictEqual(parent.data,current.data) ||
       parent.batch_date!==current.batch_date || current.batch_date!==value.batch_date)
      throw new Error('Ursprungliga datakvitton eller deras klockor har ändrats.');
    for(const [name,hash] of Object.entries(parent.files)){
      const body=fileMap.get('dist/'+producer+'/'+name);
      if(!body)throw new Error('Ursprunglig webbfil saknas.');
      if(sha(body)!==hash && !(producer==='treage' && (name.startsWith('buyback_research/') || name==='bedomning.html')))
        throw new Error('Oberoende ursprunglig webbfil har ändrats.');
    }
  }
  for(const [name,body] of fileMap){
    const destination=path.join(output,name);
    await mkdir(path.dirname(destination),{recursive:true});await writeFile(destination,body);
  }
  const ready=await publicationReadiness({directory:path.join(output,'dist'),event:'workflow_dispatch',now,pythonPublication:true});
  if(!ready.ready)throw new Error(ready.reason);
  await writeFile(path.join(output,'research-delivery-request.json'),JSON.stringify(value.delivery_request));
  return ready;
}

if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const stage=process.env.PYTHON_STAGE_ID;
  if(!/^[a-f0-9]{32}$/.test(stage || ''))throw new Error('Exakt publicerings-ID krävs.');
  const metadata=JSON.parse(await readFile('.publication/'+stage+'.json','utf8'));
  await receive({metadata,cipher:await readFile('.publication/'+stage+'.bin'),key:process.env.PYTHON_STAGE_KEY,
    output:process.env.RUNNER_TEMP+'/treageweb-python'});
  console.log('Verifierat skyddat Python-webbpaket; källbatch och ursprungliga klockor är bevarade.');
}
