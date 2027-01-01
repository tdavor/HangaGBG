import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

test('native ad policy rejects conversations, authentication, forms and unknown routes',()=>{
  const dir=mkdtempSync(join(tmpdir(),'hanga-ad-policy-'));
  try {
    const test=join(dir,'PlacementTest.java');
    writeFileSync(test,`import se.hangagbg.android.AdPlacement;
      public class PlacementTest { public static void main(String[] args) {
        for(String route:new String[]{"discover","plans","event/10","city/tickster-test","friends","member/2","profile","company","notices","about"})
          if(!AdPlacement.allowed(route))throw new AssertionError(route);
        for(String route:new String[]{"messages","messages/2","group/10","auth","auth/register","settings","create","create/10","availability","offer/2","friends/invite/2","event/10/2","report/person/2","admin","form","", "unknown"})
          if(AdPlacement.allowed(route))throw new AssertionError(route);
        if(AdPlacement.allowed(null)||AdPlacement.navigationHeight(-5)!=0||AdPlacement.navigationHeight(999)!=180||AdPlacement.navigationHeight(82)!=82)throw new AssertionError("Bounds");
      }}
    `);
    const source=fileURLToPath(new URL('../../app/src/main/java/se/hangagbg/android/AdPlacement.java',import.meta.url));
    const compile=spawnSync('java',['-m','jdk.compiler/com.sun.tools.javac.Main','-d',dir,source,test],{encoding:'utf8'});
    assert.equal(compile.status,0,compile.stderr);
    const run=spawnSync('java',['-cp',dir,'PlacementTest'],{encoding:'utf8'});
    assert.equal(run.status,0,run.stderr);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
