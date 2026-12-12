// Use the audio clock for picture and sound as soon as sound is unlocked.
export class Sound {
  constructor() {
    this.enabled=false;
    this.stems=['music','effects','voice'].map(name=>({name,on:true}));
    this.cues=[];
    fetch('media/cues.json').then(r=>r.json()).then(c=>this.cues=c).catch(()=>{});
  }
  clock() {
    return this.enabled?this.context.currentTime:performance.now()/1000;
  }
  async unlock() {
    this.context ??= new AudioContext({sampleRate:24000});
    const c=this.context;
    await c.resume();
    this.ready ??= Promise.all(this.stems.map(async s=>{
      s.gain=c.createGain();
      s.gain.connect(c.destination);
      try {
        const file=await fetch('media/'+s.name+'.mp3');
        if(file.ok) s.data=await c.decodeAudioData(await file.arrayBuffer());
      } catch { s.data=null; }
    }));
    await this.ready;
    if(this.stems.every(s=>!s.data)) throw Error('Sound unavailable');
  }
  stop() {
    for(const s of this.stems) {
      s.node?.stop();
      s.node?.disconnect();
      s.node=null;
    }
  }
  levels() {
    for(const s of this.stems) if(s.gain) s.gain.gain.value=s.on?.82:0;
  }
  sync(time,run) {
    this.stop();
    if(!run||!this.enabled||!this.context) return;
    this.levels();
    const now=this.context.currentTime;
    for(const s of this.stems) {
      if(!s.data) continue;
      s.node=this.context.createBufferSource();
      s.node.buffer=s.data;
      s.node.loop=true;
      s.node.loopEnd=72;
      s.node.connect(s.gain);
      s.node.start(now,time);
    }
  }
  turn(back) {
    const c=this.context;
    if(!this.enabled||!c||!this.stems[1].on||c.state!=='running') return;
    const osc=c.createOscillator(), gain=c.createGain(), t=c.currentTime;
    osc.frequency.setValueAtTime(back?720:355,t);
    osc.frequency.exponentialRampToValueAtTime(back?355:720,t+.21);
    gain.gain.setValueAtTime(0,t);
    gain.gain.linearRampToValueAtTime(.035,t+.039);
    gain.gain.exponentialRampToValueAtTime(.0001,t+.26);
    osc.connect(gain).connect(c.destination);
    osc.start(); osc.stop(t+.28);
    osc.onended=()=>gain.disconnect();
  }
}
