// The virtual cinema's rules, run in a page by ExtrasTests.cs after rules.js: walking, seats, darts. Gives the names of those that fail.
() => {
const R = CinemaRules, failed = []; const ok = (name, good, got = '') => { if (!good) failed.push(name + ' ' + got); };
const go=(p,x,z,s,o={})=>{for(let i=0;i<s*60;i++)R.walk(p,{x,z,...o},1/60);return p},at=p=>[p.x,p.y,p.z].map(n=>n.toFixed(2)).join();
ok('all start places are free',R.SPAWNS.every(s=>R.clear(s,s.y)&&Math.abs(R.ground(s)-s.y)<.01));
let p=R.person(R.SPAWNS[0]);go(p,0,0,1);ok('stands still',at(p)=='0.00,2.70,14.00',at(p));
go(p,0,-1,6);ok('the back wall stops you',p.z>10.6&&p.z<11,at(p));
p=R.person({x:7.3,y:2.7,z:13});go(p,0,-1,9,{run:true});ok('down the steps to the front',p.z< -11.5&&p.y<1&&p.y>=0,at(p));
go(p,0,1,12);ok('and back up to the lobby',p.y==2.7&&p.z>20,at(p));
p=R.person({x:0,y:2.7,z:17.5});go(p,1,0,5);ok('through to the arena',p.x>13&&p.x<19.1,at(p));
p=R.person({x:17,y:2.7,z:19});go(p,1,0,2.2);ok('up onto the deck',Math.abs(p.y-4.2)<.01,at(p));
p=R.person({x:15,y:2.7,z:19});let hi=0;for(let i=0;i<90;i++){R.walk(p,{x:0,z:0,jump:i==0},1/60);hi=Math.max(hi,p.y)}ok('a jump comes down again',hi>3.4&&hi<3.8&&p.y==2.7&&p.ground,hi+' '+at(p));
p=R.person({x:0,y:0,z:-5});go(p,0,1,4);ok('a row of seats stops you',p.z<-3.1,at(p));
p=R.person(R.beside(40));ok('room in front of every seat',R.seats.every((s,i)=>R.clear(R.beside(i),s.y)));
p=R.person({...R.beside(30)});go(p,1,0,4);ok('along a row to the aisle',p.x>7,at(p));
ok('seat in reach',R.seatNear(R.beside(30),[])==30&&R.seatNear(R.beside(30),[30])!=30&&R.seatNear({x:0,y:2.7,z:14},[])==-1);
let worst=0;for(let n=0;n<40;n++){p=R.person(R.SPAWNS[n%9]);let a=n;for(let i=0;i<1500;i++){if(i%40==0)a+=Math.sin(n*7+i)*2;R.walk(p,{x:Math.cos(a),z:Math.sin(a),run:n%2,jump:i%50==0},1/60);if(!R.clear(p,p.y)||p.y<-.01)worst++}}ok('wandering never ends inside something',worst==0,worst);
const shoot=(from,way,people)=>{const d=R.dart(from,way,'me');for(let i=0;i<200;i++){const h=R.fly(d,1/60,people);if(h)return{...h,d}}};
ok('a dart hits a person',shoot({x:14,y:4.2,z:19},{x:1,y:0,z:0},[{id:'b',x:17,y:2.7,z:19}]).person=='b');
ok('not through a wall',shoot({x:0,y:4.2,z:12},{x:0,y:0,z:-1},[{id:'b',x:0,y:2.7,z:8}]).wall);
ok('nor someone who sits',shoot({x:14,y:4.2,z:19},{x:1,y:0,z:0},[{id:'b',x:17,y:2.7,z:19,safe:true}]).wall);
ok('not its owner',shoot({x:14,y:4.2,z:19},{x:1,y:0,z:0},[{id:'me',x:14,y:2.7,z:19}]).wall);
const s={x:1.234,y:2.7,z:-3,yaw:1.5,pitch:-.2,flags:3,seat:5};ok('there and back',JSON.stringify(R.unpack(R.pack(s)))==JSON.stringify({...s,x:1.23}));
ok('nonsense is refused',[null,{},[1],[1,2,3,4,5,6,NaN],[1,2,3,'4',5,6,7],[1e9,0,0,0,0,0,0]].every(x=>R.unpack(x)===null)&&R.unpack([0,0,0,0,0,255,9999]).seat==-1);
// doors, lights and the popcorn machine
const shut = [false, false, false], wide = [true, true, true]; R.doors(shut); p = R.person({ x: 0, y: 2.7, z: 17.5 }); go(p, 1, 0, 5); ok('a shut door stops you', p.x < 12, at(p)); ok('and a dart', shoot({ x: 9, y: 4.2, z: 17.5 }, { x: 1, y: 0, z: 0 }, [{ id: 'b', x: 15, y: 2.7, z: 17.5 }]).wall);
R.doors(wide); go(p, 1, 0, 4); ok('an open one does not', p.x > 13, at(p)); p = R.person({ x: 12.2, y: 2.7, z: 17.5 }); R.doors(shut, p); ok('nobody is caught in a door', R.clear(p, p.y)); go(p, -1, 0, 1); R.doors(shut, p); ok('and it shuts behind them', !R.clear({ x: 12.2, y: 2.7, z: 17.5 }, 2.7)); R.doors(wide);
ok('a door is in reach from both sides', R.DOORS.every((d, n) => [-1, 1].every(s => { const long = d.along === 'x', q = { x: long ? d.x : d.x + s * 1.2, y: 2.7, z: long ? d.z + s * 1.2 : d.z }, yaw = Math.atan2(q.x - d.x, q.z - d.z); return R.doorNear(q, yaw) === n && R.doorNear(q, yaw + Math.PI) === -1; })));
ok('every switch can be walked up to and used', R.SWITCHES.every((s, n) => { const q = { x: s.x + Math.sin(s.turn) * 1.2, y: 2.7, z: s.z + Math.cos(s.turn) * 1.2 }, d = { x: -Math.sin(s.turn), y: 0, z: -Math.cos(s.turn) }, h = R.panelAt({ ...q, y: s.y }, d); return R.clear(q, 2.7) && h && h.n === n && Math.abs(h.u - .5) < .01 && Math.abs(h.v - .5) < .01 && R.roomOf(q) === s.room && !R.panelAt({ ...q, y: s.y }, { x: -d.x, y: 0, z: -d.z }); }), R.SWITCHES.map((s, n) => n + ':' + R.clear({ x: s.x + Math.sin(s.turn) * 1.2, z: s.z + Math.cos(s.turn) * 1.2 }, 2.7)).join());
{ const s = R.SWITCHES[0], r = R.panelAt({ x: s.x - .12, y: s.y + .2, z: s.z - 1 }, { x: 0, y: 0, z: 1 }); ok('left and right as seen', r && r.u > .7 && r.v < .2, JSON.stringify(r)); }
ok('doors and lights are kept tidy', JSON.stringify(R.tidy({ rev: 3, doors: [true, 1, 'x', true], light: { hall: 7, lobby: -2, arena: 'x' } })) === '{"rev":3,"doors":[true,false,false,true],"light":{"hall":1,"lobby":0,"arena":1}}' && [null, 5, {}, { doors: 4, light: 2 }].every(x => R.tidy(x).light.hall === null && R.tidy(x).rev === 0));
p = R.person({ x: -1.9, y: 2.7, z: 17 }); go(p, 0, 1, 3); ok('popcorn is in reach over the counter', R.cornNear(p, Math.PI) && !R.cornNear(p, 0), at(p));
// the curtains, the way behind the counter, the queue and the machines
for (const side of [-1, 1]) { p = R.person({ x: side * 7.3, y: 0, z: -9 }); go(p, 0, -1, 4, { run: true }); ok('the curtains beside the screen stop you', p.z > -12.95 && p.z < -11.5, at(p)); p = R.person({ x: side * 7.2, y: 0, z: -12.5 }); go(p, 0, -1, 2); ok('also from close by', p.z > -12.95, at(p)); }
R.doors([true, true, true, false]); p = R.person({ x: 5.5, y: 2.7, z: 23.2 }); go(p, -1, 0, 3); ok('the gate at the counter stops you', p.x > 3.4, at(p)); R.doors([true, true, true, true]); go(p, -1, 0, 1.2); ok('and lets you in when open', p.x < 2.6 && p.y === 2.7, at(p)); ok('popcorn is in reach from behind too', R.cornNear({ x: -1.9, y: 2.7, z: 22.3 }, 0) && !R.cornNear({ x: -1.9, y: 2.7, z: 22.3 }, Math.PI));
for (const x of [-5.5, 5.5]) { p = R.person({ x, y: 2.7, z: 24.6 }); R.doors([true, true, true, false]); go(p, -Math.sign(x), 0, 3); ok('no way in along the wall', Math.abs(p.x) > 3.4, at(p)); }
p = R.person({ x: 2.7, y: 2.7, z: 17.9 }); go(p, 0, 1, 3); ok('the queue leads to the counter', p.z > 20.4 && Math.abs(p.x - 2.7) < .05, at(p)); go(p, 1, 0, 1); ok('and its rope keeps you in', p.x < 3.3, at(p));
ok('every machine can be walked up to', R.ARCADES.every((z, n) => { const q = R.person({ x: -9, y: 2.7, z: z + .45 }); go(q, -1, 0, 1); return R.arcadeNear(q, Math.PI / 2) === n && R.arcadeNear(q, -Math.PI / 2) === -1; }));
// the games: played badly or well, each one starts, counts and ends
{ let s = 7; const rand = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 3; n++) { const m = CinemaGames.machine(n, 2, rand); m.step(1); ok(CinemaGames.NAMES[n] + ' waits', m.state === 'wait' && m.step(1) === null); m.press('fire'); ok('starts', m.state === 'play' && m.score === 0); if (n === 1) m.press('right'); for (let i = 0; i < 9000 && m.state === 'play'; i++) m.step(1 / 60); ok('ends when nobody plays', m.state === 'over'); m.press('fire'); ok('not again at once', m.state === 'over'); m.step(1); m.press('fire'); ok('but after a moment', m.state === 'play' && m.best >= 2); m.leave(); ok('leaving stops it', m.state === 'wait'); }
  const m = CinemaGames.machine(0, 0, rand); m.step(1); m.press('fire'); for (let i = 0; i < 3000 && m.score < 3 && m.state === 'play'; i++) { const [x, y] = m.game.body[0], [a, b] = m.game.food; const w = m.game.way[0], to = b > y ? 'down' : b < y ? 'up' : y > 6 ? 'up' : 'down'; m.press(a > x && w >= 0 ? 'right' : a < x && w <= 0 ? 'left' : to); m.step(1 / 60); } ok('the snake grows', m.score >= 3 && m.game.body.length === 3 + m.score && m.best === m.score, m.score); }
