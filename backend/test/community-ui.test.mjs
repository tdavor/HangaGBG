import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('../../app/src/main/assets/app.js',import.meta.url),'utf8').replace(/render\(\);\nload\(\);\s*$/,'');
function ui({demo=false}={}) {
  const listeners={};
  const context=vm.createContext({Intl,Date,URL,URLSearchParams,console,listeners,FormData:class{constructor(form){return Object.entries(form.values||{});}},
    setInterval(){},setTimeout(){},clearTimeout(){},
    localStorage:{getItem(){return null;},removeItem(){},setItem(){}},
    window:{HANGA_DEMO:demo,addEventListener(){}},document:{querySelectorAll(){return [];},addEventListener(type,fn){listeners[type]=fn;},getElementById(){return {addEventListener(){},querySelector(){return null;}};}},location:{hash:'#event/10'},
    hangaCloud:{forget(){},configuration:{url:'https://example.test',key:'test'},signedIn:true}});
  const run=js=>vm.runInContext(js,context);
  run(source);
  run(`user={id:1,name:'Davor',area:'Centrum',email:'hidden@example.test',admin:false};
    events=[{id:10,owner:2,organizer:'Anna',joined:true,title:'Walk',area:'Centrum',place:'Park',description:'Hello',category:'walk',capacity:6,count:2,price:0,start:new Date(Date.now()+3600000).toISOString(),end:new Date(Date.now()+7200000).toISOString(),meetingNote:'Blue jacket',meetingMap:'https://maps.app.goo.gl/example'}];`);
  return run;
}

test('meetup actions are contextual, group content is escaped and does not cross conversations',()=>{
  const run=ui();
  let html=run('eventPage(events[0])');
  assert.match(html,/Gruppchatt/);assert.match(html,/Jag kommer/);assert.match(html,/Blue jacket/);
  html=run('events[0].joined=false;eventPage(events[0])');
  assert.doesNotMatch(html,/#group\/10/);
  html=run(`location.hash='#group/10';groupEventId=10;groupRows=[{id:20,sender:2,name:'Anna',body:'<script>bad()</script>',created:new Date().toISOString()}];groupContent()`);
  assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script>/);
  assert.doesNotMatch(run("location.hash='#group/11';groupContent()"),/bad/);
});

test('recurrence, meeting fields, following and private feedback have Swedish and English labels',()=>{
  const run=ui();
  for(const lang of ['sv','en']) {
    run(`lang='${lang}'`);
    let html=run('eventForm()');
    assert.match(html,/name="repeatCount"/);assert.match(html,/name="meetingNote"/);assert.match(html,/name="end"/);
    html=run(`memberProfile={id:2,name:'Anna',bio:'Walks',languages:'Svenska, English',following:false};memberPage(2)`);
    assert.match(html,/data-follow="2"/);assert.doesNotMatch(html,/@/);
    html=run(`events[0].start=new Date(Date.now()-7200000).toISOString();events[0].end=new Date(Date.now()-3600000).toISOString();feedbackPage(10)`);
    assert.match(html,/data-form="feedback"/);assert.match(html,/value="" selected/);
  }
  run('session()');
  assert.equal(run('groupRows.length+followingPeople.length+availability.length'),0);
});

test('private conversation exposes personal message and history deletion with explanatory copy',()=>{
  const run=ui();
  run(`messageList=[{id:100,event_id:10,sender:2,recipient:1,sender_name:'Anna',recipient_name:'Davor',body:'Hello',created:new Date().toISOString()}]`);
  for(const lang of ['sv','en']) {
    const html=run(`lang='${lang}';chatContent(2)`);
    assert.match(html,/data-delete-chat="2" data-through="100"/);
    assert.match(html,/data-delete-message="100" data-peer="2"/);
    assert.ok(run('t("deleteConversationConfirm")').length>60);
    assert.ok(run('t("deleteMessageConfirm")').length>30);
  }
});

test('own availability always has edit and delete actions on home and a prefilled edit form',()=>{
  const run=ui();
  run(`availability=Array.from({length:6},(_,i)=>({user_id:i+2,name:'Other '+i,area:'Centrum',activity:'fika',from:new Date().toISOString(),until:new Date(Date.now()+600000).toISOString()}));
    availability.push({user_id:'1',name:'Davor',area:'Tuve',activity:'walk',from:new Date().toISOString(),until:new Date(Date.now()+600000).toISOString()});`);
  for(const lang of ['sv','en']) {
    const home=run(`lang='${lang}';todayCompany()`);
    assert.match(home,/my-availability/);assert.match(home,/data-remove-availability/);assert.match(home,/href="#availability"/);
    const edit=run('availabilityPage()');
    assert.match(edit,/value="Tuve" selected/);assert.match(edit,/value="walk" selected/);assert.match(edit,/data-remove-availability/);
  }
  const other=run('availability=availability.filter(e=>Number(e.user_id)!==1);todayCompany()');
  assert.doesNotMatch(other,/data-remove-availability/);
});

