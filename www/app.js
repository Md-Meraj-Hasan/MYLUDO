'use strict';
const COLORS = {
  Green:{board:'#39D14C',token:'#2ECC40',inner:'#1A8A24',name:'#20B83F',start:[1,6],home:[0,0],safeStart:[1,6]},
  Blue:{board:'#0084F5',token:'#0074D9',inner:'#004B8C',name:'#087FE5',start:[8,1],home:[9,0],safeStart:[8,1]},
  Red:{board:'#FF574B',token:'#FF4136',inner:'#B32E27',name:'#F0443E',start:[13,8],home:[9,9],safeStart:[13,8]},
  Yellow:{board:'#FFE61A',token:'#FFDC00',inner:'#B39E00',name:'#FFE61A',start:[6,13],home:[0,9],safeStart:[6,13]}
};
const ORDER=['Green','Blue','Red','Yellow'];
const SAFE=[[1,6],[8,1],[13,8],[6,13],[2,8],[6,2],[12,6],[8,12]];
const $=id=>document.getElementById(id);
let state=null;
let supremeTimerId=null;
let supremeEndsAt=0;
let turboTimerId=null;
let ninjaTimerId=null;
let exitRequested=false;
// Premium offline Ludo audio: locally synthesized music + separate action effects.
let audioContext=null,audioMaster=null,audioCompressor=null,musicTimer=null,musicStep=0;
let bgSoundEnabled=true,effectSoundEnabled=true;
try {
 bgSoundEnabled=localStorage.getItem('ludoBgSoundEnabled')!=='false';
 effectSoundEnabled=localStorage.getItem('ludoEffectSoundEnabled')!=='false';
 const legacy=localStorage.getItem('ludoSoundEnabled');
 if(legacy!==null && localStorage.getItem('ludoBgSoundEnabled')===null && localStorage.getItem('ludoEffectSoundEnabled')===null){
  bgSoundEnabled=legacy!=='false';effectSoundEnabled=legacy!=='false';
  localStorage.setItem('ludoBgSoundEnabled',String(bgSoundEnabled));
  localStorage.setItem('ludoEffectSoundEnabled',String(effectSoundEnabled));
 }
} catch (_) {}
function updateSoundButtons(){
 const bg=$('bgSoundToggle'),fx=$('effectSoundToggle');
 if(bg){bg.textContent=bgSoundEnabled?'🎵 Music':'🔇 Music';bg.setAttribute('aria-pressed',String(bgSoundEnabled));bg.classList.toggle('sound-off',!bgSoundEnabled);}
 if(fx){fx.textContent=effectSoundEnabled?'🔔 FX':'🔕 FX';fx.setAttribute('aria-pressed',String(effectSoundEnabled));fx.classList.toggle('sound-off',!effectSoundEnabled);}
}
function ensureAudio(){
 if(!effectSoundEnabled)return null;
 try{
  const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return null;
  if(!audioContext){audioContext=new Ctx();audioMaster=audioContext.createGain();audioCompressor=audioContext.createDynamicsCompressor();audioCompressor.threshold.value=-16;audioCompressor.knee.value=18;audioCompressor.ratio.value=4;audioCompressor.attack.value=.004;audioCompressor.release.value=.18;audioMaster.gain.value=.92;audioMaster.connect(audioCompressor);audioCompressor.connect(audioContext.destination);}
  if(audioContext.state==='suspended')audioContext.resume();
  return audioContext;
 }catch(_){return null;}
}
function tone(freq,when,duration,type='sine',volume=.18,endFreq=null){
 const ctx=ensureAudio();if(!ctx||!audioMaster)return;
 const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(Math.max(30,freq),when);
 if(endFreq!==null)o.frequency.exponentialRampToValueAtTime(Math.max(30,endFreq),when+duration);
 g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(Math.max(.0002,volume),when+.012);g.gain.exponentialRampToValueAtTime(.0001,when+duration);
 o.connect(g);g.connect(audioMaster);o.start(when);o.stop(when+duration+.025);
}
function noiseHit(when,duration=.09,volume=.16){
 const ctx=ensureAudio();if(!ctx||!audioMaster)return;
 const n=Math.max(1,Math.floor(ctx.sampleRate*duration)),buf=ctx.createBuffer(1,n,ctx.sampleRate),data=buf.getChannelData(0);
 for(let i=0;i<n;i++)data[i]=(Math.random()*2-1)*(1-i/n);
 const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),g=ctx.createGain();src.buffer=buf;filter.type='lowpass';filter.frequency.value=2400;
 g.gain.setValueAtTime(volume,when);g.gain.exponentialRampToValueAtTime(.0001,when+duration);src.connect(filter);filter.connect(g);g.connect(audioMaster);src.start(when);src.stop(when+duration);
}
function playSound(kind){
 const ctx=ensureAudio();if(!ctx)return;const t=ctx.currentTime+.008;
 switch(kind){
  case 'start': [392,523,659,784].forEach((f,i)=>tone(f,t+i*.085,.22,'triangle',.22));break;
  case 'dice': noiseHit(t,.19,.24);tone(620,t+.015,.10,'triangle',.22,260);tone(410,t+.09,.10,'triangle',.18,190);tone(760,t+.17,.12,'sine',.17);break;
  case 'diceResult': tone(660,t,.10,'triangle',.20);tone(880,t+.09,.16,'triangle',.22);break;
  case 'move': tone(740,t,.045,'sine',.10,520);break;
  case 'launch': [523,659,784].forEach((f,i)=>tone(f,t+i*.07,.14,'triangle',.20));break;
  case 'capture': noiseHit(t,.22,.28);tone(220,t,.18,'sawtooth',.24,82);tone(130,t+.10,.22,'triangle',.20,55);break;
  case 'safe': tone(880,t,.09,'sine',.19);tone(1175,t+.08,.13,'sine',.22);break;
  case 'home': [523,659,784,1047].forEach((f,i)=>tone(f,t+i*.105,.22,'triangle',.23));break;
  case 'turn': [587,740].forEach((f,i)=>tone(f,t+i*.10,.14,'sine',.16));break;
  case 'noMove': tone(330,t,.16,'triangle',.18,220);tone(260,t+.13,.17,'sine',.14,190);break;
  case 'win': [523,659,784,1047,1318].forEach((f,i)=>tone(f,t+i*.13,.30,'triangle',.24));break;
  case 'tap': tone(660,t,.055,'sine',.12);break;
 }
}
function stopBackgroundMusic(){
 if(musicTimer!==null){clearTimeout(musicTimer);musicTimer=null;}
 const music=$('bgMusic');if(music){music.pause();music.currentTime=0;}
}
function startBackgroundMusic(){
 stopBackgroundMusic();if(!bgSoundEnabled||!state||state.gameOver)return;
 const music=$('bgMusic');if(!music)return;
 music.volume=0.38;
 const playPromise=music.play();
 if(playPromise&&typeof playPromise.catch==='function')playPromise.catch(()=>{});
}
$('bgSoundToggle').addEventListener('click',()=>{bgSoundEnabled=!bgSoundEnabled;try{localStorage.setItem('ludoBgSoundEnabled',String(bgSoundEnabled));}catch(_){}if(bgSoundEnabled){if(state)startBackgroundMusic();}else stopBackgroundMusic();updateSoundButtons();});
$('effectSoundToggle').addEventListener('click',()=>{effectSoundEnabled=!effectSoundEnabled;try{localStorage.setItem('ludoEffectSoundEnabled',String(effectSoundEnabled));}catch(_){}if(effectSoundEnabled)playSound('tap');updateSoundButtons();});
updateSoundButtons();
function buildNames(){const n=Number($('playerCount').value);const ps=n===2?['Green','Red']:n===3?['Green','Blue','Red']:ORDER;const holder=$('nameInputs');holder.innerHTML='';ps.forEach((p,i)=>{const wrap=document.createElement('label');wrap.className='name-field';wrap.innerHTML=`${p} player<input maxlength="12" autocomplete="off" value="${p}" aria-label="${p} player name">`;wrap.querySelector('input').dataset.player=p;holder.appendChild(wrap)});}
$('playerCount').addEventListener('change',buildNames);buildNames();
const GAME_SAVE_KEY='niceLudo.activeGame.v1';
let resumeRequested=false;
function persistGame(){
 if(!state||state.gameOver){try{localStorage.removeItem(GAME_SAVE_KEY);}catch(_){}return;}
 try{
  const payload={state,supremeEndsAt,savedAt:Date.now()};
  localStorage.setItem(GAME_SAVE_KEY,JSON.stringify(payload,(_,v)=>v instanceof Set?{$set:[...v]}:v));
 }catch(e){console.warn('Game progress could not be saved',e);}
}
function readSavedGame(){
 try{
  const raw=localStorage.getItem(GAME_SAVE_KEY);if(!raw)return null;
  const data=JSON.parse(raw,(_,v)=>v&&Array.isArray(v.$set)?new Set(v.$set):v);
  if(!data||!data.state||!Array.isArray(data.state.players)||!data.state.tokens||!data.state.paths)return null;
  return data;
 }catch(e){console.warn('Saved game could not be read',e);return null;}
}
function resumeSavedGame(){
 const data=readSavedGame();if(!data)return;
 resumeRequested=false;state=data.state;supremeEndsAt=data.supremeEndsAt||0;
 state.rolling=false;state.animating=false;state.moveLocked=false;
 state.canMove=!!state.canMove&&!state.gameOver;
 $('playerSetup').classList.add('hidden');document.querySelector('.mode-panel').classList.add('hidden');$('game').classList.remove('hidden');
 renderPlayerCards();drawBoard();renderStatus();startBackgroundMusic();
 if(state.mode==='supreme'){if(supremeEndsAt<=Date.now())finishSupremeGame();else{clearInterval(supremeTimerId);supremeTimerId=setInterval(()=>{if(!state||state.mode!=='supreme'||state.gameOver){clearInterval(supremeTimerId);supremeTimerId=null;return;}renderSupremeHud();if(Date.now()>=supremeEndsAt)finishSupremeGame();},250);renderSupremeHud();}}
 if(state.mode==='turbo'){state.turboPaused=false;startTurboTurnClock();startTurboTimer();}
 if(state.mode==='ninja'){state.ninjaPaused=false;startNinjaTurnClock();startNinjaTimer();}
 persistGame();
}
let selectedMode='classic';
const MODE_INFO={
 classic:{label:'Nice Classic',description:'Your original Nice Ludo rules.'},
 supreme:{label:'Supreme',description:'Point-based mode: all tokens open, timed play and bonus turns.'},
 turbo:{label:'Zupee Turbo',description:'All tokens open · 10s move timer · 30s time bank · points mode.'},
 ninja:{label:'Ninja',description:'Dice-less · 30 moves each · points · no player elimination.'}
};
function selectLudoMode(mode){
 if(!MODE_INFO[mode])return;
 selectedMode=mode;
 document.querySelectorAll('.mode-option').forEach(button=>{
  const active=button.dataset.mode===mode;
  button.classList.toggle('selected',active);
  button.setAttribute('aria-pressed',String(active));
 });
 $('modeDescription').textContent=MODE_INFO[mode].description;
}
document.querySelectorAll('.mode-option').forEach(button=>button.addEventListener('click',()=>selectLudoMode(button.dataset.mode)));
function pathForGreen(){const p=[];for(let i=1;i<6;i++)p.push([i,6]);for(let i=5;i>=0;i--)p.push([6,i]);p.push([7,0],[8,0]);for(let i=1;i<6;i++)p.push([8,i]);for(let i=9;i<15;i++)p.push([i,6]);p.push([14,7],[14,8]);for(let i=13;i>8;i--)p.push([i,8]);for(let i=9;i<15;i++)p.push([8,i]);p.push([7,14],[6,14]);for(let i=13;i>8;i--)p.push([6,i]);for(let i=5;i>=0;i--)p.push([i,8]);p.push([0,7],[0,6]);for(let i=1;i<7;i++)p.push([i,7]);return p;}
function rotate(path){return path.map(([x,y])=>[14-y,x]);}
function makePaths(){const g=pathForGreen();const b=rotate(g),r=rotate(b),y=rotate(r);return {Green:g,Blue:b,Red:r,Yellow:y};}
function startGame(){if(selectedMode!=='classic'&&selectedMode!=='supreme'&&selectedMode!=='turbo'&&selectedMode!=='ninja'){showModal('Mode Rules Not Activated',MODE_INFO[selectedMode].label+' will be enabled after its separate rules engine is implemented and tested.');return;}const count=Number($('playerCount').value);const players=count===2?['Green','Red']:count===3?['Green','Blue','Red']:ORDER.slice();const names={};for(const input of document.querySelectorAll('#nameInputs input')){const v=input.value.trim();if(!/^(?=.{1,12}$)[A-Za-z]+(?: [A-Za-z]+)*$/.test(v)){showModal('Name Not Accepted','Please enter 1–12 letters; spaces between words are allowed.');input.focus();return;}names[input.dataset.player]=v;}
 const tokens={};players.forEach(p=>{for(let i=0;i<4;i++)tokens[`${p}_${i}`]=(selectedMode==='supreme'||selectedMode==='turbo'||selectedMode==='ninja')?0:-1;});state={mode:selectedMode,players,names,tokens,paths:makePaths(),current:0,dice:0,canMove:false,sixStreak:0,snapshot:null,captured:new Set((selectedMode==='supreme'||selectedMode==='turbo'||selectedMode==='ninja')?players:[]),finishOrder:[],gameOver:false,rolling:false,animating:false,moveLocked:false,tokenPoints:{},scores:Object.fromEntries(players.map(p=>[p,0])),turboDecks:{},turboDeckIndex:{},turboBank:Object.fromEntries(players.map(p=>[p,30000])),turboMisses:Object.fromEntries(players.map(p=>[p,0])),turboMoves:Object.fromEntries(players.map(p=>[p,0])),turboMaxMoves:count===2?30:count===4?18:24,turboDone:new Set(),eliminated:new Set(),ninjaDecks:{},ninjaDeckIndex:{},ninjaMoves:Object.fromEntries(players.map(p=>[p,0])),ninjaMisses:Object.fromEntries(players.map(p=>[p,0])),ninjaDone:new Set(),ninjaBank:Object.fromEntries(players.map(p=>[p,30000])),ninjaTurnDeadline:0,ninjaLastTick:0,ninjaPaused:false};players.forEach(p=>{for(let i=0;i<4;i++)state.tokenPoints[`${p}_${i}`]=0;if(selectedMode==='turbo'){state.turboDecks[p]=shuffledDiceDeck();state.turboDeckIndex[p]=0;}if(selectedMode==='ninja'){state.ninjaDecks[p]=shuffledNinjaDeck();state.ninjaDeckIndex[p]=0;}});saveSnapshot();$('playerSetup').classList.add('hidden');document.querySelector('.mode-panel').classList.add('hidden');$('game').classList.remove('hidden');$('modeHud').classList.add('hidden');renderPlayerCards();drawBoard();renderStatus();playSound('start');startBackgroundMusic();if(selectedMode==='supreme')startSupremeTimer();if(selectedMode==='turbo')startTurboTimer();if(selectedMode==='ninja')startNinjaTimer();}
