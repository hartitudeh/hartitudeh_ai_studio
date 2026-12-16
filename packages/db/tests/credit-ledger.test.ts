import test from 'node:test';
import assert from 'node:assert/strict';
import { CreditLedgerService } from '../src/credit-ledger.ts';

test('CreditLedgerService exposes atomic reservation, settlement, refund, and grant methods', () => {
  assert.equal(typeof CreditLedgerService.reserveCredits, 'function');
  assert.equal(typeof CreditLedgerService.settleReservedCredits, 'function');
  assert.equal(typeof CreditLedgerService.refundReservedCredits, 'function');
  assert.equal(typeof CreditLedgerService.grantCredits, 'function');
});

test('CreditLedgerService exposes isUnlimitedAdmin check for unlimited admin accounts', () => {
  assert.equal(typeof CreditLedgerService.isUnlimitedAdmin, 'function');
});
