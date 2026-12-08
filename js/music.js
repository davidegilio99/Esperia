// Esperia — colonna sonora ambient generativa (Web Audio, nessun file audio)
"use strict";
const Music = (() => {
 let ctx = null, master, wet, dry, windGain, windFilt, started = false, vol = .5, timer = null, step = 0;
 const N = n => 440 * Math.pow(2, (n - 69) / 12);           // nota MIDI -> Hz
 // progressione lenta, modale, "spaziale"
 const CHORDS = [[45,52,57,60,64],[41,48,53,57,64],[48,55,60,64,67],[40,47,52,55,62],[38,45,50,53,60],[41,48,55,57,64]];
 const BELL = [69,72,74,76,79,81,84];

 function impulse(sec){ const r=ctx.sampleRate, len=r*sec, b=ctx.createBuffer(2,len,r);
  for(let c=0;c<2;c++){ const d=b.getChannelData(c); for(let i=0;i<len;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6); } return b; }
 function noise(){ const b=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate), d=b.getChannelData(0); let last=0;
  for(let i=0;i<d.length;i++){ last=(last+.02*(Math.random()*2-1))/1.02; d[i]=last*3.5; } return b; }

 function init(){
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -20; comp.ratio.value = 3;
  master.connect(comp).connect(ctx.destination);
  const rev = ctx.createConvolver(); rev.buffer = impulse(5);
  wet = ctx.createGain(); wet.gain.value = .75; dry = ctx.createGain(); dry.gain.value = .35;
  wet.connect(rev).connect(master); dry.connect(master);
  // vento: rumore filtrato, più forte nelle tempeste
  const src = ctx.createBufferSource(); src.buffer = noise(); src.loop = true;
  windFilt = ctx.createBiquadFilter(); windFilt.type='bandpass'; windFilt.frequency.value=400; windFilt.Q.value=.7;
  windGain = ctx.createGain(); windGain.gain.value = .05;
  src.connect(windFilt).connect(windGain).connect(master); src.start();
  started = true; schedule(); timer = setInterval(schedule, 1000);
 }
 function pad(notes, t, dur, dark){
  for(const n of notes){
   const g=ctx.createGain(), f=ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value = dark ? 500 : 900; f.Q.value=.3;
   const l=ctx.createOscillator(), lg=ctx.createGain(); l.frequency.value=.05+Math.random()*.08; lg.gain.value=dark?150:300; l.connect(lg).connect(f.frequency);
   for(const [type,det] of [['sawtooth',-7],['triangle',6]]){ const o=ctx.createOscillator(); o.type=type; o.frequency.value=N(n); o.detune.value=det+Math.random()*4; o.connect(f); o.start(t); o.stop(t+dur+6); }
   g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.045,t+4); g.gain.setValueAtTime(.045,t+dur); g.gain.linearRampToValueAtTime(0,t+dur+5.5);
   f.connect(g); g.connect(wet); g.connect(dry); l.start(t); l.stop(t+dur+6);
  }
  const b=ctx.createOscillator(), bg=ctx.createGain(); b.type='sine'; b.frequency.value=N(notes[0]-12);
  bg.gain.setValueAtTime(0,t); bg.gain.linearRampToValueAtTime(.09,t+5); bg.gain.linearRampToValueAtTime(0,t+dur+5);
  b.connect(bg).connect(dry); bg.connect(wet); b.start(t); b.stop(t+dur+6);
 }
 function bell(n, t){
  const g=ctx.createGain(); g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(.05,t+.02); g.gain.exponentialRampToValueAtTime(.0005,t+5);
  for(const [m,a] of [[1,1],[2.76,.25],[5.4,.08]]){ const o=ctx.createOscillator(), og=ctx.createGain(); o.type='sine'; o.frequency.value=N(n)*m; og.gain.value=a; o.connect(og).connect(g); o.start(t); o.stop(t+5.2); }
  const dl=ctx.createDelay(); dl.delayTime.value=.55; const fb=ctx.createGain(); fb.gain.value=.38;
  g.connect(dl); dl.connect(fb).connect(dl); dl.connect(wet); g.connect(wet); g.connect(dry);
 }
 function schedule(){
  if(!ctx || ctx.state!=='running') return;
  const s = typeof getS==='function' ? getS() : null, now = ctx.currentTime;
  const night = s && typeof sunF==='function' ? sunF() < .1 : false, storm = s ? s.storm.on : false;
  windGain.gain.setTargetAtTime(storm ? .5 : .06, now, 2);
  windFilt.frequency.setTargetAtTime(storm ? 700+Math.random()*500 : 300+Math.random()*200, now, 1.5);
  if(step % 12 === 0) pad(CHORDS[(step/12) % CHORDS.length], now+.1, 10, night || storm);
  if(!storm && Math.random() < (night ? .12 : .22)) bell(BELL[Math.floor(Math.random()*BELL.length)] - (night?12:0), now+Math.random());
  step++;
 }
 function setVolume(v){ vol = v; if(master) master.gain.setTargetAtTime(v*.9, ctx.currentTime, .8); }
 // l'audio parte solo dopo un gesto dell'utente (regola dei browser)
 function unlock(){ if(vol<=0) return; try{ if(!started) init(); if(ctx.state==='suspended') ctx.resume(); setVolume(vol); }catch(e){} }
 addEventListener('pointerdown', unlock); addEventListener('keydown', unlock);
 document.addEventListener('visibilitychange', () => { if(!ctx) return; document.hidden ? ctx.suspend() : (vol>0 && ctx.resume()); });
 return { setVolume: v => { vol=v; if(v>0 && started) unlock(); else if(master) master.gain.setTargetAtTime(0, ctx.currentTime, .3); } };
})();
