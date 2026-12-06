const test = require('node:test');
const assert = require('node:assert/strict');

const { db } = require('../../db/energy_provider');
const UserModel = require('../../models/energy_provider/UserModel');
const OtpModel = require('../../models/energy_provider/OtpModel');
const RegistrationModel = require('../../models/energy_provider/RegistrationModel');
const { AuditLogModel } = require('../../models/energy_provider/MarketplaceModels');
const jwt = require('../../utils/energy_provider/jwt');

const originalJwt = {
  signAccessToken: jwt.signAccessToken,
  signRefreshToken: jwt.signRefreshToken,
};
jwt.signAccessToken = () => 'test-access-token';
jwt.signRefreshToken = () => 'test-refresh-token';
const AuthService = require('./authService');
Object.assign(jwt, originalJwt);

test('login continues to a pending application when no partner role is approved', async () => {
  const originals = {
    query: db.query,
    findLatestForMobile: OtpModel.findLatestForMobile,
    consume: OtpModel.consume,
    findByMobile: UserModel.findByMobile,
    findRoleAccounts: UserModel.findRoleAccounts,
    findByMobileRegistrations: RegistrationModel.findByMobile,
    findUnsubmittedByMobile: RegistrationModel.findUnsubmittedByMobile,
    findLatestByUser: RegistrationModel.findLatestByUser,
    createAudit: AuditLogModel.create,
  };
  const user = {
    id: 21,
    mobile: '9000000015',
    email: 'partner@example.com',
    role: 'service_partner',
    status: 'pending',
    account_group_id: 21,
  };
  const accounts = [
    { ...user, status: 'pending' },
    { ...user, id: 22, role: 'repairing_partner', status: 'pending' },
  ];
  const application = {
    id: 43,
    user_id: 21,
    partner_role: 'service_partner',
    status: 'draft',
  };

  try {
    db.query = async () => accounts;
    OtpModel.findLatestForMobile = async () => ({
      id: 9,
      purpose: 'login',
      consumed_at: null,
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      attempts: 0,
      code: '482910',
    });
    OtpModel.consume = async () => {};
    UserModel.findByMobile = async () => user;
    UserModel.findRoleAccounts = async () => accounts;
    RegistrationModel.findByMobile = async () => [application];
    RegistrationModel.findUnsubmittedByMobile = async () => application;
    RegistrationModel.findLatestByUser = async () => application;
    AuditLogModel.create = async () => {};

    const result = await AuthService.verifyOtp({
      mobile: user.mobile,
      otp: '482910',
      purpose: 'login',
    });

    assert.equal(result.requiresRoleSelection, undefined);
    assert.equal(result.requiresRegistration, true);
    assert.equal(result.registrationId, application.id);
    assert.equal(result.token, 'test-access-token');
    assert.equal(result.user.role, user.role);
  } finally {
    db.query = originals.query;
    OtpModel.findLatestForMobile = originals.findLatestForMobile;
    OtpModel.consume = originals.consume;
    UserModel.findByMobile = originals.findByMobile;
    UserModel.findRoleAccounts = originals.findRoleAccounts;
    RegistrationModel.findByMobile = originals.findByMobileRegistrations;
    RegistrationModel.findUnsubmittedByMobile = originals.findUnsubmittedByMobile;
    RegistrationModel.findLatestByUser = originals.findLatestByUser;
    AuditLogModel.create = originals.createAudit;
  }
});
