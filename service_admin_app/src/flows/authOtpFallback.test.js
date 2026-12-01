import { getMockForPath } from '../api/mockData';

describe('OTP API offline fallback', () => {
  it('does not fake successful OTP send or verification when the backend is unreachable', () => {
    expect(getMockForPath('/api/auth/send-otp')).toBeNull();
    expect(getMockForPath('/api/auth/verify-otp')).toBeNull();
  });
});
