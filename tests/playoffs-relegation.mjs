import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source = await readFile(new URL('../site/js/playoffs.js', import.meta.url), 'utf8');
const { seasonFromSchedule, createModel, americanOdds } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
const snapshot = JSON.parse(await readFile(new URL('../yahoo_data/playoff_snapshot.json', import.meta.url)));
const schedule = seasonFromSchedule(snapshot);
const result = createModel(schedule).run([], { includeLeverage: false });
assert.equal(result.lastPlace.reduce((a,b)=>a+b), 10000);
assert.equal(result.titles.reduce((a,b)=>a+b), 10000);
assert.equal(result.qualifying.reduce((a,b)=>a+b), 80000);
for (let id=0;id<16;id++) assert.ok(result.lastPlace[id] <= 10000-result.qualifying[id]);
// A settled regular season and three recorded losses must override projections.
const teams = Array.from({length:16}, (_,id)=>({owner:`Team${id}`,name:`Team${id}`,scores:[10000],points:10000,wins:16-id,losses:id,ties:0}));
const game=(week,a,b,p1,p2)=>({week,o1:teams[a].owner,o2:teams[b].owner,p1,p2});
const postseason=[game(15,8,15,100,80),game(15,9,14,100,80),game(15,10,13,100,80),game(15,11,12,100,80),game(16,12,15,100,80),game(16,13,14,100,80),game(17,14,15,100,80)];
const settled=createModel({teams,games:[],postseason}).run([], {includeLeverage:false});
assert.equal(settled.lastPlace[15],10000);
assert.equal(settled.lastPlace.slice(0,15).reduce((a,b)=>a+b),0);
// Exact ties let the higher seed escape relegation.
for (const g of postseason) g.p2=g.p1;
assert.equal(createModel({teams,games:[],postseason}).run([], {includeLeverage:false}).lastPlace[15],10000);
for (const n of result.lastPlace) {
 const line=americanOdds(n); if(line!=='—') assert.equal(Math.abs(Number(line.replace('−','-')))%10,0);
}
console.log('Relegation bracket checks passed. Current odds:');
console.log(JSON.stringify(schedule.teams.map((t,i)=>({owner:t.owner,risk:result.lastPlace[i]/100,line:americanOdds(result.lastPlace[i])})).sort((a,b)=>b.risk-a.risk),null,2));
// Keep a real Week 14 fixture even after the live snapshot settles.
const pendingSnapshot = structuredClone(snapshot);
const week14 = pendingSnapshot.games.filter(g => g.week === 14);
pendingSnapshot.games = pendingSnapshot.games.filter(g => g.week !== 14);
pendingSnapshot.upcoming = week14.map(({p1, p2, ...g}) => g);
const pending = seasonFromSchedule(pendingSnapshot);
const focus=pending.games.find(g=>pending.teams[g.a].owner==='Boyle'||pending.teams[g.b].owner==='Boyle');
assert.ok(focus);
const first=Array(pending.games.length).fill('');first[focus.id]='first';
const second=[...first];second[focus.id]='second';
assert.notDeepEqual(createModel(pending).run(first,{includeLeverage:false}).lastPlace,createModel(pending).run(second,{includeLeverage:false}).lastPlace);
console.log('Week 14 result changes last-place odds.');
// Mixed first-round outcomes must reseed the remaining losers.
const reseededPath=[game(15,8,15,80,100),game(15,11,12,100,80),game(15,9,14,80,100),game(15,10,13,100,80),game(16,8,13,80,100),game(16,9,12,100,80),game(17,8,12,80,100)];
assert.equal(createModel({teams,games:[],postseason:reseededPath}).run([], {includeLeverage:false}).lastPlace[8],10000);
console.log('Relegation reseeding verified for mixed first-round results.');

// Matchup win counts partition every meeting; each round has 4, 2, 1 games.
for (const bracket of ['championship', 'relegation']) {
  for (const [round, count] of [4, 2, 1].entries()) {
    const rows=result.matchups.filter(m=>m.bracket===bracket && m.week===15+round);
    assert.equal(rows.reduce((sum,m)=>sum+m.meetings,0), count*10000);
    for (const m of rows) assert.equal(m.winsA+m.winsB,m.meetings);
  }
}
const baseline=createModel(schedule).run([], {includeLeverage:false,includeMatchups:false});
assert.deepEqual(result.titles,baseline.titles);
assert.deepEqual(result.lastPlace,baseline.lastPlace);
// Lower-seed upsets: both brackets must reseed by original seed.
const opening=[game(15,0,7,80,100),game(15,3,4,100,80),game(15,1,6,100,80),game(15,2,5,100,80)];
const reseeded=createModel({teams,games:[],postseason:opening}).run([], {includeLeverage:false});
const semis=reseeded.matchups.filter(m=>m.bracket==='championship'&&m.week===16);
assert.deepEqual(semis.map(m=>[m.a,m.b]).sort(),[[1,7],[2,3]]);
const fixed=createModel({teams,games:[],postseason:reseededPath}).run([], {includeLeverage:false});
assert.deepEqual(fixed.matchups.filter(m=>m.bracket==='relegation'&&m.week===16).map(m=>[m.a,m.b]).sort(),[[8,13],[9,12]]);
assert.equal(fixed.matchups.find(m=>m.bracket==='relegation'&&m.week===17).winsB,10000);
console.log('Matchup odds and reseeding in both brackets verified.');

// Weeks 15 and 16 are settled, so each bracket is down to its final pairing.
assert.equal(schedule.postseason.filter(g=>g.week===15&&Number.isFinite(g.p1)&&Number.isFinite(g.p2)).length,8);
assert.equal(schedule.postseason.filter(g=>g.week===16&&Number.isFinite(g.p1)&&Number.isFinite(g.p2)).length,6);
const activeTitles=new Set(['TJ','Kevin']);
const activeRelegation=new Set(['Justin','Chris']);
for (const [i,t] of schedule.teams.entries()) {
  if (!activeTitles.has(t.owner)) assert.equal(result.titles[i],0);
  if (!activeRelegation.has(t.owner)) assert.equal(result.lastPlace[i],0);
}
const pairsFor=(bracket,week)=>result.matchups.filter(m=>m.bracket===bracket&&m.week===week).map(m=>[schedule.teams[m.a].owner,schedule.teams[m.b].owner].sort().join(':')).sort();
assert.deepEqual(pairsFor('championship',16),['Gallo:TJ','Kevin:TK']);
assert.deepEqual(pairsFor('relegation',16),['Chris:Joey','Justin:Mitch']);
// The championship and the relegation final are both decided pairings now.
assert.deepEqual(pairsFor('championship',17),['Kevin:TJ']);
assert.deepEqual(pairsFor('relegation',17),['Chris:Justin']);
for (const bracket of ['championship','relegation'])
  assert.equal(result.matchups.find(m=>m.bracket===bracket&&m.week===17).meetings,10000);
console.log('Weeks 15-16 settled; championship and relegation finals verified.');
