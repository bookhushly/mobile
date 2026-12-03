import { appGateFrom, appConfigBody } from '@/shared/lib/appConfig';

const body = (over: Record<string, unknown> = {}) =>
  appConfigBody.parse({
    min_version: { ios: '1.2.0', android: '1.1.0' },
    latest_version: { ios: '1.3.0', android: null },
    maintenance: { active: false, message: null },
    store_url: { ios: 'https://apps.apple.com/app/id1', android: null },
    ...over,
  });

describe('appGateFrom (GET /api/app/config)', () => {
  it('takes this platform’s minimum and store link', () => {
    expect(appGateFrom(body(), 'ios')).toEqual({
      minVersion: '1.2.0',
      storeUrl: 'https://apps.apple.com/app/id1',
      maintenance: null,
    });
    expect(appGateFrom(body(), 'android')).toEqual({
      minVersion: '1.1.0',
      storeUrl: null,
      maintenance: null,
    });
  });
  it('a maintenance notice only while it is active, with words even when none were sent', () => {
    expect(
      appGateFrom(
        body({ maintenance: { active: true, message: 'Payments paused until 2pm.' } }),
        'ios',
      ).maintenance,
    ).toBe('Payments paused until 2pm.');
    expect(
      appGateFrom(body({ maintenance: { active: true, message: null } }), 'ios').maintenance,
    ).toBe('Bookhushly is under maintenance. Some things may not work for a while.');
  });
  it('only opens a store page: another host, or not https, is dropped', () => {
    expect(
      appGateFrom(body({ store_url: { ios: 'https://evil.example/app', android: null } }), 'ios')
        .storeUrl,
    ).toBeNull();
  });
  it('never trusts a store link that isn’t https', () => {
    expect(
      appGateFrom(body({ store_url: { ios: 'javascript:alert(1)', android: null } }), 'ios')
        .storeUrl,
    ).toBeNull();
  });
  it('a missing or odd minimum is no minimum (the server’s default is 0.0.0)', () => {
    expect(
      appGateFrom(body({ min_version: { ios: 'soon', android: null } }), 'ios').minVersion,
    ).toBeNull();
  });
});
