import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkGloveWear } from '../assets/baseball/glove-wear.mjs';

const catchPose = {
  throwingHand: 'right', gloveHand: 'left',
  wrist: [0,0,0], middleKnuckle: [0,8,0], thumb: [-4,5,0], pinky: [3,11,0],
  cuff: [0,1,0], tip: [0,23,0], thumbStall: [-9,10,0],
  palmNormal: [0,0,1], pocketNormal: [0,0,1], backNormal: [0,0,-1],
  incomingVelocity: [0,-2,-10],
};
test('checks left and right catches and a fingers-down scoop', () => {
  assert.equal(checkGloveWear(catchPose).ok, true);
  const leftThrow = { ...catchPose, throwingHand: 'left', gloveHand: 'right',
    thumb: [4,5,0], pinky: [-3,11,0], thumbStall: [9,10,0] };
  assert.equal(checkGloveWear(leftThrow).ok, true);
  const scoop = Object.fromEntries(Object.entries(catchPose).map(([k,v]) =>
    [k, Array.isArray(v) ? [-v[0],-v[1],v[2]] : v]));
  assert.equal(checkGloveWear(scoop).ok, true);
});
test('a mirrored pair, shifted wrist and backward catch are independent errors', () => {
  const inspect = changes => checkGloveWear({ ...catchPose, ...changes }).issues;
  assert.deepEqual(inspect({ thumbStall:[9,10,0], thumb:[4,5,0], pinky:[-3,11,0] }),
    ['reversed thumb stall','reversed hand']);
  assert.deepEqual(inspect({ throwingHand:'left' }), ['throwing hand covered']);
  assert.deepEqual(inspect({ cuff:[0,4,0] }), ['wrist outside cuff center']);
  assert.deepEqual(inspect({ incomingVelocity:[0,-2,10] }), ['ball meets back or edge']);
  assert.deepEqual(inspect({ palmNormal:[0,0,-1] }), ['palm faces away from pocket']);
  assert.throws(() => inspect({ pocketNormal:[0,0,0] }), /zero vector/);
  assert.throws(() => inspect({ thumb:undefined }), /thumb/);
});
