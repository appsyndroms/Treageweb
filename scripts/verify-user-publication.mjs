import {readFile,writeFile} from 'node:fs/promises';
import {createHash,pbkdf2Sync,createDecipheriv} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const sha=raw=>createHash('sha256').update(raw).digest('hex');
function decrypt(key,iv,body){
  const cipher=createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64'));
  cipher.setAuthTag(body.subarray(-16));
  return Buffer.concat([cipher.update(body.subarray(0,-16)),cipher.final()]);
}

export async function verify({endpoint,request,publicDirectory,sourceDirectory,username,password,fetchBytes,now=()=>new Date()}){
  const base=new URL(endpoint);
  if(base.protocol!=='https:' || base.username || base.password || base.search || base.hash)
    throw new Error('Exakt HTTPS-publicering krävs.');
  if(!username || !password)throw new Error('Befintliga publiceringsuppgifter krävs.');
  const worker=await readFile(path.join(publicDirectory,'sw.js'));
  if(!worker.equals(await fetchBytes(endpoint+'/sw.js')))throw new Error('Publicerad klientversion avviker.');
  const names=[...new Set(worker.toString().match(/manifest-[a-f0-9]{64}\.json/g))];
  if(names.length!==1)throw new Error('Ett exakt manifest krävs.');
  const manifestRaw=await fetchBytes(endpoint+'/'+names[0]);
  if(sha(manifestRaw)!==names[0].slice(9,-5) || !manifestRaw.equals(await readFile(path.join(publicDirectory,names[0]))))
    throw new Error('Publicerat manifest avviker.');
  const manifest=JSON.parse(manifestRaw.toString());
  if(manifest.version!==1 || manifest.iterations!==600000)throw new Error('Befintligt skyddsformat avviker.');
  const key=pbkdf2Sync(username+'\0'+password,Buffer.from(manifest.salt,'base64'),manifest.iterations,32,'sha256');
  try{
    const check=decrypt(key,manifest.verifier.iv,Buffer.from(manifest.verifier.ciphertext,'base64'));
    if(check.toString()!=='Treageweb encrypted website v1')throw new Error('Publiceringens autentisering avviker.');
    const cases=[];
    for(const item of request.cases){
      if(!/^[a-f0-9]{64}$/.test(item.case_id))throw new Error('Exakt forskningsidentitet krävs.');
      const relative='treage/buyback_research/'+item.case_id+'.json';
      const file=manifest.files[relative];
      if(file?.path!=='encrypted/'+relative+'.bin')throw new Error('Forskningsbeskedet saknas i publiceringen.');
      const source=await readFile(path.join(sourceDirectory,relative));
      if(sha(source)!==item.response_sha256)throw new Error('Ursprungligt forskningsobjekt avviker.');
      const original=JSON.parse(source.toString('utf8'));
      if(original.case_id!==item.case_id || original.role!=='research_observation' ||
         original.signal_activation!==false || original.prospective_credit!==0)
        throw new Error('Endast exakt identifierade forskningsbesked får få forskningskvitto.');
      const ciphertext=await fetchBytes(endpoint+'/'+file.path);
      const body=decrypt(key,file.iv,ciphertext);
      if(!body.equals(source))throw new Error('Användaren får inte exakt originalinnehåll.');
      cases.push({...item,ciphertext_sha256:sha(ciphertext),verified_at:now().toISOString(),user_content_verified:true});
    }
    return {contract:'treageweb-ci-user-publication-v1',endpoint,stage_id:request.stage_id,cases,
      manifest_sha256:sha(manifestRaw),service_worker_sha256:sha(worker),
      producer_sha256:sha(await readFile(new URL('./verify-user-publication.mjs',import.meta.url))),
      build_sha256:sha(await readFile(new URL('./build.mjs',import.meta.url))),
      github_run_id:process.env.GITHUB_RUN_ID,github_run_attempt:process.env.GITHUB_RUN_ATTEMPT,
      github_sha:process.env.GITHUB_SHA,signal_activation:false};
  }finally{key.fill(0);}
}

if(process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
  const root=process.env.RUNNER_TEMP+'/treageweb-python';
  const request=JSON.parse(await readFile(path.join(root,'research-delivery-request.json'),'utf8'));
  const endpoint=process.env.USER_PUBLICATION_URL.replace(/\/$/,'');
  async function fetchBytes(url){
    const response=await fetch(url,{headers:{'Cache-Control':'no-cache'},redirect:'error'});
    if(!response.ok)throw new Error('Publiceringens HTTPS-svar är inte 200.');
    return Buffer.from(await response.arrayBuffer());
  }
  const until=Date.now()+300000;
  while(true){
    try{
      const report=await verify({endpoint,request,publicDirectory:'public',sourceDirectory:path.join(root,'dist'),
        username:process.env.TREAGEWEB_USER,password:process.env.TREAGEWEB_PASSWORD,fetchBytes});
      await writeFile('user-publication-receipt.json',JSON.stringify(report));
      console.log('Exakt skyddat användarinnehåll verifierat via HTTPS; inga inloggningsvärden finns i kvittot.');break;
    }catch(error){if(Date.now()>=until)throw new Error('Användarpubliceringen kunde inte verifieras inom publiceringsfönstret.');
      await new Promise(resolve=>setTimeout(resolve,10000));}
  }
}
