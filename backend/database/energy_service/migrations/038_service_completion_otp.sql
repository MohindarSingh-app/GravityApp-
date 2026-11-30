ALTER TABLE otp_verifications
  DROP CONSTRAINT IF EXISTS otp_verifications_purpose_check;

ALTER TABLE otp_verifications
  ADD CONSTRAINT otp_verifications_purpose_check
  CHECK (
    purpose IN ('signup', 'login', 'forgot_password', 'phone_verification', 'email_verification')
    OR purpose ~ '^svc_completion:QS-[0-9]{4}-[0-9]{6}$'
  );