// what others see of a game, and what is refused
for (let n = 0; n < 3; n++) { let s = 5 + n; const rand = () => (s = s * 16807 % 2147483647) / 2147483647, m = CinemaGames.machine(n, 0, rand), v = CinemaGames.machine(n, 0, rand); m.step(1); m.press('fire'); m.press('fire'); for (let i = 0; i < 50; i++) m.step(1 / 60); const sent = JSON.stringify(m.save()); ok(CinemaGames.NAMES[n] + ' is seen by others', v.watch(JSON.parse(sent)) && v.watched && v.state === 'wait' && sent.length < 1500, sent.length);
  const c = document.createElement('canvas').getContext('2d'), d = document.createElement('canvas').getContext('2d'); for (const [g, x] of [[m, c], [v, d]]) { x.canvas.width = 320; x.canvas.height = 240; (g === v ? v : m).draw(x, t => t, false, 'Sam'); } const px = x => x.getImageData(0, 60, 320, 180).data, a = px(c), b = px(d); let off = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 60) off++; ok('and looks the same', off < 400, off); for (let i = 0; i < 30; i++) v.glide(1 / 60); v.unwatch(); ok('and goes again', !v.watched);
  const good = JSON.parse(sent); ok('nonsense is not shown', [null, 5, {}, { ...good, st: 'x' }, { ...good, sc: -1 }, { ...good, sc: '<b>' }, { ...good, g: null }, { ...good, g: [] }, { ...good, g: good.g.map(() => 1e9) }, { ...good, g: good.g.map(() => 'zz') }, { ...good, g: good.g.map(() => [[NaN]]) }].every(x => v.watch(x) === false) && !v.watched); }