test('availability save and delete refresh local state even when already on the discover route',async()=>{
  const run=ui();
  run(`location.hash='#discover';globalThis.operations=[];globalThis.renderCount=0;
    render=()=>{renderCount++};status=key=>{globalThis.lastStatus=key};globalThis.confirm=()=>true;
    globalThis.rows=[{user_id:2,name:'Anna',area:'Tuve',activity:'walk',from:new Date().toISOString(),until:new Date(Date.now()+600000).toISOString()}];
    api=async(path,data)=>{operations.push({path,data});if(data?.enabled===false)rows=rows.filter(e=>e.user_id!==1);else if(data)rows=[...rows.filter(e=>e.user_id!==1),{...data,user_id:1,name:'Davor'}];return rows};`);
  await run(`saveAvailability({area:'Centrum',activity:'fika',day:localDate(new Date()).slice(0,10),from:'18:00',until:'00:00'})`);
  assert.equal(run('ownAvailability().area'),'Centrum');
  assert.equal(run('lastStatus'),'availabilitySaved');
  assert.equal(run('localDate(new Date(operations[0].data.until)).slice(11)'),'00:00');
  await run('removeAvailability()');
  assert.equal(run('availability.length'),1);
  assert.equal(run('ownAvailability()'),undefined);
  assert.equal(run('renderCount'),2);
  assert.equal(run('lastStatus'),'availabilityRemoved');
});

test('expired imported events are pruned and the visible city page refreshes at event end',()=>{
  const run=ui();
  run(`globalThis.testNow=Date.parse('2026-11-19T12:00:00Z');Date=class extends Date{static now(){return testNow}};
    globalThis.updates=0;render=()=>{updates++};globalThis.nextExpiry=null;
    setTimeout=(fn,delay)=>{nextExpiry={fn,delay};return 1};
    location.hash='#city/47e827a0-cb0d-4578-bff8-ef4c0041561e';
    globalThis.activeCity={id:'47e827a0-cb0d-4578-bff8-ef4c0041561e',title:'Exhibition',place:'Museum',organizer:'City',source:cityPortal+'47e827a0-cb0d-4578-bff8-ef4c0041561e',start:'2026-11-19T11:00:00Z',end:'2026-11-19T13:00:00Z',city:true};
    cityItems=[activeCity,{...activeCity,id:'3dbc5ddb-6b09-43e7-ba70-f03fcd3a3376',source:cityPortal+'3dbc5ddb-6b09-43e7-ba70-f03fcd3a3376',end:'2026-11-19T11:30:00Z'}];
    pruneCityEvents();scheduleCityExpiry();`);
  assert.equal(run('cityItems.length'),1);
  assert.equal(run('nextExpiry.delay'),3600020);
  assert.match(run('cityCard(activeCity)'),/Pågår nu/);
  assert.match(run('cityCard(activeCity)'),/ – /);
  assert.match(run("lang='en';cityCard(activeCity)"),/Ongoing now/);
  run('testNow=Date.parse(activeCity.end);nextExpiry.fn()');
  assert.equal(run('cityItems.length'),0);
  assert.equal(run('updates'),1);
  assert.equal(run('findCity(activeCity.id)'),undefined);
});

