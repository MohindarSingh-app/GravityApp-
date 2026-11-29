const AppError = require('../../utils/energy_service/AppError');
const { can } = require('../../services/energy_service/rbac.service');

function requireRole(...roles) {
  return function roleGuard(req, _res, next) {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return next(new AppError('You do not have access to this area.', 403, 'FORBIDDEN'));
    }
    return next();
  };
}

function requireAccess(action) {
  return function accessGuard(req, _res, next) {
    if (!req.auth || !can(req.auth.role, action)) {
      return next(new AppError('You do not have access to this area.', 403, 'FORBIDDEN'));
    }
    const companyManagementActions = new Set([
      'profile.read',
      'profile.update',
      'companies.create',
      'companies.read',
      'companies.update',
      'companies.status',
    ]);
    if (
      !companyManagementActions.has(action)
      && (!req.auth.companyId || req.auth.companyApprovalStatus !== 'approved')
    ) {
      const status = req.auth.companyApprovalStatus;
      const reason = req.auth.companyApprovalReason;
      const message = status === 'suspended'
        ? 'Company access is suspended.'
        : status === 'rejected'
          ? 'Company registration was rejected.'
          : status === 'needs_information'
            ? 'Additional company information is required.'
            : 'Company approval is pending.';
      return next(new AppError(
        reason ? `${message} ${reason}` : message,
        403,
        'COMPANY_NOT_APPROVED',
      ));
    }
    return next();
  };
}

function requireVerifiedEmail(req, _res, next) {
  if (!req.auth || !req.auth.emailVerified) {
    return next(new AppError('Verify your email before continuing.', 403, 'EMAIL_NOT_VERIFIED'));
  }
  return next();
}

module.exports = { requireRole, requireAccess, requireVerifiedEmail };
