const { test } = require('node:test');
const assert = require('node:assert/strict');
const { env } = require('../../../src/config/energy_service/env');
const otpModel = require('../../../src/models/energy_service/otp.model');
const smsService = require('../../../src/services/energy_service/sms.service');
const auditService = require('../../../src/services/energy_service/audit.service');
const otpService = require('../../../src/services/energy_service/otp.service');

test('only returns a development OTP when the development mailbox is enabled', async () => {
  const originalEnv = { nodeEnv: env.nodeEnv, devMailbox: env.devMailbox };
  const originalConsoleInfo = console.info;
  const otpLogs = [];
  const originalMethods = {
    findLatest: otpModel.findLatest,
    countRecentSends: otpModel.countRecentSends,
    invalidateActive: otpModel.invalidateActive,
    create: otpModel.create,
    sendOtp: smsService.sendOtp,
    createAuditLog: auditService.createAuditLog,
  };

  otpModel.findLatest = async () => null;
  otpModel.countRecentSends = async () => 0;
  otpModel.invalidateActive = async () => {};
  otpModel.create = async () => {};
  smsService.sendOtp = async () => {};
  auditService.createAuditLog = async () => {};
  console.info = (...args) => otpLogs.push(args.join(' '));

  try {
    env.nodeEnv = 'development';
    env.devMailbox = true;
    const development = await otpService.sendOtp({
      identifier: 'dev@example.test',
      channel: 'sms',
      purpose: 'login',
    });
    assert.match(development.devOtp, /^\d{6}$/);
    assert.match(otpLogs[0], /^\[DEV OTP\] purpose=login code=\d{6}$/);

    env.devMailbox = false;
    const mailboxDisabled = await otpService.sendOtp({
      identifier: 'dev@example.test',
      channel: 'sms',
      purpose: 'login',
    });
    assert.equal(mailboxDisabled.devOtp, undefined);

    env.nodeEnv = 'test';
    env.devMailbox = true;
    const testEnvironment = await otpService.sendOtp({
      identifier: 'dev@example.test',
      channel: 'sms',
      purpose: 'login',
    });
    assert.equal(testEnvironment.devOtp, undefined);
    assert.equal(otpLogs.length, 1);
  } finally {
    Object.assign(env, originalEnv);
    console.info = originalConsoleInfo;
    Object.assign(otpModel, {
      findLatest: originalMethods.findLatest,
      countRecentSends: originalMethods.countRecentSends,
      invalidateActive: originalMethods.invalidateActive,
      create: originalMethods.create,
    });
    smsService.sendOtp = originalMethods.sendOtp;
    auditService.createAuditLog = originalMethods.createAuditLog;
  }
});