$('startGame').addEventListener('click',startGame);
$('newGame').addEventListener('click',()=>showConfirm('Start New Game?','Your current game progress will be lost. Do you want to start a new game?'));
$('modalCancel').addEventListener('click',()=>{exitRequested=false;closeModal();});
$('modalConfirm').addEventListener('click',()=>{
 if(exitRequested){
  exitRequested=false;closeModal();
  const appPlugin=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
  if(appPlugin&&appPlugin.exitApp)appPlugin.exitApp();
  return;
 }
 if(resumeRequested){resumeSavedGame();closeModal();return;}closeModal();try{localStorage.removeItem(GAME_SAVE_KEY);}catch(_){}clearInterval(supremeTimerId);supremeTimerId=null;clearInterval(turboTimerId);turboTimerId=null;clearInterval(ninjaTimerId);ninjaTimerId=null;state=null;$('game').classList.add('hidden');$('modeHud').classList.add('hidden');document.querySelector('.mode-panel').classList.remove('hidden');$('playerSetup').classList.remove('hidden');buildNames();
});
const nativeAppPlugin=window.Capacitor&&window.Capacitor.Plugins&&window.Capacitor.Plugins.App;
if(nativeAppPlugin&&nativeAppPlugin.addListener){
 nativeAppPlugin.addListener('backButton',()=>{
  exitRequested=true;
  $('modalCancel').textContent='NO';
  $('modalConfirm').textContent='YES';
  $('modalTitle').textContent='Exit Nice Ludo?';
  $('modalMessage').textContent='Do you want to exit the app?';
  $('modalOk').classList.add('hidden');
  $('modalCancel').classList.remove('hidden');
  $('modalConfirm').classList.remove('hidden');
  $('modal').classList.remove('hidden');
 });
}
function saveSnapshot(){state.snapshot={tokens:{...state.tokens},captured:new Set(state.captured),finishOrder:state.finishOrder.slice()};state.sixStreak=0;}
function restoreSnapshot(){if(state.snapshot){state.tokens={...state.snapshot.tokens};state.captured=new Set(state.snapshot.captured);state.finishOrder=state.snapshot.finishOrder.slice();}state.sixStreak=0;state.dice=0;state.canMove=false;}
function currentPlayer(){return state.players[state.current];}
function renderPlayerCards(){const hud=$('modeHud');if(hud&&!hud.querySelector('#modeTimer')){hud.innerHTML='<div class="mode-timer">TIME <strong id="modeTimer">10:00</strong></div><div id="modeScores" class="mode-scores"></div>';}const top=$('topPlayers'),bottom=$('bottomPlayers');top.innerHTML='';bottom.innerHTML='';// Match the Python layout: Green/Blue above the board, Yellow/Red below.
const groups=[['Green','Blue'],['Yellow','Red']];groups.forEach((group,idx)=>group.forEach(p=>{const card=document.createElement('div');card.className='player-card'+(state.players.includes(p)?'':' inactive');card.id=`card-${p}`;const name=document.createElement('div');name.className='player-name'+(p==='Yellow'?' yellow':'');name.textContent=state.names[p];name.style.background=COLORS[p].name;const dice=document.createElement('button');dice.className='dice';dice.id=`dice-${p}`;dice.type='button';dice.setAttribute('aria-label',`${p} dice`);dice.textContent='?';dice.addEventListener('click',()=>rollDice(p));const controls=document.createElement('div');controls.className='player-controls';controls.id=`controls-${p}`;controls.appendChild(dice);card.append(name,controls);(idx===0?top:bottom).appendChild(card);}));}
function svgEl(tag,attrs={},parent=$('board')){const e=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>e.setAttribute(k,v));parent.appendChild(e);return e;}
function rectCell(x,y,fill='#fff',extra={}){return svgEl('rect',{x:x*40,y:y*40,width:40,height:40,fill,class:'cell',...extra});}
function starPoints(cx,cy,r){let pts=[];for(let i=0;i<10;i++){const a=i*36*Math.PI/180-1.57,rr=i%2===0?r:r/2.5;pts.push(`${cx+rr*Math.cos(a)},${cy+rr*Math.sin(a)}`)}return pts.join(' ')}
function drawBoard(){const svg=$('board');svg.innerHTML='';svgEl('rect',{x:0,y:0,width:600,height:600,fill:'#fff',stroke:'#222','stroke-width':2});for(let i=0;i<15;i++)for(let j=0;j<15;j++){const inHome=(i<6&&j<6)||(i>=9&&j<6)||(i<6&&j>=9)||(i>=9&&j>=9);if(!inHome)rectCell(i,j,'#fff');}
// Four homes and coloured inner yards.
[['Green',0,0],['Blue',9,0],['Yellow',0,9],['Red',9,9]].forEach(([p,x,y])=>{svgEl('rect',{x:x*40,y:y*40,width:240,height:240,fill:'#fff',stroke:'#222','stroke-width':3});svgEl('circle',{cx:(x+3)*40,cy:(y+3)*40,r:105,fill:COLORS[p].board,stroke:'#222','stroke-width':2});const offs=[[-1,-1],[-1,1],[1,-1],[1,1]];offs.forEach(([dx,dy])=>svgEl('circle',{cx:(x+3)*40+dx*42.86,cy:(y+3)*40+dy*42.86,r:19,fill:'#fff',stroke:'#222','stroke-width':1.5}));});
// Colour lanes on the standard cross.
for(let x=1;x<=5;x++)rectCell(x,7,COLORS.Green.board);for(let x=9;x<=13;x++)rectCell(x,7,COLORS.Red.board);for(let y=1;y<=5;y++)rectCell(7,y,COLORS.Blue.board);for(let y=9;y<=13;y++)rectCell(7,y,COLORS.Yellow.board);
// Centre triangles.
[['#0084F5','240,240 360,240 300,300'],['#39D14C','240,240 240,360 300,300'],['#FF574B','360,240 360,360 300,300'],['#FFE61A','240,360 360,360 300,300']].forEach(([fill,points])=>svgEl('polygon',{points,fill,stroke:'#222','stroke-width':2}));
// Start/safe stars.
[['Green',1,6],['Blue',8,1],['Red',13,8],['Yellow',6,13]].forEach(([p,x,y])=>{rectCell(x,y,COLORS[p].board);svgEl('polygon',{points:starPoints(x*40+20,y*40+20,17),fill:'#fff',stroke:'#222','stroke-width':1.5});});[[2,8],[6,2],[12,6],[8,12]].forEach(([x,y])=>{rectCell(x,y,'#d0d0d0');svgEl('polygon',{points:starPoints(x*40+20,y*40+20,17),fill:'#555',stroke:'#222','stroke-width':1.5});});
// The source board has thin black grid lines; redraw them over fills.
for(let i=0;i<=15;i++){const q=i*40; if((q>0&&q<240)||(q>360&&q<600)){svgEl('line',{x1:q,y1:240,x2:q,y2:360,stroke:'#222','stroke-width':.7});}else{svgEl('line',{x1:q,y1:0,x2:q,y2:600,stroke:'#222','stroke-width':.7});} if((q>0&&q<240)||(q>360&&q<600)){svgEl('line',{x1:240,y1:q,x2:360,y2:q,stroke:'#222','stroke-width':.7});}else{svgEl('line',{x1:0,y1:q,x2:600,y2:q,stroke:'#222','stroke-width':.7});}}
renderTokens();}
function blockOwner(coords){if(SAFE.some(c=>same(c,coords)))return null;const counts={};for(const [tag,pos] of Object.entries(state.tokens)){if(pos<0)continue;const p=tag.split('_')[0],c=state.paths[p][pos];if(same(c,coords))counts[p]=(counts[p]||0)+1;}return Object.keys(counts).find(p=>counts[p]>=2)||null;}
function same(a,b){return a&&b&&a[0]===b[0]&&a[1]===b[1];}
function calcRoute(player,current,dice){const path=state.paths[player],outerCount=path.length-6,last=path.length-1,captured=state.captured.has(player);let pos=current;const visited=[];for(let i=0;i<dice;i++){if(pos<0||pos>last)return null;let next=pos+1;if(pos===50)next=captured?52:51;else if(pos===outerCount-1)next=0;else if(next>last)return null;pos=next;visited.push(pos);}return {final:pos,visited,home:pos===last&&captured};}
function movableTokens(){if(state.gameOver)return[];const p=currentPlayer(),out=[];for(let i=0;i<4;i++){const tag=`${p}_${i}`,pos=state.tokens[tag];if(pos===-1){if(state.dice===6||state.mode==='supreme'||state.mode==='ninja')out.push(tag);}else if(calcRoute(p,pos,state.dice))out.push(tag);}return out;}
function tokenCell(tag){const p=tag.split('_')[0],pos=state.tokens[tag];if(pos<0){const home={Green:[3,3],Blue:[12,3],Yellow:[3,12],Red:[12,12]}[p];const offsets=[[-1,-1],[-1,1],[1,-1],[1,1]][Number(tag.split('_')[1])];return [home[0]+offsets[0]*1.07,home[1]+offsets[1]*1.07];}const c=state.paths[p][pos];return [c[0]+.5,c[1]+.5];}
function renderTokens(){const svg=$('board');svg.querySelectorAll('.token-layer').forEach(e=>e.remove());const layer=svgEl('g',{class:'token-layer'});const groups={};for(const [tag,pos] of Object.entries(state.tokens)){if(pos<0)continue;const p=tag.split('_')[0],cell=state.paths[p][pos],key=cell.join(',');(groups[key]||(groups[key]=[])).push(tag);}const movable=new Set(state.canMove?movableTokens():[]);const tags=Object.keys(state.tokens);tags.sort((a,b)=>Number(a.startsWith(currentPlayer()+'_'))-Number(b.startsWith(currentPlayer()+'_')));for(const tag of tags){const p=tag.split('_')[0],pos=state.tokens[tag];let [cx,cy]=tokenCell(tag);if(pos>=0){const cell=state.paths[p][pos],g=groups[cell.join(',')];if(g.length>1){const offsets=[[-.22,-.22],[.22,-.22],[-.22,.22],[.22,.22]],o=offsets[g.indexOf(tag)%4];cx+=o[0];cy+=o[1];}}const x=cx*40,y=cy*40;const g=svgEl('g',{class:'token-layer',transform:`translate(${x} ${y})`},layer);const circle=svgEl('circle',{cx:0,cy:0,r:g&&pos>=0&&groups[state.paths[p][pos].join(',')].length>1?13:16,fill:'#000',stroke:movable.has(tag)?'#111':'#000','stroke-width':movable.has(tag)?4:1,'stroke-dasharray':movable.has(tag)?'4 3':'none',class:'token'+(movable.has(tag)?' movable':'')},g);svgEl('circle',{cx:0,cy:0,r:12,fill:COLORS[p].token,stroke:COLORS[p].token},g);svgEl('circle',{cx:0,cy:0,r:7.5,fill:COLORS[p].inner},g);svgEl('circle',{cx:0,cy:0,r:5.5,fill:'none',stroke:'#fff','stroke-width':1.5},g);g.style.cursor='pointer';g.addEventListener('pointerup',e=>{e.preventDefault();e.stopPropagation();moveToken(tag);},{passive:false});} }
function renderInlineModeInfo(clockText=''){const headerTimer=$('headerTimer');if(headerTimer){headerTimer.textContent=clockText;headerTimer.classList.toggle('hidden',!clockText||!state||state.mode==='classic');}if(!state)return;for(const p of state.players){const label=$('card-'+p)?.querySelector('.player-name');if(!label)continue;label.textContent='';const name=document.createElement('span');name.textContent=state.names[p];label.appendChild(name);}}
function renderNinjaDice(dice,player,active){const index=state.ninjaDeckIndex[player]||0,deck=state.ninjaDecks[player]||[],hasRolled=active&&!!state.dice,sequence=hasRolled?[state.dice,...deck.slice(index,index+5)]:deck.slice(index,index+6),values=sequence.slice(0,6),currentIndex=active?0:-1;dice.classList.add('ninja-preview');dice.innerHTML='<span class="ninja-sequence">'+values.map((value,i)=>'<span class="ninja-number'+(i===currentIndex?' current':'')+'">'+value+'</span>').join('')+'</span>';dice.setAttribute('aria-label',state.names[player]+' next six moves '+values.join(', '));}
function renderStatus(){const p=currentPlayer();$('modeHud')?.classList.add('hidden');if(state.mode==='supreme')renderSupremeHud();else if(state.mode==='turbo')renderTurboHud();else if(state.mode==='ninja')renderNinjaHud();else renderInlineModeInfo();for(const p2 of ORDER){const card=$(`card-${p2}`),dice=$(`dice-${p2}`);if(!card||!dice)continue;const active=p2===p&&!state.gameOver;card.classList.toggle('active',active);card.style.setProperty('--turn-color',COLORS[p2].name);dice.style.setProperty('--turn-color',COLORS[p2].name);dice.classList.toggle('active',active&&!state.canMove&&!state.rolling&&!state.animating);dice.disabled=!active||state.canMove||state.rolling||state.animating||state.gameOver;const controls=dice.parentElement,showScore=['supreme','turbo','ninja'].includes(state.mode)&&state.players.includes(p2);controls.classList.toggle('scoring-controls',showScore);let score=controls.querySelector('.player-disc-score');if(showScore){if(!score){score=document.createElement('div');score.className='player-disc-score';controls.appendChild(score);}score.textContent=String(state.scores[p2]||0)+' pts';}else if(score)score.remove();if(state.mode==='ninja'&&state.players.includes(p2)){renderNinjaDice(dice,p2,active);dice.disabled=!active||state.canMove||state.rolling||state.animating||state.gameOver;}else{dice.classList.remove('ninja-preview');dice.textContent=(active&&state.dice)?String(state.dice):'?';}}persistGame();}
function rerender(){renderPlayerCards();drawBoard();renderStatus();}
function captureDiceValues(){
 const p=currentPlayer(),values=[];
 for(let dice=1;dice<=6;dice++){
  let canCapture=false;
  for(let i=0;i<4&&!canCapture;i++){
   const tag=`${p}_${i}`,cur=state.tokens[tag];
   let route;
   if(cur===-1){if(dice!==6)continue;route={final:0};}
   else route=calcRoute(p,cur,dice);
   if(!route)continue;
   const cell=state.paths[p][route.final];
   if(SAFE.some(c=>same(c,cell)))continue;
   const owner=blockOwner(cell);
   if(owner!==null&&owner!==p)continue;
   for(const [otherTag,otherPos] of Object.entries(state.tokens)){
    if(otherTag===tag||otherPos<0)continue;
    const op=otherTag.split('_')[0];
    if(op===p||otherPos>=state.paths[op].length)continue;
    if(same(cell,state.paths[op][otherPos])){canCapture=true;break;}
   }
  }
  if(canCapture&&!(state.sixStreak>=2&&dice===6))values.push(dice);
 }
 return values;
}
function shuffledDiceDeck(){const values=[1,2,3,4,5,6];for(let i=values.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[values[i],values[j]]=[values[j],values[i]];}return values;}
function drawTurboDice(player){let index=state.turboDeckIndex[player]||0;if(index>=6){state.turboDecks[player]=shuffledDiceDeck();index=0;}const value=state.turboDecks[player][index];state.turboDeckIndex[player]=index+1;return value;}
function shuffledNinjaDeck(){const values=Array.from({length:30},(_,i)=>i%6+1);for(let i=values.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[values[i],values[j]]=[values[j],values[i]];}return values;}
function drawNinjaMove(player){const index=state.ninjaDeckIndex[player]||0;return index<30?state.ninjaDecks[player][index]:0;}
function consumeNinjaMove(player){state.ninjaDeckIndex[player]=(state.ninjaDeckIndex[player]||0)+1;state.ninjaMoves[player]=(state.ninjaMoves[player]||0)+1;if(state.ninjaMoves[player]>=30)state.ninjaDone.add(player);}
function chooseDiceValue(){
 if(state.mode==='turbo')return drawTurboDice(currentPlayer());
 const captureValues=captureDiceValues();
 // If this player has no token on the board (1–4 tokens may be in the yard),
 // give a fixed 45% chance of rolling six to help launch a token.
 const playerHasTokenOnBoard=Object.keys(state.tokens).some(tag=>
  tag.startsWith(currentPlayer()+'_')&&state.tokens[tag]>=0
 );
 const needsLaunch=!playerHasTokenOnBoard;
 const weights=needsLaunch
  ?[.11,.11,.11,.11,.11,.45]
  :state.sixStreak>=2?[.196,.196,.196,.196,.196,.02]
  :[.14,.14,.14,.14,.14,.30];
 // Preserve the three-consecutive-sixes rule and make the no-token-on-board
 // launch chance exact; capture weighting applies to normal board play.
 if(needsLaunch||!captureValues.length)return weightedDice(weights);
 if(captureValues.length===6)return 1+Math.floor(Math.random()*6);
 if(Math.random()<.30)return captureValues[Math.floor(Math.random()*captureValues.length)];
 const other=weights.map((w,i)=>captureValues.includes(i+1)?0:w);
 return weightedDice(other);
}
function weightedDice(weights){
 const total=weights.reduce((a,b)=>a+b,0);let roll=Math.random()*total;
 for(let i=0;i<weights.length;i++){roll-=weights[i];if(roll<0)return i+1;}
 return 6;
}
function rollDice(p){if(!state||state.gameOver||p!==currentPlayer()||state.canMove||state.rolling||state.animating||state.moveLocked)return;if(state.mode==='ninja'){if(state.ninjaMoves[p]>=30||state.dice)return;state.dice=drawNinjaMove(p);if(!state.dice)return;state.canMove=true;playSound('diceResult');renderTokens();renderStatus();if(!movableTokens().length){playSound('noMove');consumeNinjaMove(p);state.dice=0;state.ninjaPaused=true;setTimeout(()=>{if(state&&!state.gameOver)switchTurn();},450);}return;}if(state.mode==='turbo'&&Date.now()>=state.turboTurnDeadline){turboMissedMove(p);return;}state.rolling=true;playSound('dice');renderStatus();setTimeout(()=>{if(!state||state.gameOver)return;state.rolling=false;state.dice=(state.mode==='supreme')?1+Math.floor(Math.random()*6):chooseDiceValue();playSound('diceResult');state.sixStreak=state.dice===6?state.sixStreak+1:0;if(state.mode!=='turbo'&&state.sixStreak>=3){if(state.mode==='supreme'){state.sixStreak=0;state.dice=0;showModal('Turn Skipped','Three sixes in a row. This turn is skipped.');setTimeout(()=>switchTurn(),450);}else{restoreSnapshot();state.dice=6;renderTokens();renderStatus();showModal('Turn Forfeited','Three sixes in a row! Your whole turn has been cancelled.');setTimeout(()=>switchTurn(),450);}return;}const movable=movableTokens();if(movable.length){state.canMove=true;renderTokens();renderStatus();}else{playSound('noMove');renderStatus();setTimeout(()=>{if(!state||state.gameOver)return;if(state.mode==='turbo'){state.turboMoves[currentPlayer()]=(state.turboMoves[currentPlayer()]||0)+1;if(state.turboMoves[currentPlayer()]>=state.turboMaxMoves)state.turboDone.add(currentPlayer());}state.dice=0;switchTurn();},700);}},140);}
function moveToken(tag){if(!state||state.gameOver||!state.canMove||state.animating||state.moveLocked||!movableTokens().includes(tag)||!tag.startsWith(currentPlayer()+'_'))return;if(state.mode==='turbo')state.turboPaused=true;if(state.mode==='ninja')state.ninjaPaused=true;const p=tag.split('_')[0],cur=state.tokens[tag];let route;if(cur===-1)route={final:0,visited:[0],home:false};else route=calcRoute(p,cur,state.dice);if(!route)return;playSound(cur===-1?'launch':'tap');state.canMove=false;state.animating=true;state.moveLocked=true;renderStatus();const points=route.visited;let i=0;function step(){if(!state||state.gameOver){if(state){state.animating=false;state.moveLocked=false;}return;}if(i<points.length){state.tokens[tag]=points[i];renderTokens();playSound('move');i++;setTimeout(step,85);}else{state.tokens[tag]=route.final;state.animating=false;state.moveLocked=false;if(state.mode==='supreme'||state.mode==='turbo'||state.mode==='ninja'){state.tokenPoints[tag]+=points.length;if(route.home)state.tokenPoints[tag]+=56;state.scores[p]=Object.keys(state.tokenPoints).filter(k=>k.startsWith(p+'_')).reduce((sum,k)=>sum+state.tokenPoints[k],0);}afterMove(tag,route.home);}}step();}
function afterMove(tag,reachedHome){const p=tag.split('_')[0];const pos=state.tokens[tag];let killed=false;if(pos>=0){const cell=state.paths[p][pos];if(SAFE.some(c=>same(c,cell))){playSound('safe');}if(!SAFE.some(c=>same(c,cell))&&blockOwner(cell)!==null&&blockOwner(cell)!==p){/* opposing block is protected */}else if(!SAFE.some(c=>same(c,cell))){for(const [otherTag,otherPos] of Object.entries(state.tokens)){if(otherTag===tag||otherPos<0)continue;const op=otherTag.split('_')[0];if(op===p||otherPos>=state.paths[op].length)continue;if(same(cell,state.paths[op][otherPos])){state.tokens[otherTag]=(state.mode==='supreme'||state.mode==='turbo'||state.mode==='ninja')?0:-1;if(state.mode==='supreme'||state.mode==='turbo'||state.mode==='ninja'){state.tokenPoints[otherTag]=0;state.scores[op]=Object.keys(state.tokenPoints).filter(k=>k.startsWith(op+'_')).reduce((sum,k)=>sum+state.tokenPoints[k],0);}killed=true;state.captured.add(p);playSound('capture');showModal('Token Captured',`${state.names[p]} captured ${state.names[op]}'s token. It returns to the starting area.`);}}}}
if(reachedHome){playSound('home');if(state.mode!=='supreme')showModal('Token Home',`${state.names[p]}'s token has reached home.`);}const finished=state.mode!=='supreme'&&state.mode!=='turbo'&&state.mode!=='ninja'&&[0,1,2,3].every(i=>state.tokens[`${p}_${i}`]===state.paths[p].length-1);if(finished&&!state.finishOrder.includes(p)){state.finishOrder.push(p);const place=state.finishOrder.length;if(place>=Math.max(1,state.players.length-1)){state.gameOver=true;const words=['1st','2nd','3rd','4th'];const lines=['FINAL RESULTS','',...state.finishOrder.map((c,i)=>`${words[i]} Place — ${state.names[c]}${i===0?' (Winner)':''}`),...state.players.filter(c=>!state.finishOrder.includes(c)).map(c=>`Did not finish — ${state.names[c]}`)];playSound('win');stopBackgroundMusic();showModal('GAME OVER',lines.join('\n'));}else showModal('GAME UPDATE',`${state.names[p]} finished in ${place===1?'1st':place===2?'2nd':place===3?'3rd':place+'th'} place.\n\nWell played!`);}
renderTokens();if(state.mode==='turbo'){state.turboMoves[p]=(state.turboMoves[p]||0)+1;if(state.turboMoves[p]>=state.turboMaxMoves)state.turboDone.add(p);}if(state.mode==='ninja')consumeNinjaMove(p);endMove(killed,reachedHome);}
function endMove(killed,homeRun){if(state.gameOver){state.canMove=false;renderStatus();return;}state.canMove=false;if(state.mode==='ninja'){state.dice=0;if(state.ninjaDone.has(currentPlayer())){switchTurn();return;}if(!killed&&!homeRun)switchTurn();else{state.moveLocked=false;startNinjaTurnClock();renderStatus();}return;}if(state.mode==='supreme'||state.mode==='turbo'){if(state.mode==='turbo'&&state.turboDone.has(currentPlayer())){switchTurn();return;}if(state.dice!==6&&!killed&&!homeRun)switchTurn();else{state.moveLocked=false;if(state.mode==='turbo')startTurboTurnClock();if(state.mode==='ninja')startNinjaTurnClock();renderStatus();}return;}if(state.dice!==6&&!killed&&!homeRun)switchTurn();else{state.moveLocked=false;renderStatus();}}
function switchTurn(){if(!state||state.gameOver)return;state.canMove=false;state.rolling=false;state.moveLocked=false;if(state.mode==='ninja'&&state.players.every(p=>state.ninjaDone.has(p))){finishNinjaGame();return;}if(state.mode==='ninja'&&state.players.filter(p=>!state.ninjaDone.has(p)).length===0){finishNinjaGame();return;}if(state.mode==='turbo'&&state.players.filter(p=>!state.eliminated.has(p)).length<=1){finishTurboGame();return;}if(state.mode==='turbo'&&state.players.filter(p=>!state.eliminated.has(p)&&!state.turboDone.has(p)).length===0){finishTurboGame();return;}for(let i=0;i<state.players.length;i++){state.current=(state.current+1)%state.players.length;if(!state.finishOrder.includes(currentPlayer())&&!state.eliminated.has(currentPlayer())&&!(state.mode==='turbo'&&state.turboDone.has(currentPlayer()))&&!(state.mode==='ninja'&&state.ninjaDone.has(currentPlayer())))break;}state.dice=0;saveSnapshot();renderTokens();renderStatus();playSound('turn');if(state.mode==='turbo')startTurboTurnClock();if(state.mode==='ninja')startNinjaTurnClock();}

