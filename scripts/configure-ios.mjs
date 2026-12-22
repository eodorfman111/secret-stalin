import {readFileSync,writeFileSync} from 'node:fs';
const address=process.env.GAME_URL?.trim();
if(!address && process.env.RELEASE==='true') throw Error('Set the GAME_URL repository variable before uploading');
if(address){
  const url=new URL(address);
  if(url.protocol!=='https:' || !/^[a-z0-9.-]+$/.test(url.host) || url.href!==url.origin+'/') throw Error('Expected public HTTPS origin only');
  const path='ios/SecretStalin.swift';
  const swift=readFileSync(path,'utf8');
  if(!swift.includes('GAME_SERVER_ORIGIN'))throw Error('Start with an unconfigured checkout');
  writeFileSync(path,swift.replace('GAME_SERVER_ORIGIN',url.origin));
}
