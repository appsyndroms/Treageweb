import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {verify} from '../scripts/verify-user-publication.mjs';

const sha=raw=>createHash('sha256').update(raw).digest('hex');
test('existing protected publisher produces an exact authenticated HTTPS research receipt',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'treageweb-receipt-'));
  try{
    const source=path.join(root,'dist'),output=path.join(root,'public');
    await mkdir(path.join(source,'treage/buyback_research'),{recursive:true});
    await writeFile(path.join(source,'treage/index.html'),'<h1>Research only</h1>');
    const unit={case_id:'c'.repeat(64),role:'research_observation',signal_activation:false,prospective_credit:0,
      decision_at:'2026-12-23T07:00:00Z'};
    const relative='treage/buyback_research/'+unit.case_id+'.json';
    const raw=Buffer.from(JSON.stringify(unit)+'\n');await writeFile(path.join(source,relative),raw);
    const username='fixture-user',password='fixture-known-password';
    const built=spawnSync(process.execPath,['scripts/build.mjs',source,output],{
      cwd:path.resolve(import.meta.dirname,'..'),env:{...process.env,TREAGEWEB_USER:username,TREAGEWEB_PASSWORD:password},encoding:'utf8'});
    assert.equal(built.status,0,built.stderr);
    const request={stage_id:'fixture',cases:[{case_id:unit.case_id,decision_sha256:'d'.repeat(64),response_sha256:sha(raw),
      original_open_at:'2026-12-23T08:00:00Z'}]};
    const endpoint='https://example.test/Treageweb';
    const fetchBytes=url=>readFile(path.join(output,url.slice(endpoint.length+1)));
    const options={endpoint,request,publicDirectory:output,sourceDirectory:source,username,password,fetchBytes,
      now:()=>new Date('2026-12-23T07:30:00Z')};
    const receipt=await verify(options);
    assert.equal(receipt.cases[0].user_content_verified,true);
    assert.equal(receipt.cases[0].response_sha256,sha(raw));
    assert.equal(receipt.cases[0].verified_at,'2026-12-23T07:30:00.000Z');
    assert.equal(JSON.stringify(receipt).includes(password),false);
    await assert.rejects(verify({...options,password:'wrong-configured-fixture-password'}));
    await assert.rejects(verify({...options,fetchBytes:async url=>url.endsWith('.bin')?Buffer.alloc(32):fetchBytes(url)}));
    await assert.rejects(verify({...options,request:{...request,cases:[{...request.cases[0],response_sha256:'0'.repeat(64)}]}}));
  }finally{await rm(root,{recursive:true,force:true});}
});
