import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('the actual offline packager embeds artwork and needs no external files or network',()=>{
  const root=new URL('../../',import.meta.url),script=readFileSync(new URL('scripts/build-apk.sh',root),'utf8');
  const python=script.split("<<'PYTHON'\n")[1]?.split('\nPYTHON')[0];
  assert.ok(python,'Offline packaging program exists');
  const dir=mkdtempSync(join(tmpdir(),'hanga-offline-'));
  try {
    const path=join(dir,'index.html');
    const result=spawnSync('python3',['-',path],{cwd:root,input:python,encoding:'utf8'});
    assert.equal(result.status,0,result.stderr);
    const html=readFileSync(path,'utf8');
    assert.match(html,/connect-src 'none'/);
    assert.match(html,/data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}/);
    assert.match(html,/data:image\/png;base64,/);
    assert.doesNotMatch(html,/<script src=|<link rel="stylesheet"|url\("meetup-scenes.webp"\)/);
    assert.match(html,/window.HANGA_DEMO = true/);
  } finally {rmSync(dir,{recursive:true,force:true});}
});
