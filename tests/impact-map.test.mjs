import { test } from 'node:test';
import assert from 'node:assert/strict';
import { points, roads, routeDirectionArrows, shortestRoute } from '../client/src/roadGraph.ts';

test('recommended route arrows keep left on two-way roads in both directions',()=>{
  const eastbound=routeDirectionArrows(['west','center'],['r1'])[0];
  const westbound=routeDirectionArrows(['center','west'],['r1'])[0];
  assert.ok(eastbound&&westbound);
  assert.equal(eastbound.y,193);
  assert.equal(westbound.y,207);
  const southbound=routeDirectionArrows(['center','south'],['r6'])[0];
  assert.ok(southbound);
  assert.equal(southbound.x,597);
});

test('Dijkstra avoids a closed Main Road and produces a valid alternate route', () => {
  const normal=shortestRoute('home','hospital',new Set());
  const alternate=shortestRoute('home','hospital',new Set(['r2']));
  assert.ok(normal);
  assert.ok(alternate);
  assert.ok(alternate.distanceKm>0);
  assert.ok(!alternate.edges.includes('r2'));
});

test('a real community map closure changes routing and reopening restores the baseline', () => {
  const baseline=shortestRoute('home','hall',new Set());
  const closed=shortestRoute('home','hall',new Set(['r2']));
  const reopened=shortestRoute('home','hall',new Set());
  assert.ok(baseline&&closed&&reopened);
  assert.ok(baseline.edges.includes('r2'));
  assert.ok(!closed.edges.includes('r2'));
  assert.ok(closed.distanceKm>baseline.distanceKm);
  assert.deepEqual(reopened,baseline);
});

test('the supplied neighborhood landmarks and road ids are represented in the graph', () => {
  for(const id of ['home','student1','student2','school','hospital','hall','park','library','deadend']) assert.ok(points.some(point=>point.id===id),id);
  for(const id of ['r1','r2','r3','r4','r5','r6','r7','r8','r9','r10','r11','r12','r13','r14']) assert.ok(roads.some(road=>road.id===id),id);
  assert.ok(roads.every(road=>road.path.startsWith('M ')));
});

test('dead-end access reports no route when its only connection closes', () => {
  assert.equal(shortestRoute('deadend','center',new Set(['r14'])),null);
});

test('partially restricted edges remain available with increased travel time', () => {
  const ordinary=shortestRoute('west','center',new Set());
  const restricted=shortestRoute('west','center',new Set(),new Set(['r1']));
  assert.ok(ordinary&&restricted);
  assert.ok(restricted.minutes>=ordinary.minutes);
});

