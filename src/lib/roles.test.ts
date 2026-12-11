import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveUserRole } from './roles';

test('super_admin role takes precedence over organizer membership', () => {
  assert.equal(resolveUserRole('super_admin', true), 'super_admin');
});

test('admin role takes precedence over organizer membership', () => {
  assert.equal(resolveUserRole('admin', true), 'admin');
});

test('active privileged membership resolves to organizer', () => {
  assert.equal(resolveUserRole('customer', true), 'organizer');
});

test('a customer without membership remains a customer', () => {
  assert.equal(resolveUserRole('customer', false), 'customer');
  assert.equal(resolveUserRole(null, false), 'customer');
});
