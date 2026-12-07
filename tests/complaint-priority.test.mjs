import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyComplaint, needsUrgentDecision } from '../client/src/complaintPriority.ts';

test('water leaks, utility outages, and immediate hazards are urgent', () => {
  assert.equal(classifyComplaint('Electricity cut off', 'No power in the whole area'), 'urgent');
  assert.equal(classifyComplaint('Electricity cuts off', 'Power supply keeps failing'), 'urgent');
  assert.equal(classifyComplaint('Water leakage', 'Water leakage near library'), 'urgent');
  assert.equal(classifyComplaint('Pipe burst', 'Water is running into the road'), 'urgent');
  assert.equal(classifyComplaint('No water supply', 'No water in the area'), 'urgent');
  assert.equal(classifyComplaint('Live wire', 'A fallen exposed wire is sparking'), 'urgent');
  assert.equal(classifyComplaint('Sewer overflow', 'Sewage overflow is flooding the street'), 'urgent');
  assert.equal(classifyComplaint('Signal outage', 'Traffic signal failure at a junction'), 'urgent');
  assert.equal(classifyComplaint('बिजली कट', 'बिजली नहीं है'), 'urgent');
  assert.equal(classifyComplaint('ನೀರು ಸೋರಿಕೆ', 'ಪೈಪ್ ಒಡೆದಿದೆ'), 'urgent');
});

test('common civic repairs receive the 1–2 day tier', () => {
  assert.equal(classifyComplaint('Street light', 'Not working near the school'), 'high');
  assert.equal(classifyComplaint('Road issue', 'Large pothole near the market'), 'high');
});

test('other civic requests receive the routine tier', () => {
  assert.equal(classifyComplaint('Park bench', 'Please add another bench'), 'routine');
});

test('urgent alerts only persist while a complaint awaits a government decision', () => {
  assert.equal(needsUrgentDecision('SUBMITTED', 'Power outage', 'No electricity in the area'), true);
  assert.equal(needsUrgentDecision('APPROVED', 'Power outage', 'No electricity in the area'), false);
  assert.equal(needsUrgentDecision('REJECTED', 'Power outage', 'No electricity in the area'), false);
});