const eye = { x: 0, y: 2, z: 0 }, to = (x, y, z) => { const d = { x: x - eye.x, y: y - eye.y, z: z - eye.z }, l = Math.hypot(d.x, d.y, d.z); return { x: d.x / l, y: d.y / l, z: d.z / l }; }, B = R.BAR;
let q = R.pointed(eye, to(B.x, B.y, B.z)); ok('looking at the middle of the controls', q && Math.abs(q.u - .5) < 1e-6 && Math.abs(q.v - .5) < 1e-6);
ok('beside them is not on them', !R.pointed(eye, to(B.x + B.w * .6, B.y, B.z)) && !!R.pointed(eye, to(B.x + B.w * .6, B.y, B.z), .15)); ok('nor looking away, nor from the lobby', !R.pointed(eye, to(0, 2, 5)) && !R.pointed({ x: 0, y: 4, z: 14 }, { x: 0, y: 0, z: -1 }));
ok('every target can be hit from the arena', R.TARGETS.every((t, i) => { const from = { x: 24, y: 5.8, z: 19 }, l = Math.hypot(t.x - from.x, t.y - from.y, t.z - from.z); for (let up = 0; up < .3; up += .01) { const d = R.dart(from, { x: (t.x - from.x) / l, y: (t.y - from.y) / l + up, z: (t.z - from.z) / l }, 'me'); for (let n = 0; n < 200; n++) if (R.fly(d, 1 / 60, [])) break; if (R.struck(d, i)) return true; } return false; }));
return failed;
}
