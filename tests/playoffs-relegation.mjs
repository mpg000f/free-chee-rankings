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
 const line=americanOdds(n); if(line!=='—') assert.equal(Number(line.replace('−','-'))%10,0);
}
console.log('Relegation bracket checks passed. Current odds:');
console.log(JSON.stringify(schedule.teams.map((t,i)=>({owner:t.owner,risk:result.lastPlace[i]/100,line:americanOdds(result.lastPlace[i])})).sort((a,b)=>b.risk-a.risk),null,2));
const focus=schedule.games.find(g=>schedule.teams[g.a].owner==='Boyle'||schedule.teams[g.b].owner==='Boyle');
assert.ok(focus);
const first=Array(schedule.games.length).fill('');first[focus.id]='first';
const second=[...first];second[focus.id]='second';
assert.notDeepEqual(createModel(schedule).run(first,{includeLeverage:false}).lastPlace,createModel(schedule).run(second,{includeLeverage:false}).lastPlace);
console.log('Week 14 result changes last-place odds.');
// Mixed first-round outcomes must retain paths, rather than reseeding losers.
const fixedPath=[game(15,8,15,80,100),game(15,11,12,100,80),game(15,9,14,80,100),game(15,10,13,100,80),game(16,8,12,80,100),game(16,9,13,100,80),game(17,8,13,80,100)];
assert.equal(createModel({teams,games:[],postseason:fixedPath}).run([], {includeLeverage:false}).lastPlace[8],10000);
console.log('Fixed relegation paths verified for mixed first-round results.');