test('idea actions replace RSVP controls until confirmed and are discoverable beside each event',()=>{
  const run=ui();
  run(`events[0]={...events[0],joined:false,minPeople:3,proposalPhase:'collecting',interestCount:1,count:0}`);
  let html=run('eventPage(events[0])');
  assert.match(html,/data-interest="10"/);assert.doesNotMatch(html,/data-op="join"/);assert.doesNotMatch(html,/#group\/10/);
  html=run(`events[0].interested=true;events[0].proposalPhase='confirming';eventPage(events[0])`);
  assert.match(html,/data-confirm-proposal="10"/);
  html=run(`events[0].proposalPhase='active';events[0].joined=true;eventPage(events[0])`);
  assert.doesNotMatch(html,/data-interest=/);assert.match(html,/#group\/10/);
});

test('walk ideas prefill usable descriptions and goals in both languages, and atmosphere filters the list',()=>{
  const run=ui();
  for(const lang of ['sv','en']) {
    run(`lang='${lang}'`);
    const html=run('eventForm(null,walkTemplates().photo)');
    assert.match(html,/value="photo" selected/);assert.match(html,/name="meetupMode"/);
    assert.ok(run(`walkTemplates().photo.description[lang==='en'?1:0].length`)>100);
    assert.equal(run('Object.keys(walkTemplates()).length'),4);
  }
  run(`events=[{...events[0],title:'Quiet meetup',mood:'chill'},{...events[0],id:11,title:'Talking meetup',mood:'social'}];filters={...defaultFilters,mood:'chill'};cityItems=[]`);
  const html=run('results()');assert.match(html,/Quiet meetup/);assert.doesNotMatch(html,/Talking meetup/);
});

test('meet-again is a contextual post-event screen with private selection and mutual-only contact actions',()=>{
  const run=ui();
  run(`events[0].start=new Date(Date.now()-7200000).toISOString();events[0].end=new Date(Date.now()-3600000).toISOString();againEventId=10;againRows=[{id:2,name:'Anna',selected:false,matched:false}]`);
  const event=run('eventPage(events[0])');assert.match(event,/#again\/10/);
  let html=run('againPage(10)');assert.match(html,/data-again="10"/);assert.doesNotMatch(html,/#event\/10\/2/);
  html=run('againRows[0].matched=true;againPage(10)');assert.match(html,/#messages\/2/);assert.match(html,/#friends\/invite\/2/);assert.doesNotMatch(html,/data-again=/);
});

test('proposal progress and a reciprocal meet-again choice refresh on the current screen',async()=>{
  const run=ui();
  run(`location.hash='#event/10';events[0]={...events[0],minPeople:3,proposalPhase:'collecting',joined:false};globalThis.rendered=0;render=()=>{rendered++};api=async()=>[{...events[0],interestCount:2,proposalPhase:'confirming'}]`);
  await run('refreshSocialPage()');
  assert.equal(run('events[0].proposalPhase'),'confirming');
  run(`location.hash='#again/10';againEventId=10;againRows=[{id:2,name:'Anna',selected:true,matched:false}];api=async()=>[{id:2,name:'Anna',selected:true,matched:true}]`);
  await run('refreshSocialPage()');
  assert.equal(run('againRows[0].matched'),true);
  assert.equal(run('rendered'),2);
});

test('friends live inside messages, new friend chats have a composer and invitations use attended events only',()=>{
  const run=ui();
  run(`friends=[{id:2,name:'Anna',bio:'Hello',languages:'Svenska',status:'accepted',direction:'incoming'},{id:3,name:'Bob',status:'pending',direction:'incoming'}]`);
  let html=run('friendsPage()');
  assert.match(html,/#messages/);assert.match(html,/#friends\/invite\/2/);assert.match(html,/data-friend-reply="3"/);
  html=run('messagesPage(2)');assert.match(html,/data-peer="2" >/);assert.match(html,/Anna/);
  assert.doesNotMatch(html,/data-peer="2" hidden/);
  run(`events=[{...events[0],owner:2,joined:false},{...events[0],id:11,joined:true},{...events[0],id:12,owner:1,joined:false}]`);
  html=run('friendInvitePage(2)');assert.match(html,/value="11"/);assert.match(html,/value="12"/);assert.doesNotMatch(html,/value="10"/);
});

test('friend requests refresh on the list without resetting an open invitation form',async()=>{
  const run=ui();
  run(`location.hash='#friends';globalThis.updates=0;render=()=>{updates++};friends=[];api=async()=>[{id:2,name:'Anna',status:'pending',direction:'incoming'}]`);
  await run('refreshSocialPage()');
  assert.equal(run('friends.length'),1);assert.equal(run('updates'),1);
  run(`location.hash='#friends/invite/2';api=()=>{throw new Error('Do not reset an invitation')}`);
  await run('refreshSocialPage()');assert.equal(run('updates'),1);
});

test('a late friend-list response cannot restore another account’s contacts after switching accounts',async()=>{
  const run=ui();
  run(`location.hash='#friends';globalThis.finishFriends=null;api=()=>new Promise(resolve=>{finishFriends=resolve});render=()=>{}`);
  const pending=run('load()');
  run(`user={id:9,name:'Other account'};friends=[];finishFriends([{id:2,name:'Private old contact',status:'accepted'}])`);
  await pending;
  assert.equal(run('friends.length'),0);
});

test('admin panel links active users to private chats and admin messages have a clear sender label',()=>{
  const run=ui();
  run(`user.admin=true;admin={registration:true,reports:[],feedback:[],users:[{id:1,name:'Davor',admin:true},{id:2,name:'Anna'},{id:3,name:'Blocked',blocked:true},{id:4,name:'Other admin',admin:true}]};events=[]`);
  const panel=run('adminPage()');
  assert.match(panel,/#messages\/2/);assert.match(panel,/#messages\/4/);
  assert.doesNotMatch(panel,/#messages\/1/);assert.doesNotMatch(panel,/#messages\/3/);
  run(`chatPeer={id:2,name:'Anna',adminContact:true,canSend:true};messageList=[{id:100,sender:1,recipient:2,sender_name:'Davor',recipient_name:'Anna',body:'Admin hello',admin_message:true,created:new Date().toISOString()}]`);
  assert.match(run('chatContent(2)'),/Från administratören/);
  run(`messageList=[]`);
  assert.equal(run('canCompose(2)'),true);
  assert.match(run(`lang='en';chatContent(2)`),/Private contact between the administrator/);
});


test('chat keeps message actions collapsed, puts friend shortcut beside inbox and uses a compact composer',()=>{
  const run=ui();
  run(`messageList=[{id:100,sender:2,recipient:1,sender_name:'Anna',recipient_name:'Davor',body:'<hello>',created:new Date().toISOString()},{id:101,sender:1,recipient:2,sender_name:'Davor',recipient_name:'Anna',body:'Hi',created:new Date().toISOString()}];chatPeer={id:2,canSend:true,friend:true};`);
  for(const language of ['sv','en']) {
    const html=run(`lang='${language}';messagesPage(2)`);
    assert.match(html,/chat-group chat-own/);
    assert.match(html,/role="log"/);
    assert.match(html,/&lt;hello&gt;/);
    assert.match(html,/<details class="message-options"><summary[^>]*>⋮<\/summary><div class="message-options-panel">/);
    assert.doesNotMatch(html,/<details[^>]* open/);
    assert.match(html,/id="chat-body" name="body"/);
    assert.match(html,/data-delete-chat="2"/);
    assert.equal((html.match(/#report\/message\/100/g)||[]).length,1);
    assert.doesNotMatch(html,/#report\/message\/101/);
  }
  run(`globalThis.nodes={};document.documentElement={};document.querySelector=()=>null;document.getElementById=id=>nodes[id]||(nodes[id]={parentElement:{setAttribute(){}},querySelector(){return null}});location.hash='#messages';render()`);
  const header=run('nodes["header-actions"].innerHTML');
  assert.match(header,/messages-shortcut[\s\S]*friends-shortcut[\s\S]*settings-menu/);
  assert.match(header,/href="#settings"/);
  assert.match(run("settingsPage()"),/href="#notices"/);
});

test('redesign keeps essential routes, visible search, safe friend rows and logo-backed splash resources',()=>{
  const run=ui();
  for(const language of ['sv','en']) {
    run(`lang='${language}'`);
    const home=run('discoverPage()');
    assert.match(home,/id="filter"/);
    assert.match(home,/name="query" type="search"/);
    assert.match(home,/data-toggle-filters[^>]*><svg/);
    assert.doesNotMatch(home,/&lt;svg/);
    assert.match(home,/data-category="walk"/);
    assert.doesNotMatch(home,/buymeacoffee.com/);
    assert.match(home,/class="action primary create-meetup" href="#create"/);
    for(const category of run("cats")) assert.match(home,new RegExp('data-category="'+category+'"'));
    assert.match(run('settingsPage()'),/buymeacoffee.com\/wjkrddbhyx/);
    assert.match(home,/id="advanced-filters"/);
    assert.ok(home.indexOf(run('t("userCreatedMeetups")'))<home.indexOf('id="filter"'));
    const nav=run('bottomNavigation("plans")');
    assert.match(nav,/#plans" aria-current="page"/);
    for(const route of ['discover','plans','create','profile']) assert.match(nav,new RegExp('href="#'+route+'"'));
    const header=run('headerNavigation("friends")');
    assert.match(header,/href="#friends"[^>]*aria-current="page"/);
    assert.doesNotMatch(run('settingsPage()'),/href="#admin"/);
    assert.match(run('user.admin=true;settingsPage()'),/href="#admin"/);
    run('user.admin=false');
  }
  run(`friendSearch='anna';friends=[{id:2,name:'Anna <One>',status:'accepted',bio:'<script>bad</script>'},{id:3,name:'Erik',status:'accepted'}]`);
  const list=run('friendsPage()');
  assert.match(list,/Anna &lt;One&gt;/);assert.doesNotMatch(list,/<script>/);
  assert.match(list,/data-friend-name="erik" hidden/);
  assert.match(list,/#messages\/2/);assert.match(list,/#friends\/invite\/2/);
  run('session()');assert.equal(run('friendSearch'),'');
  const main=readFileSync(new URL('../../app/src/main/java/se/hangagbg/android/MainActivity.java',import.meta.url),'utf8');
  const android12=readFileSync(new URL('../../app/src/main/res/values-v31/styles.xml',import.meta.url),'utf8');
  assert.match(main,/setImageResource\(R.drawable.logo_mark\)/);
  assert.match(android12,/@drawable\/logo_mark/);
  assert.match(main,/web.postDelayed\(\(\) -> hideSplash\(\), 2000\)/);
  assert.doesNotMatch(main,/hideSplash\(\), (120|8000)\)/);
});

test('member profile has photo, name, chat, languages and distinct meetup roles without email disclosure',()=>{
  const run=ui();
  run(`memberProfile={id:2,name:'Anna',email:'private@test.invalid',uid:'firebase-secret',photo:'data:image/jpeg;base64,/9j/2Q==',bio:'Walks',languages:'Svenska, English',canMessage:false,meetups:[{id:11,title:'Hosted walk',start:new Date().toISOString(),organized:true,organizer:'Anna',area:'Tuve'},{id:12,title:'Attending fika',start:new Date().toISOString(),organized:false,organizer:'Erik',area:'Linné'}]};events.push(...memberProfile.meetups)`);
  for(const language of ['sv','en']) {
    const html=run(`lang='${language}';memberPage(2)`);
    assert.match(html,/<img class="avatar avatar-photo"/);
    assert.match(html,/#messages\/2/);assert.match(html,/Svenska, English/);
    assert.match(html,/#event\/11/);assert.match(html,/#event\/12/);
    assert.doesNotMatch(html,/private@test|firebase-secret/);
    assert.doesNotMatch(run('events=[];memberMeetupCard(memberProfile.meetups[0])'),/href=/);
    run('events.push(...memberProfile.meetups)');
    assert.match(run('profilePage()'),/type="file" accept="image\/jpeg,image\/png,image\/webp"/);
    assert.match(run(`avatar('Anna','javascript:alert(1)')`),/>A<\/span>/);
    assert.match(run(`avatar('Anna','https://tracker.invalid/image')`),/>A<\/span>/);
  }
});

test('company today shuffles once and pages through distinct groups of three, excluding self and expired entries',()=>{
  const run=ui();
  run(`globalThis.randomCalls=0;Math.random=()=>{randomCalls++;return 0};
    availability=Array.from({length:7},(_,i)=>({user_id:i+2,name:'Member '+i,area:'Tuve',activity:'walk',from:new Date().toISOString(),until:new Date(Date.now()+600000).toISOString()}));
    availability.push({user_id:1,name:'Davor',area:'Tuve',activity:'walk',from:new Date().toISOString(),until:new Date(Date.now()+600000).toISOString()},
      {user_id:90,name:'Expired',from:new Date().toISOString(),until:new Date(Date.now()-1000).toISOString()});`);
  const first=run('companySelection(companyCandidates()).map(p=>p.user_id).join(",")');
  assert.equal(first.split(',').length,3);
  assert.notEqual(first,'2,3,4');
  const calls=run('randomCalls');
  assert.equal(run('companySelection(companyCandidates()).map(p=>p.user_id).join(",")'),first);
  assert.equal(run('randomCalls'),calls);
  const html=run('todayCompany()');assert.match(html,/data-next-company/);
  assert.equal((html.match(/<li>/g)||[]).length,3);assert.doesNotMatch(html,/Expired/);
  run('nextCompany()');
  const second=run('companySelection(companyCandidates()).map(p=>p.user_id).join(",")');
  run('nextCompany()');
  const third=run('companySelection(companyCandidates()).map(p=>p.user_id).join(",")');
  const all=[...first.split(','),...second.split(','),...third.split(',')];
  assert.equal(all.length,7);assert.equal(new Set(all).size,7);assert.ok(!all.includes('1')&&!all.includes('90'));
  run('nextCompany()');assert.equal(run('companySelection(companyCandidates()).map(p=>p.user_id).join(",")'),first);
  run('availability=availability.filter(p=>p.user_id===2||p.user_id===3)');
  assert.doesNotMatch(run('todayCompany()'),/data-next-company/);
});

test('availability badges use current Stockholm day and disappear on expiry, removal and account switch',()=>{
  const run=ui();
  run(`globalThis.nowValue=Date.parse('2026-11-20T21:00:00Z');globalThis.NativeDate=Date;
    Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[nowValue]))}static now(){return nowValue}};
    availability=[{user_id:1,name:'Davor',area:'Tuve',activity:'walk',from:'2026-11-20T20:00:00Z',until:'2026-11-20T23:00:00Z'}];`);
  let html=run('availabilityIndicator(1)');assert.doesNotMatch(html,/hidden/);assert.match(html,/Tillgänglig idag/);
  assert.match(run('photoEditor()'),/Davor<\/strong><span class="availability-dot"/);
  run(`memberProfile={id:1,name:'Davor',meetups:[]}`);
  assert.match(run('memberPage(1)'),/Davor<span class="availability-dot"/);
  run('nowValue+=2*3600000');assert.match(run('availabilityIndicator(1)'),/hidden/);
  run(`nowValue=NativeDate.parse('2026-11-20T21:00:00Z');availability[0].from='2026-11-19T21:00:00Z'`);
  assert.match(run('availabilityIndicator(1)'),/hidden/);
  run('availability=[]');assert.match(run('availabilityIndicator(1)'),/hidden/);
  run(`companyOrder=[2,3,4];companyOffset=3;session()`);assert.equal(run('companyOrder.length+companyOffset'),0);
});

test('an older availability response cannot restore a removed or previous-account availability',async()=>{
  const run=ui();
  run(`globalThis.finishAvailability=null;api=()=>new Promise(resolve=>{finishAvailability=resolve});`);
  const pending=run('refreshAvailability()');
  run('availabilityRevision++;availability=[];finishAvailability([{user_id:1,name:"Old availability"}])');
  await pending;assert.equal(run('availability.length'),0);
  const next=run('refreshAvailability()');
  run('user={id:9,name:"Other"};finishAvailability([{user_id:1,name:"Private old list"}])');
  await next;assert.equal(run('availability.length'),0);
});

test('company cards link photos to profiles and join a meeting, with a full list and separate camera chooser',()=>{
  const run=ui();
  run(`availability=[{user_id:2,name:'Anna',area:'Tuve',activity:'walk',from:new Date(Date.now()-60000).toISOString(),until:new Date(Date.now()+3600000).toISOString()}];companyPhotoCache.set(2,{photo:'data:image/jpeg;base64,/9j/2Q==',checked:Date.now()});memberProfile={id:2,name:'Anna',meetups:[]}`);
  for(const language of ['sv','en']) {
    run(`lang='${language}'`);
    const cards=run('todayCompany()');
    assert.match(cards,/data-company-photo="2" href="#member\/2"/);
    assert.match(cards,/<img class="avatar avatar-photo"/);
    assert.match(cards,/data-accept-company="2"/);assert.match(cards,/#company/);
    assert.match(run('companyPage()'),/data-accept-company="2"/);
    assert.match(run('memberPage(2)'),/data-accept-company="2"/);
    assert.match(run('offerPage(2)'),/data-accept-company="2"/);
    assert.doesNotMatch(run('offerPage(2)'),/name="place"|availability-offer/);
    assert.match(run('photoEditor()'),/id="profile-camera-input"[^>]*capture="user"/);
  }
  run('availability=[]');assert.doesNotMatch(run('offerPage(2)'),/data-form="availability-offer"/);
});

test('late company photo responses do not leak images across accounts',async()=>{
  const run=ui();
  run(`availability=[{user_id:2,from:new Date().toISOString(),until:new Date(Date.now()+600000).toISOString()}];document.querySelectorAll=()=>[{dataset:{companyPhoto:'2'}}];globalThis.finishPhoto=null;api=()=>new Promise(resolve=>{finishPhoto=resolve});`);
  const pending=run('refreshCompanyPhotos()');
  run('session();user={id:9,name:"Other"};finishPhoto({photo:"private-old-image"})');
  await pending;
  assert.equal(run('companyPhotoCache.size'),0);
});

test('Google sign-in keeps first-profile consent and Google account deletion accessible',()=>{
  const run=ui();
  run('user=null;window.HangaAndroid={googleSignInAvailable:()=>true};hangaCloud.needsGoogleProfile=false');
  assert.match(run('authPage("login")'),/data-google-login/);
  assert.match(run('authPage("register")'),/data-google-login/);
  run('hangaCloud.needsGoogleProfile=true');
  const onboarding=run('authPage("google")');
  assert.match(onboarding,/name="name"/);assert.match(onboarding,/name="adult" type="checkbox" required/);
  assert.doesNotMatch(onboarding,/type="password"/);
  run('user={id:1,name:"Anna",email:"private@example.test"};hangaCloud.googleAccount=true');
  const profile=run('profilePage()');
  assert.doesNotMatch(profile,/data-form="deleteAccount"|type="password"|private@example.test/);
  const settings=run('settingsPage()');
  assert.match(settings,/Google/);assert.match(settings,/data-form="deleteAccount"/);
  assert.doesNotMatch(settings,/type="password"|data-form="accountPassword"|data-form="accountEmail"/);
  assert.match(settings,/private@example.test/);
});

test('joined company cards open chat and the organizer sees acceptors without email',()=>{
  const run=ui();
  run(`availability=[{user_id:2,name:'Anna',area:'Tuve',activity:'walk',joined:true,from:new Date().toISOString(),until:new Date(Date.now()+600000).toISOString()}]`);
  assert.match(run('todayCompany()'),/#messages\/2/);
  assert.doesNotMatch(run('todayCompany()'),/data-accept-company/);
  run(`availability=[{user_id:1,name:'Davor',area:'Tuve',activity:'walk',participants:[{id:2,name:'Anna'}],from:new Date().toISOString(),until:new Date(Date.now()+600000).toISOString()}]`);
  assert.match(run('todayCompany()'),/#messages\/2/);
  assert.match(run('availabilityPage()'),/company-participants/);
  assert.doesNotMatch(run('todayCompany()'),/@/);
});

test('Tickster cards identify their source, keep safe links and support meetup creation',()=>{
 const run=ui();
 run(`globalThis.tickster={id:'tickster-g1gpyukje60tybu',provider:'tickster',title:'Konsert',place:'Pustervik',organizer:'Arrangör',source:'https://www.tickster.com/sv/events/g1gpyukje60tybu',start:new Date(Date.now()+3600000).toISOString(),end:new Date(Date.now()+7200000).toISOString(),city:true,area:'Göteborg',category:'other'}`);
 assert.equal(run('validCityEvent(tickster)'),true);
 assert.equal(run('validCityEvent({...tickster,source:"https://evil.example"})'),false);
 assert.match(run('cityCard(tickster)'),/Tickster/);
 assert.match(run('cityPage(tickster)'),/#create\/city\/tickster-g1gpyukje60tybu/);
 assert.doesNotMatch(run('cityCard(tickster)'),/Göteborgs Stad/);
});

test('Tickster feed failures show an unavailable message instead of no events',()=>{
 const run=ui();run(`filters={...defaultFilters,eventSource:'tickster'};cityItems=[];ticksterUnavailable=true`);
 assert.match(run('results()'),/Tickster kan inte hämtas/);
 run(`lang='en'`);assert.match(run('results()'),/Tickster could not be loaded/);
});


test('account operations and interface language live in Settings, and a public profile never reveals email',()=>{
  const run=ui();
  for(const language of ['sv','en']) {
    run(`lang='${language}';hangaCloud.googleAccount=false;blockedPeople=[{id:7,name:'Blocked <person>'}]`);
    const profile=run('profilePage()'),settings=run('settingsPage()');
    assert.doesNotMatch(profile,/data-logout|data-form="deleteAccount"|newPassword|name="email"|name="appLanguage"|hidden@example.test/);
    for(const pattern of [/data-logout/,/data-form="deleteAccount"/,/data-form="accountPassword"/,/data-form="accountEmail"/,/name="appLanguage"/,/data-block-person="7"/])assert.match(settings,pattern);
    assert.match(settings,/Blocked &lt;person&gt;/);assert.match(settings,/privacy.html/);
    assert.match(settings,/name="newPassword"[^>]*minlength="8"/);
    assert.doesNotMatch(settings,/<details[^>]* open/);
    run(`memberProfile={id:2,name:'Anna',bio:'Hi',languages:'Svenska',email:'secret@example.test',meetups:[]}`);
    assert.doesNotMatch(run('memberPage(2)'),/secret@example.test/);
  }
  const loggedOut=run('user=null;settingsPage()');
  assert.match(loggedOut,/name="appLanguage"/);assert.doesNotMatch(loggedOut,/data-logout|data-form="deleteAccount"/);
});

test('account forms retain public fields and reauthenticate instead of clearing a profile',async()=>{
  const run=ui();
  run(`globalThis.operations=[];globalThis.lastStatus='';status=key=>{lastStatus=key};render=()=>{};load=async()=>{};
    api=async(path,data)=>{operations.push({path,data});return {...user,emailPending:false}};
    user={...user,bio:'My bio',languages:'Svenska, English',interests:'Walks'};`);
  await run(`listeners.submit({preventDefault(){},target:{dataset:{form:'accountPassword'},values:{current:'old password',newPassword:'abcdefgh'},querySelector(){return {disabled:false}}}})`);
  assert.equal(run('operations[0].path'),'/me');
  for(const key of ['name','email','area','bio','languages','interests'])assert.equal(run(`operations[0].data.${key}`),run(`user.${key}`));
  assert.equal(run('operations[0].data.newPassword'),'abcdefgh');assert.equal(run('operations[0].data.current'),'old password');assert.equal(run('lastStatus'),'accountSaved');
  await run(`listeners.submit({preventDefault(){},target:{dataset:{form:'accountEmail'},values:{current:'old password',email:'new@example.test'},querySelector(){return {disabled:false}}}})`);
  assert.equal(run('operations[1].data.email'),'new@example.test');assert.equal(run('operations[1].data.bio'),'My bio');
  await run(`listeners.submit({preventDefault(){},target:{dataset:{form:'profile'},values:{name:'Updated',area:'Haga',bio:'New bio',languages:'English',interests:'Coffee'},querySelector(){return {disabled:false}}}})`);
  assert.equal(run('operations[2].data.email'),'hidden@example.test');assert.equal(run('operations[2].data.bio'),'New bio');
});

test('account password rejects short or unauthenticated changes before sending any request',async()=>{
  const run=ui();
  run(`globalThis.sent=0;globalThis.lastStatus='';status=key=>{lastStatus=key};api=async()=>{sent++};`);
  for(const values of [{current:'secret',newPassword:'short'},{current:'',newPassword:'abcdefgh'}]) {
    await run(`listeners.submit({preventDefault(){},target:{dataset:{form:'accountPassword'},values:${JSON.stringify(values)},querySelector(){return {disabled:false}}}})`);
    assert.equal(run('sent'),0);
  }
});

test('featured meetup excludes hidden, expired and cancelled entries and yields to search filters',()=>{
  const run=ui();
  run(`events.push({...events[0],id:11,title:'Hidden',hidden:true},{...events[0],id:12,title:'Cancelled',cancelled:true},{...events[0],id:13,title:'Past',start:new Date(Date.now()-1000).toISOString()})`);
  const featured=run('featuredMeetup()');
  assert.match(featured,/featured-card/);assert.doesNotMatch(featured,/>Hidden<|>Cancelled<|>Past</);
  assert.equal(run("filters.query='Walk';featuredMeetup()"),'');
});


test('offline demo Settings and profiles do not depend on Firebase being present',()=>{
  const run=ui({demo:true});
  run('delete globalThis.hangaCloud');
  for(const language of ['sv','en']) {
    run(`lang='${language}'`);
    assert.match(run('settingsPage()'),/data-logout/);
    assert.match(run('profilePage()'),/data-form="profile"/);
  }
});


test('native banner placement uses real navigation height and hides while editing',()=>{
  const run=ui();
  run(`globalThis.placements=[];window.HangaAndroid={adPlacement:(...args)=>placements.push(args)};
    document.querySelector=()=>({getBoundingClientRect:()=>({height:82.5})});
    document.activeElement={tagName:'BODY'};location.hash='#discover';window.hangaSyncAdPlacement();`);
  assert.equal(run('placements[0][0]'),'discover');assert.equal(run('placements[0][1]'),83);
  run(`document.activeElement.tagName='TEXTAREA';window.hangaSyncAdPlacement()`);
  assert.equal(run('placements[1][0]'),'form');
  run(`lang='en';document.activeElement.tagName='BODY';location.hash='#messages/2';window.hangaSyncAdPlacement()`);
  assert.equal(run('placements[2][0]'),'messages/2');assert.equal(run('placements[2][2]'),'en');
});

test('ad height and region-specific privacy choices update without re-rendering a form',()=>{
  const run=ui();
  run(`globalThis.spacing={};globalThis.privacyButton={hidden:true};document.documentElement={style:{setProperty:(key,value)=>spacing[key]=value}};document.getElementById=()=>privacyButton;`);
  run('window.hangaAdState(84,true)');
  assert.equal(run('spacing["--ad-height"]'),'84px');assert.equal(run('privacyButton.hidden'),false);
  assert.match(run('window.HangaAndroid={adPrivacy(){}};settingsPage()'),/data-ad-privacy/);
  run('window.hangaAdState(0,false)');
  assert.equal(run('spacing["--ad-height"]'),'0px');assert.equal(run('privacyButton.hidden'),true);
  const demo=ui({demo:true});
  demo('window.HangaAndroid={adPlacement(){throw new Error("must not request ads in demo")},adPrivacy(){}};window.hangaSyncAdPlacement()');
  assert.doesNotMatch(demo('settingsPage()'),/data-ad-privacy/);
});
