(() => {
  const W = 390, H = 610, TAU = Math.PI * 2;
  const canvas = document.querySelector('#game'), ctx = canvas.getContext('2d');
  const $ = (s) => document.querySelector(s);
  const manifest = [
    { name: 'Cryo canister', color: '#9ce6df', x: 115, y: 205, phase: 'drift' },
    { name: 'Survey crate', color: '#f1bd73', x: 300, y: 320, phase: 'drift' },
    { name: 'Med pod', color: '#d2a3e7', x: 175, y: 115, phase: 'drift' }
  ];
  const rocks = [
    {x:54,y:143,r:15,spin:.24,a:.7}, {x:333,y:210,r:20,spin:-.13,a:1.7},
    {x:72,y:409,r:12,spin:.19,a:2.1}, {x:315,y:470,r:16,spin:-.17,a:.3}
  ];
  const stars = Array.from({length:94},(_,i)=>({x:(i*73.37+17)%W,y:(i*139.11+31)%H,r:(i%7===0?1.25:.55+(i%3)*.18),a:.12+(i%5)*.09,tw:i*.27}));
  const keys = new Set(), pointers = new Map();
  let soundOn=true,audio=null,mode='ready',ship, pods, elapsed=0, remaining=240, fuel=100,hull=100, tether=null,toastTimer=0,last=performance.now(),debris=[], shake=0,quiet=0,collisionCooldown=0;

  function reset(){
    mode='ready'; elapsed=0; remaining=240; fuel=100; hull=100; tether=null; debris=[]; shake=0;collisionCooldown=0;quiet=0;
    ship={x:195,y:530,vx:0,vy:0,angle:-Math.PI/2,spin:0};
    pods=manifest.map(p=>({...p,vx:(p.x%3-1)*5,vy:Math.sin(p.x)*4,phase:'drift'}));
    $('#clock').textContent='04:00'; $('#fuel-label').textContent='100%';$('#fuel-meter').style.width='100%';
    $('#hull-label').textContent='100%';$('#hull-meter').style.width='100%';$('#tether-label').textContent='STOWED';
    $('#tether-control-label').textContent='HOOK';$('#launch-overlay').classList.remove('hidden');$('#result-overlay').classList.add('hidden');
    $('#manifest-count').textContent='00 / 03'; makeManifest();setLog("Flight computer ready. Select LAUNCH when you're set.");draw(0);
  }
  function makeManifest(){ $('#manifest-list').innerHTML=manifest.map((p,i)=>`<div class="manifest-row ${pods?.[i]?.phase==='recovered'?'recovered':''}"><span class="manifest-dot"></span><span class="manifest-id">0${i+1}</span><span class="manifest-name">${p.name}</span><span class="manifest-state">${pods?.[i]?.phase==='recovered'?'HOME':'LOST'}</span></div>`).join(''); }
  function setLog(s){$('#log-text').textContent=s;}
  function toast(s){const e=$('#toast');e.textContent=s;e.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.remove('show'),1700);}
  function audioCue(freq=520,dur=.065,type='sine',vol=.035){if(!soundOn)return;try{audio ||= new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=freq;g.gain.value=vol;g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+dur);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+dur);}catch{}}
  function launch(){if(mode!=='ready')return;mode='playing';$('#launch-overlay').classList.add('hidden');setLog('Burn north to leave the dock. Tap E near a pod to hook it.');toast('FLIGHT COMPUTER ONLINE');audioCue(680,.16,'triangle');}
  function finish(won,reason){if(mode!=='playing')return;mode=won?'won':'lost';keys.clear();pointers.clear();document.querySelectorAll('.pressed').forEach(e=>e.classList.remove('pressed'));$('#result-overlay').classList.remove('hidden');$('#result-kicker').textContent=won?'MISSION COMPLETE':'MISSION ABORTED';$('#result-title').textContent=won?'All accounted for.':reason;$('#result-copy').textContent=won?'Three pods returned safely to Docking Bay 04.':'The salvage window has closed. Reset and fly again.';$('#result-stats').innerHTML=`<div><strong>${formatTime(elapsed)}</strong>FLIGHT TIME</div><div><strong>${Math.round(fuel)}%</strong>FUEL LEFT</div><div><strong>${Math.round(hull)}%</strong>HULL</div>`;setLog(won?'All cargo secure. Welcome back, pilot.':'Flight recorder saved. A fresh launch is ready.');audioCue(won?740:175,.4,'sine',.045);}
  function formatTime(t){const sec=Math.max(0,Math.floor(t));return `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;}
  function attach(){if(mode!=='playing')return;if(tether!==null){const p=pods[tether];if(p&&p.phase==='towed'){p.phase='drift';p.vx=ship.vx+Math.cos(ship.angle)*13;p.vy=ship.vy+Math.sin(ship.angle)*13;}tether=null;$('#tether-label').textContent='STOWED';$('#tether-control-label').textContent='HOOK';toast('TETHER RELEASED');audioCue(280,.06,'triangle');return;}
    let best=-1,dist=118;pods.forEach((p,i)=>{if(p.phase!=='drift')return;const d=Math.hypot(p.x-ship.x,p.y-ship.y);if(d<dist){best=i;dist=d;}});
    if(best<0){toast('NO POD IN RANGE');audioCue(190,.08,'square',.02);setLog('No cargo in tether range. Get within 118 m and try again.');return;}
    tether=best;pods[best].phase='towed';$('#tether-label').textContent='LINKED 0'+(best+1);$('#tether-control-label').textContent='RELEASE';toast('CARGO LINKED · 0'+(best+1));setLog(`${pods[best].name} secured. Keep your speed low near the green dock.`);audioCue(850,.1,'triangle');}
  function throttle(){return keys.has('ArrowUp')||keys.has('KeyW')||pointers.has('thrust');}
  function braking(){return keys.has('ShiftLeft')||keys.has('ShiftRight')||keys.has('KeyX')||pointers.has('brake');}
  function update(dt){
    if(mode!=='playing')return;elapsed+=dt;remaining-=dt;collisionCooldown=Math.max(0,collisionCooldown-dt);if(remaining<=0){remaining=0;finish(false,'Recovery window expired.');return;}
    const turn=(keys.has('ArrowLeft')||keys.has('KeyA')||pointers.has('left')? -1:0)+(keys.has('ArrowRight')||keys.has('KeyD')||pointers.has('right')?1:0);
    ship.angle+=turn*2.65*dt;
    const burning=throttle()&&fuel>0,brake=braking()&&fuel>0;
    if(burning){const a=ship.angle;ship.vx+=Math.cos(a)*112*dt;ship.vy+=Math.sin(a)*112*dt;fuel-=1.8*dt;}
    if(brake){const speed=Math.hypot(ship.vx,ship.vy),cut=Math.min(speed,98*dt);if(speed>0){ship.vx-=ship.vx/speed*cut;ship.vy-=ship.vy/speed*cut;}fuel-=1.3*dt;}
    const speed=Math.hypot(ship.vx,ship.vy),speedLimit=tether!==null&&pods[tether]?.phase==='towed'?92:125;if(speed>speedLimit){ship.vx*=speedLimit/speed;ship.vy*=speedLimit/speed;}
    ship.x+=ship.vx*dt;ship.y+=ship.vy*dt;
    const dock={x:195,y:530,r:37};
    if(ship.x<19){ship.x=19;ship.vx=Math.abs(ship.vx)*.45;collide();} if(ship.x>371){ship.x=371;ship.vx=-Math.abs(ship.vx)*.45;collide();}
    if(ship.y<25){ship.y=25;ship.vy=Math.abs(ship.vy)*.45;collide();} if(ship.y>589){ship.y=589;ship.vy=-Math.abs(ship.vy)*.45;collide();}
    const carrying=tether!==null&&pods[tether]?.phase==='towed';
    rocks.forEach(r=>{r.a+=r.spin*dt;const dx=ship.x-r.x,dy=ship.y-r.y,d=Math.hypot(dx,dy);if(d<r.r+8){const nx=dx/(d||1),ny=dy/(d||1);ship.x=r.x+nx*(r.r+9);ship.y=r.y+ny*(r.r+9);const inward=ship.vx*nx+ship.vy*ny;if(inward<0){ship.vx-=1.5*inward*nx;ship.vy-=1.5*inward*ny;}ship.vx*=.68;ship.vy*=.68;if(Math.hypot(ship.vx,ship.vy)>32)collide();}});
    pods.forEach((p,i)=>{
      if(p.phase==='recovered')return;
      if(p.phase==='towed'&&tether===i){const dx=p.x-ship.x,dy=p.y-ship.y,d=Math.hypot(dx,dy)||1;const leash=Math.min(88,Math.max(47,d));const force=(d-leash)*12; p.vx-=dx/d*force*dt;p.vy-=dy/d*force*dt;p.vx+=ship.vx*.24*dt;p.vy+=ship.vy*.24*dt;p.vx*=Math.pow(.984,dt*60);p.vy*=Math.pow(.984,dt*60);p.x+=p.vx*dt;p.y+=p.vy*dt;if(d>120){p.phase='drift';tether=null;$('#tether-label').textContent='STOWED';$('#tether-control-label').textContent='HOOK';toast('TETHER LIMIT EXCEEDED');}}
      else {p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=Math.pow(.999,dt*60);p.vy*=Math.pow(.999,dt*60);}
      p.x=Math.max(20,Math.min(370,p.x));p.y=Math.max(25,Math.min(590,p.y));
      const dDock=Math.hypot(p.x-dock.x,p.y-dock.y),s=Math.hypot(ship.vx,ship.vy);
      if(carrying&&tether===i&&dDock<48&&Math.hypot(ship.x-dock.x,ship.y-dock.y)<82&&s<58){p.phase='recovered';tether=null;$('#tether-label').textContent='STOWED';$('#tether-control-label').textContent='HOOK';const count=pods.filter(x=>x.phase==='recovered').length;$('#manifest-count').textContent=`0${count} / 03`;makeManifest();toast('POD 0'+(i+1)+' RECOVERED');setLog(`${p.name} delivered. ${3-count} pod${3-count===1?'':'s'} remaining. Keep an eye on the clock.`);audioCue(970,.22,'sine');if(count===3){finish(true,'');}}
    });
    if(fuel<=0){fuel=0;if(Math.hypot(ship.vx,ship.vy)<6&&Math.hypot(ship.x-dock.x,ship.y-dock.y)>55)quiet+=dt;else quiet=0;if(quiet>5){finish(false,'Fuel depleted in open orbit.');}}
    if(hull<=0)finish(false,'Hull integrity lost.');
    $('#clock').textContent=formatTime(remaining);$('#fuel-label').textContent=`${Math.round(fuel)}%`;$('#fuel-meter').style.width=`${fuel}%`;
    $('#hull-label').textContent=`${Math.round(hull)}%`;$('#hull-meter').style.width=`${hull}%`;
    document.querySelectorAll('#tether-meter i').forEach((e,i)=>e.classList.toggle('on',carrying&&i<4));
    if(burning||brake)elapsed+=0;
  }
  function collide(){if(collisionCooldown>0)return;collisionCooldown=1.1;hull=Math.max(0,hull-18);shake=7;audioCue(110,.1,'sawtooth',.04);toast('HULL IMPACT · WATCH YOUR LINE');setLog('Impact registered. Rocks and the edge of the sector will damage your hull.');}
  function draw(dt){ctx.clearRect(0,0,W,H);ctx.save();if(shake>0){ctx.translate((Math.random()-.5)*shake,(Math.random()-.5)*shake);shake=Math.max(0,shake-dt*30);}
    const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,'#0a1820');bg.addColorStop(.6,'#09151d');bg.addColorStop(1,'#0c1a21');ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    stars.forEach(s=>{ctx.globalAlpha=s.a*(.8+.2*Math.sin(elapsed*1.6+s.tw));ctx.fillStyle='#d7e8d4';ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,TAU);ctx.fill();});ctx.globalAlpha=1;
    ctx.strokeStyle='#27404a';ctx.lineWidth=.55;ctx.setLineDash([2,8]);ctx.beginPath();ctx.ellipse(192,296,144,221,-.13,0,TAU);ctx.stroke();ctx.setLineDash([]);
    for(let i=0;i<3;i++){ctx.strokeStyle=`rgba(190,233,128,${.23-i*.055})`;ctx.lineWidth=1;ctx.beginPath();ctx.arc(195,530,36+i*10,0,TAU);ctx.stroke();}
    ctx.fillStyle='#c4f27b';ctx.shadowColor='#c4f27b';ctx.shadowBlur=13;ctx.beginPath();ctx.arc(195,530,3,0,TAU);ctx.fill();ctx.shadowBlur=0;ctx.fillStyle='#b5c29e';ctx.font='8px monospace';ctx.fillText('DOCK / SAFE ZONE',221,534);
    rocks.forEach(r=>drawRock(r));pods.forEach((p,i)=>drawPod(p,i));drawShip(throttle()&&fuel>0,braking()&&fuel>0);
    if(mode==='playing'){const p=pods.find(p=>p.phase==='drift');if(p){const d=Math.hypot(p.x-ship.x,p.y-ship.y);if(d>130){ctx.save();ctx.translate(ship.x,ship.y);ctx.rotate(Math.atan2(p.y-ship.y,p.x-ship.x)-ship.angle);ctx.fillStyle='#8fa59c';ctx.font='10px monospace';ctx.fillText('›',22,-15);ctx.restore();}}}
    ctx.restore();
  }
  function drawRock(r){ctx.save();ctx.translate(r.x,r.y);ctx.rotate(r.a);ctx.fillStyle='#25343a';ctx.strokeStyle='#69746f';ctx.lineWidth=1;ctx.beginPath();for(let i=0;i<9;i++){const a=i*TAU/9,rr=r.r*(.78+(i%3)*.1);const x=Math.cos(a)*rr,y=Math.sin(a)*rr;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.closePath();ctx.fill();ctx.stroke();ctx.strokeStyle='#52605d';ctx.beginPath();ctx.moveTo(-r.r*.2,-r.r*.3);ctx.lineTo(r.r*.27,r.r*.05);ctx.lineTo(r.r*.08,r.r*.37);ctx.stroke();ctx.restore();}
  function drawPod(p,i){if(p.phase==='recovered')return;const color=p.color;ctx.save();if(p.phase==='towed'&&tether===i){ctx.strokeStyle='#c4f27b';ctx.lineWidth=1;ctx.setLineDash([3,4]);ctx.beginPath();ctx.moveTo(ship.x,ship.y);ctx.lineTo(p.x,p.y);ctx.stroke();ctx.setLineDash([]);}
    ctx.translate(p.x,p.y);ctx.rotate(Math.sin(elapsed*.4+i)*.16);ctx.shadowColor=color;ctx.shadowBlur=p.phase==='towed'?14:7;ctx.fillStyle='#17252b';ctx.strokeStyle=color;ctx.lineWidth=1.4;ctx.beginPath();ctx.roundRect(-12,-9,24,18,4);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle=color;ctx.globalAlpha=.32;ctx.beginPath();ctx.roundRect(-7,-5,14,10,2);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle=color;ctx.fillRect(-2,-12,4,3);ctx.fillRect(-2,9,4,3);ctx.font='7px monospace';ctx.textAlign='center';ctx.fillText('0'+(i+1),0,2.5);ctx.restore();}
  function drawShip(flame,brake){ctx.save();ctx.translate(ship.x,ship.y);ctx.rotate(ship.angle);if(flame){ctx.fillStyle=Math.random()>.5?'#edb763':'#f2845d';ctx.shadowColor='#f4a95b';ctx.shadowBlur=9;ctx.beginPath();ctx.moveTo(-9,0);ctx.lineTo(-19,-3.5-Math.random()*4);ctx.lineTo(-16,0);ctx.lineTo(-19,3.5+Math.random()*4);ctx.closePath();ctx.fill();ctx.shadowBlur=0;}
    ctx.fillStyle='#d4e4d2';ctx.strokeStyle='#f2f5e9';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(14,0);ctx.lineTo(-8,-8);ctx.lineTo(-5,0);ctx.lineTo(-8,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#122832';ctx.beginPath();ctx.ellipse(3,0,5,3.3,0,0,TAU);ctx.fill();ctx.strokeStyle='#80c8c4';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-5,-5);ctx.lineTo(-10,-10);ctx.moveTo(-5,5);ctx.lineTo(-10,10);ctx.stroke();if(brake){ctx.strokeStyle='#7ac6c2';ctx.globalAlpha=.65;ctx.beginPath();ctx.moveTo(-3,-9);ctx.lineTo(-9,-14);ctx.moveTo(-3,9);ctx.lineTo(-9,14);ctx.stroke();}ctx.restore();}
  function frame(now){const dt=Math.min(.035,(now-last)/1000);last=now;update(dt);draw(dt);requestAnimationFrame(frame);}
  document.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','ShiftLeft','ShiftRight'].includes(e.key)||e.code.startsWith('Arrow'))e.preventDefault();if(e.repeat)return;keys.add(e.code);if(e.code==='KeyE')attach();if((e.code==='Enter'||e.code==='Space')&&mode==='ready'){if(e.code==='Space'){keys.delete(e.code);return;}launch();}});
  document.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();pointers.clear();document.querySelectorAll('.pressed').forEach(e=>e.classList.remove('pressed'));});
  document.querySelectorAll('[data-control]').forEach(b=>{const name=b.dataset.control;b.addEventListener('pointerdown',e=>{e.preventDefault();if(mode!=='playing')return;b.setPointerCapture?.(e.pointerId);pointers.set(name,e.pointerId);b.classList.add('pressed');});const end=e=>{if(pointers.get(name)===e.pointerId)pointers.delete(name);b.classList.remove('pressed');};b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end);});
  $('#tether-control').addEventListener('click',attach);$('#launch').addEventListener('click',launch);$('#restart').addEventListener('click',reset);$('#play-again').addEventListener('click',reset);
  $('#sound-toggle').addEventListener('click',()=>{soundOn=!soundOn;$('#sound-toggle .sound-state').textContent=soundOn?'ON':'OFF';if(soundOn)audioCue(620,.08);});
  document.addEventListener('visibilitychange',()=>{last=performance.now();keys.clear();pointers.clear();});
  reset();requestAnimationFrame(frame);
})();
