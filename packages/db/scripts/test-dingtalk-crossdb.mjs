import {chmodSync,existsSync,mkdirSync,mkdtempSync,writeFileSync} from 'node:fs';
import {availableParallelism,homedir,tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {resolveTestPostgresTools} from '../../../scripts/test-postgres-tools.mjs';
const execFileAsync=promisify(execFile);
const root=fileURLToPath(new URL('../../../',import.meta.url)),tools=resolveTestPostgresTools();
const directory=mkdtempSync(join(tmpdir(),'xmatrix-dtfx-')),started=[];
function run(cmd,args,env={}) {return execFileSync(tools[cmd]??cmd,args,{cwd:root,env:{...process.env,...env},stdio:'inherit',timeout:300000});}
async function runAsync(cmd,args,env={}) {
  const {stdout,stderr}=await execFileAsync(tools[cmd]??cmd,args,{cwd:root,env:{...process.env,...env},timeout:300000,maxBuffer:16*1024*1024});
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
}
const runDb=process.env.XMATRIX_DINGTALK_CROSSDB_RUN_DB!=='0';
const runHub=process.env.XMATRIX_DINGTALK_CROSSDB_RUN_HUB!=='0';
if (!runDb&&!runHub) {
  process.exit(0);
}
const rawSeededDir=process.env.XMATRIX_TEST_POSTGRES_SEEDED_DIR||'';
const seededDir=rawSeededDir.startsWith('~/')?join(homedir(),rawSeededDir.slice(2)):rawSeededDir;
const hasSeededCluster=Boolean(seededDir)&&existsSync(join(seededDir,'PG_VERSION'));
const requestedPairs=Number.parseInt(process.env.XMATRIX_DINGTALK_CROSSDB_PAIRS||'',10);
// On 4-vCPU hosted runners, hub-packages already runs parallel DB lanes beside
// this runner, so default to 1 physical pair to avoid CPU thrashing; callers
// with idle cores (small partial hub-packages runs or >=8 vCPUs) can scale up
// to 2-3 pairs when a seed cluster is present. Hub-only runs need only 1 pair.
const pairCount=!runDb||!hasSeededCluster
  ?1
  :(Number.isInteger(requestedPairs)&&requestedPairs>=1?Math.min(3,requestedPairs):(availableParallelism()>=8?3:1));

async function bootClusterPair(pairIndex) {
  const basePort=25541+pairIndex*2;
  const pairDir=join(directory,`pair-${pairIndex}`);
  mkdirSync(pairDir,{recursive:true,mode:0o700});
  const urls={};
  await Promise.all([['source',String(basePort),'shard-0'],['target',String(basePort+1),'shard-1']].map(async ([side,port,shard])=>{
    const data=join(pairDir,side),admin='dt_cross_'+side,runtime=admin+'_runtime',socket=pairDir;
    const url=new URL(`postgresql://${admin}@localhost/${admin}`);url.searchParams.set('host',socket);url.searchParams.set('port',port);
    if (hasSeededCluster) {
      mkdirSync(data,{recursive:true,mode:0o700});
      await runAsync('cp',['-a',`${seededDir}/.`,`${data}/`]);
      chmodSync(data,0o700);
      writeFileSync(join(data,'postgresql.auto.conf'),"max_prepared_transactions = 256\nfsync = off\nsynchronous_commit = off\nfull_page_writes = off\n");
      await runAsync('pg_ctl',['-D',data,'-l',join(pairDir,`${side}.log`),'-o',`-k ${socket} -p ${port} -h ''`,'-w','start']);
      started.push(data);
      await runAsync('psql',['-h',socket,'-p',port,'-U','routing_repro','-d','postgres','-v','ON_ERROR_STOP=1',
        '-c',`CREATE ROLE ${admin} SUPERUSER LOGIN; CREATE ROLE ${runtime} LOGIN IN ROLE routing_repro_runtime;`,
        '-c',`CREATE DATABASE ${admin} TEMPLATE routing_repro_clean_template OWNER ${admin};`]);
    } else {
      await runAsync('initdb',['-D',data,'-U',admin,'-A','trust','--no-locale','-E','UTF8','--no-sync']);
      writeFileSync(join(data,'postgresql.auto.conf'),"max_prepared_transactions = 256\nfsync = off\nsynchronous_commit = off\nfull_page_writes = off\n");
      await runAsync('pg_ctl',['-D',data,'-l',join(pairDir,`${side}.log`),'-o',`-k ${socket} -p ${port} -h ''`,'-w','start']);
      started.push(data);
      await runAsync('createdb',['-h',socket,'-p',port,'-U',admin,admin]);
      await runAsync('psql',['-h',socket,'-p',port,'-U',admin,'-d',admin,'-v','ON_ERROR_STOP=1','-c',`CREATE ROLE ${runtime} LOGIN`]);
      await runAsync('node',['packages/db/scripts/migrate.mjs','apply','--allow-contract'],{DATABASE_URL:url.toString(),POSTGRES_RUNTIME_ROLE:runtime});
    }
    await runAsync('psql',['-h',socket,'-p',port,'-U',admin,'-d',admin,'-v','ON_ERROR_STOP=1','-c',`INSERT INTO control.postgres_shards(shard_id,state,capacity_class,created_at,updated_at) VALUES('${shard}','active','test',now(),now()); INSERT INTO control.postgres_local_identity(singleton,shard_id,created_at) VALUES(true,'${shard}',now());`]);
    const rt=new URL(url);rt.username=runtime;
    urls[side]={url:url.toString(),runtimeUrl:rt.toString(),role:runtime,data,shard,admin};
  }));
  const serversPath=join(pairDir,'servers.json');
  writeFileSync(serversPath,JSON.stringify(urls));
  return {pairIndex,urls,serversPath};
}

try {
  const pairs=await Promise.all(Array.from({length:pairCount},(_,index)=>bootClusterPair(index)));
  await Promise.all(pairs.map(async ({pairIndex,urls,serversPath})=>{
    const env={
      XMATRIX_REQUIRE_POSTGRES_TEST:'true',
      XMATRIX_TEST_POSTGRES_URL:urls.source.url,
      XMATRIX_DINGTALK_CROSSDB_SERVERS:serversPath,
      XMATRIX_DINGTALK_CROSSDB_PART:`${pairIndex}/${pairCount}`,
    };
    const dbPreloadArgs=process.env.XMATRIX_HUB_PRETRANSPILED_DB_SRC?.trim()
      ?['--import','./packages/hub/test/support/platform-preload.mjs']
      :[];
    if (runDb) {
      await runAsync('node',[...dbPreloadArgs,'--test','--test-reporter=tap','packages/db/test/dingtalk-crossdb-postgres.test.mjs'],env);
    }
    if (runHub&&pairIndex===pairCount-1) {
      const hubImportArgs=process.env.XMATRIX_HUB_PRETRANSPILED_SRC?.trim()
        ?['--import','./packages/hub/test/support/platform-preload.mjs']
        :['--import','./packages/hub/node_modules/tsx/dist/loader.mjs','--import','./packages/hub/test/support/platform-preload.mjs'];
      await runAsync('node',[...hubImportArgs,'--test','--test-reporter=tap','packages/hub/test/connector-dingtalk-crossdb.test.mjs'],env);
    }
  }));
} finally {
  await Promise.allSettled(started.reverse().map(data=>runAsync('pg_ctl',['-D',data,'-m','fast','-w','stop']).catch(()=>run('pg_ctl',['-D',data,'-m','fast','-w','stop']))));
  process.stdout.write('TWO_PHYSICAL_CLUSTERS='+directory+'\n');
}