function startNinjaTimer(){clearInterval(ninjaTimerId);startNinjaTurnClock();ninjaTimerId=setInterval(()=>{if(!state||state.mode!=='ninja'||state.gameOver){clearInterval(ninjaTimerId);ninjaTimerId=null;return;}const now=Date.now(),last=state.ninjaLastTick||now,p=currentPlayer();state.ninjaLastTick=now;if(state.ninjaPaused){renderNinjaHud();return;}if(now>state.ninjaTurnDeadline&&(state.ninjaBank[p]||0)>0){const overdue=Math.max(0,now-Math.max(last,state.ninjaTurnDeadline)),used=Math.min(overdue,state.ninjaBank[p]);state.ninjaBank[p]-=used;state.ninjaTurnDeadline+=used;}if(now>=state.ninjaTurnDeadline&&(state.ninjaBank[p]||0)<=0){ninjaMissedMove(p);return;}renderNinjaHud();},200);}
function startNinjaTurnClock(){if(!state||state.mode!=='ninja'||state.gameOver)return;state.ninjaPaused=false;state.ninjaTurnDeadline=Date.now()+10000;state.ninjaLastTick=Date.now();renderNinjaHud();}
function ninjaMissedMove(player){if(!state||state.mode!=='ninja'||state.gameOver||state.ninjaDone.has(player))return;state.ninjaPaused=true;state.ninjaMisses[player]=(state.ninjaMisses[player]||0)+1;state.canMove=false;state.rolling=false;state.dice=0;consumeNinjaMove(player);showModal('Move Time Up',state.names[player]+' missed this move ('+state.ninjaMisses[player]+' missed). No elimination penalty.');if(state.players.every(p=>state.ninjaDone.has(p))){finishNinjaGame();return;}setTimeout(()=>{if(state&&!state.gameOver)switchTurn();},350);}
function renderNinjaHud(){const timer=$('modeTimer'),scores=$('modeScores');if(!timer||!scores||!state||state.mode!=='ninja')return;const p=currentPlayer(),now=Date.now(),turnLeft=Math.max(0,Math.ceil((state.ninjaTurnDeadline-now)/1000)),bankLeft=Math.max(0,Math.ceil((state.ninjaBank[p]||0)/1000)),idx=state.ninjaDeckIndex[p]||0,preview=state.ninjaDecks[p].slice(idx,Math.min(30,idx+4));timer.textContent='MOVE '+String(turnLeft).padStart(2,'0')+'s · BANK '+String(bankLeft).padStart(2,'0')+'s · NEXT '+preview.join(' · ');renderInlineModeInfo(''+turnLeft+'s');scores.innerHTML='';state.players.forEach(player=>{const item=document.createElement('div');item.className='score-chip';item.style.borderColor=COLORS[player].name;item.textContent=state.names[player]+' · '+(state.scores[player]||0)+' pts · '+Math.max(0,30-state.ninjaMoves[player])+' left';scores.appendChild(item);});}
function finishNinjaGame(){if(!state||state.mode!=='ninja'||state.gameOver)return;state.gameOver=true;clearInterval(ninjaTimerId);ninjaTimerId=null;state.canMove=false;stopBackgroundMusic();const ranked=state.players.slice().sort((a,b)=>(state.scores[b]||0)-(state.scores[a]||0));const high=state.scores[ranked[0]]||0,winners=ranked.filter(p=>(state.scores[p]||0)===high);const lines=['FINAL NINJA SCORES','',...ranked.map((p,i)=>(i+1)+'. '+state.names[p]+' — '+(state.scores[p]||0)+' points'),' ',winners.length>1?'Match tied!':'Winner: '+state.names[ranked[0]]];playSound('win');renderStatus();showModal('NINJA — MATCH COMPLETE',lines.join('\n'));}

