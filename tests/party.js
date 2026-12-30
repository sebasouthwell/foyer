// Watch together's rules, run in a page by PartyTests.cs after link.js and sync.js. Gives the names of those that fail.
async () => {
const L = partyLink, Y = partySync, T = L.test, failed = []; const ok = (name, good, got = '') => { if (!good) failed.push(name + ' ' + got); };
for(const [k,pub,a,m,sig] of [['0000000000000000000000000000000000000000000000000000000000000003','F9308A019258C31049344F85F89D5229B531C845836F99B08601F113BCE036F9','0000000000000000000000000000000000000000000000000000000000000000','0000000000000000000000000000000000000000000000000000000000000000','E907831F80848D1069A5371B402410364BDF1C5F8307B0084C55F1CE2DCA821525F66A4A85EA8B71E482A74F382D2CE5EBEEE8FDB2172F477DF4900D310536C0'],
['B7E151628AED2A6ABF7158809CF4F3C762E7160F38B4DA56A784D9045190CFEF','DFF1D77F2A671C5F36183726DB2341BE58FEAE1DA2DECED843240F7B502BA659','0000000000000000000000000000000000000000000000000000000000000001','243F6A8885A308D313198A2E03707344A4093822299F31D0082EFA98EC4E6C89','6896BD60EEAE296DB48A229FF71DFE071BDE413E6D43F917DC8DCF8C78DE33418906D11AC976ABCCB20B091292BFF4EA897EFCB639EA871CFA95F6DE339E4B0A']]){
 ok('public key',T.hex(T.b32(T.times(T.num(T.bytes(k)))[0]))==pub.toLowerCase());ok('signature',(await T.sign(T.bytes(k),T.bytes(m),T.bytes(a)))==sig.toLowerCase())}
const code=L.newCode();ok('code '+code,L.tidy(code.toLowerCase().replaceAll('-',' '))==code);ok('bad code refused',L.tidy('hello')==null&&L.tidy('0000-0000-0000')==null);
const r=await T.open(code),r2=await T.open(L.newCode());const x=await r.lock({a:1});ok('locked and unlocked',(await r.unlock(x)).a==1);ok('another code cannot read it',await r2.unlock(x)==null&&r.room!=r2.room);
const F=()=>{const f=Y.follower();f.reset(0);return f},P=(playing,position,o={})=>({playing,position,duration:3000,rate:1,...o});
let f=F(),s={playing:true,pos:100,t:0};ok('in step: nothing',!f.step(P(true,105),s,5000,true).command);let o=f.step(P(true,120),s,6000,false);ok('far off: seek',o.command?.[0]=='seekTo'&&Math.abs(o.command[1]-106.5)<.01,JSON.stringify(o));ok('not twice at once',!f.step(P(true,121),s,7000,false).command);
f=F();f.step(P(true,105),s,5000,true);o=f.step(P(false,105.5),s,6000,true);ok('own pause is asked for',o.asks?.playing===false&&!o.command);ok('and not undone meanwhile',!f.step(P(false,105.5),s,7000,true).command);o=f.step(P(false,105.5),s,9500,true);ok('undone if the host says no',o.command?.[0]=='play',JSON.stringify(o));
f=F();f.step(P(true,105),s,5000,false);o=f.step(P(false,105.5),s,6000,false);ok('pause not allowed: goes on',o.command?.[0]=='play'&&!o.asks);
f=F();f.step(P(true,105),s,5000,true);o=f.step(P(true,300),s,6000,true);ok('own jump is asked for',o.asks?.to==300);
f=F();ok('advert waits',f.step(P(true,5,{note:'Ad 1'}),s,5000,true).state=='wait');ok('nothing open is away',f.step(null,s,5000,true).state=='away');
f=F();for(let i=0;i<5;i++)o=f.step(P(true,105),s,5000+i*1000,true);ok('stuck waits',o.state=='wait',JSON.stringify(o));
f=F();let n=0;for(let i=5;i<65;i++)if(f.step(P(false,105),{...s,pos:105,t:i*1000},i*1000,false).command)n++;ok('a press that does nothing is not repeated without end ('+n+')',n<=6);
f=F();for(let i=5;i<25;i++)f.step(P(false,105),{...s,pos:105,t:i*1000},i*1000,false);f.step(P(true,105),{...s,pos:105,t:25000},25000,false);ok('a new pause is followed at once',f.step(P(true,106),{playing:false,pos:106,t:26000},26000,true).command?.[0]=='pause');
f=F();{let pos=0,until=0,jumps=0,t=0;for(;t<40;t++){const now=5000+t*1000;if(now>=until&&until){}const r=f.step(P(true,pos),{playing:true,pos:100+t,t:now},now,false);if(r.command?.[0]=='seekTo'){jumps++;pos=r.command[1];until=now+3000}pos+=now<until?0:1}ok('a player that takes 3 seconds to jump ends up close',Math.abs(pos-(100+t))<=1.4&&jumps<=4,`${pos-(100+t)} after ${jumps}`)}
let l=Y.leader();o=l.step(P(true,10),1000,[],true);ok('host says where it is',o.say?.playing);ok('but not every second',!l.step(P(true,11),2000,[],true).say);o=l.step(P(false,11.5),2500,[],true);ok('a pause at once',o.say&&!o.say.playing);
l=Y.leader();l.step(P(true,10),1000,[],true);o=l.step(P(true,11),2000,['Sam'],true);ok('waits for Sam',o.command?.[0]=='pause'&&!o.say.playing);l.step(P(false,11),3000,['Sam'],true);o=l.step(P(false,11),5000,[],true);ok('goes on after',o.command?.[0]=='play');
l=Y.leader();l.step(P(true,10),1000,['Sam'],true);l.step(P(false,10),2000,['Sam'],true);l.step(P(true,10),4000,['Sam'],true);ok('host can go on anyway',!l.step(P(true,11),5000,['Sam'],true).command);
l=Y.leader();ok('waiting can be off',!l.step(P(true,10),1000,['Sam'],false).command);
return failed;
}
