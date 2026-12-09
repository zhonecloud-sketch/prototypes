import test from 'node:test';
import assert from 'node:assert/strict';
import {payout,verifyWallet,percentile} from './simulate.mjs';

test('independent payout checker includes zero, losing bets and straight wins',()=>{
  assert.equal(payout({id:'red',amount:25},0),0);
  assert.equal(payout({id:'red',amount:25},1),50);
  assert.equal(payout({id:'even',amount:10},0),0);
  assert.equal(payout({id:'n:0',amount:5},0),180);
  assert.throws(()=>payout({id:'unknown',amount:1},1));
});
test('capacity audit catches duplicate payouts, missing wagers and wallet errors',()=>{
  const bets=[{id:'red',amount:25,group:'a'}],record={roundId:1,roomId:1,number:1,bets,stake:25,returned:50,net:25};
  const player={balance:10025,profile:{game:{wager:{roundId:1,settled:true}}}};
  assert.deepEqual(verifyWallet(player,[record],[{roundId:1,requestId:'a'}]),[]);
  assert.ok(verifyWallet(player,[record,record],[]).some(x=>x.includes('Duplicate')));
  assert.ok(verifyWallet({...player,balance:10000},[record],[]).some(x=>x.includes('Wallet')));
  assert.ok(verifyWallet(player,[record],[{roundId:1,requestId:'lost'}]).some(x=>x.includes('missing')));
  assert.ok(verifyWallet(player,[{...record,returned:100}],[]).some(x=>x.includes('Incorrect')));
  assert.equal(percentile([1,2,3,4,100],.95),100);
});