function startTurboTimer(){
 clearInterval(turboTimerId);state.turboTurnDeadline=Date.now()+10000;state.turboLastTick=Date.now();
 turboTimerId=setInterval(()=>{if(!state||state.mode!=='turbo'||state.gameOver){clearInterval(turboTimerId);turboTimerId=null;return;}const now=Date.now(),last=state.turboLastTick||now;state.turboLastTick=now;const p=currentPlayer();if(state.turboPaused){renderTurboHud();return;}if(now>state.turboTurnDeadline&&state.turboBank[p]>0){const overdue=Math.max(0,now-Math.max(last,state.turboTurnDeadline));const used=Math.min(overdue,state.turboBank[p]);state.turboBank[p]-=used;state.turboTurnDeadline+=used;}if(now>=state.turboTurnDeadline&&state.turboBank[p]<=0){turboMissedMove(p);return;}renderTurboHud();},200);
 renderTurboHud();
}
function startTurboTurnClock(){if(!state||state.mode!=='turbo'||state.gameOver)return;state.turboPaused=false;state.turboTurnDeadline=Date.now()+10000;state.turboLastTick=Date.now();renderTurboHud();}
function turboMissedMove(player){if(!state||state.mode!=='turbo'||state.gameOver)return;clearInterval(turboTimerId);turboTimerId=null;state.canMove=false;state.rolling=false;state.dice=0;state.turboMisses[player]=(state.turboMisses[player]||0)+1;state.turboMoves[player]=(state.turboMoves[player]||0)+1;const misses=state.turboMisses[player];if(misses>=3){state.eliminated.add(player);showModal('Player Eliminated',state.names[player]+' missed 3 moves and is out of Turbo.');}else showModal('Move Time Up',state.names[player]+' missed the move ('+misses+'/3).');if(state.turboMoves[player]>=state.turboMaxMoves)state.turboDone.add(player);const remainingPlayers=state.players.filter(p=>!state.eliminated.has(p));const active=remainingPlayers.filter(p=>!state.turboDone.has(p));if(remainingPlayers.length<=1||active.length===0){finishTurboGame();return;}setTimeout(()=>{if(state&&!state.gameOver)switchTurn();},350);}
function renderTurboHud(){const timer=$('modeTimer'),scores=$('modeScores');if(!timer||!scores||!state||state.mode!=='turbo')return;const now=Date.now(),p=currentPlayer(),turnLeft=Math.max(0,Math.ceil((state.turboTurnDeadline-now)/1000)),bankLeft=Math.max(0,Math.ceil((state.turboBank[p]||0)/1000));timer.textContent='MOVE '+String(turnLeft).padStart(2,'0')+'s · BANK '+String(bankLeft).padStart(2,'0')+'s';renderInlineModeInfo(turnLeft+'s');scores.innerHTML='';state.players.forEach(player=>{const item=document.createElement('div');item.className='score-chip';item.style.borderColor=COLORS[player].name;item.textContent=state.names[player]+' · '+(state.scores[player]||0)+' · '+Math.max(0,state.turboMaxMoves-state.turboMoves[player])+' left'+(state.eliminated.has(player)?' OUT':state.turboDone.has(player)?' DONE':'');scores.appendChild(item);});}
function finishTurboGame(){if(!state||state.mode!=='turbo'||state.gameOver)return;state.gameOver=true;clearInterval(turboTimerId);turboTimerId=null;state.canMove=false;stopBackgroundMusic();const remaining=state.players.filter(p=>!state.eliminated.has(p));const ranked=(remaining.length?remaining:state.players.slice()).sort((a,b)=>(state.scores[b]||0)-(state.scores[a]||0));const high=state.scores[ranked[0]]||0,winners=ranked.filter(p=>(state.scores[p]||0)===high);const lines=['FINAL TURBO SCORES','',...ranked.map((p,i)=>(i+1)+'. '+state.names[p]+' — '+(state.scores[p]||0)+' points'+(state.eliminated.has(p)?' (eliminated)':'')),'',winners.length>1?'Match tied!':'Winner: '+state.names[ranked[0]]];playSound('win');renderStatus();showModal('Z U P E E  T U R B O',lines.join('\\n'));}

function startSupremeTimer(){
 clearInterval(supremeTimerId);
 const minutes=state.players.length===2?8:10;
 supremeEndsAt=Date.now()+minutes*60*1000;
 supremeTimerId=setInterval(()=>{if(!state||state.mode!=='supreme'||state.gameOver){clearInterval(supremeTimerId);supremeTimerId=null;return;}renderSupremeHud();if(Date.now()>=supremeEndsAt)finishSupremeGame();},250);
 renderSupremeHud();
}
function renderSupremeHud(){
 const timer=$('modeTimer'),scores=$('modeScores');if(!timer||!scores||!state||state.mode!=='supreme')return;
 const left=Math.max(0,supremeEndsAt-Date.now()),seconds=Math.ceil(left/1000);
 timer.textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
 renderInlineModeInfo(timer.textContent);
 scores.innerHTML='';
 state.players.forEach(p=>{const item=document.createElement('div');item.className='score-chip';item.style.borderColor=COLORS[p].name;item.textContent=state.names[p]+' · '+(state.scores[p]||0);scores.appendChild(item);});
}
function finishSupremeGame(){
 if(!state||state.mode!=='supreme'||state.gameOver)return;
 state.gameOver=true;clearInterval(supremeTimerId);supremeTimerId=null;state.canMove=false;stopBackgroundMusic();
 const ranked=state.players.slice().sort((a,b)=>(state.scores[b]||0)-(state.scores[a]||0));
 const high=state.scores[ranked[0]]||0,winners=ranked.filter(p=>(state.scores[p]||0)===high);
 const lines=['FINAL SCORES','',...ranked.map((p,i)=>(i+1)+'. '+state.names[p]+' — '+(state.scores[p]||0)+' points'),'',winners.length>1?'Match tied!':'Winner: '+state.names[ranked[0]]];
 playSound('win');renderStatus();showModal('SUPREME — TIME UP',lines.join('\\n'));
}
function closeModal(){$('modal').classList.add('hidden');$('modalOk').classList.remove('hidden');$('modalCancel').classList.add('hidden');$('modalConfirm').classList.add('hidden');}
function showModal(title,message){$('modalTitle').textContent=title;$('modalMessage').textContent=message;$('modalOk').classList.remove('hidden');$('modalCancel').classList.add('hidden');$('modalConfirm').classList.add('hidden');$('modal').classList.remove('hidden');}
function showConfirm(title,message){$('modalCancel').textContent='CANCEL';$('modalConfirm').textContent='NEW GAME';$('modalTitle').textContent=title;$('modalMessage').textContent=message;$('modalOk').classList.add('hidden');$('modalCancel').classList.remove('hidden');$('modalConfirm').classList.remove('hidden');$('modal').classList.remove('hidden');}
$('modalOk').addEventListener('click',closeModal);
$('modal').addEventListener('click',e=>{if(e.target===$('modal'))closeModal();});

/* Offer to restore an unfinished match after an unexpected app/process exit. */
const pendingSavedGame=readSavedGame();
if(pendingSavedGame){
 resumeRequested=true;
 showConfirm('Resume Previous Game?','A saved '+(MODE_INFO[pendingSavedGame.state.mode]?.label||'')+' match was found. Resume where you left off, or choose Cancel to start from the home page.');
 $('modalCancel').textContent='CANCEL';
 $('modalConfirm').textContent='RESUME GAME';
}
window.addEventListener('pagehide',persistGame);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')persistGame();});
