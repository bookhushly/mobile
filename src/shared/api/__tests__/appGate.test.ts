import { loadAppGate, useAppGate } from '@/shared/api/appGate';
import { appConfigBody } from '@/shared/lib/appConfig';
import { err, ok } from '@/shared/lib/result';

const config = {
  min_version: { ios: '1.2.0', android: '1.0.0' },
  latest_version: { ios: null, android: null },
  maintenance: { active: true, message: 'Back at 2pm.' },
  store_url: { ios: 'https://apps.apple.com/app/id1', android: null },
};

beforeEach(() => {
  useAppGate.setState({
    minVersion: null,
    storeUrl: null,
    maintenance: null,
    upgradeRequired: false,
    maintenanceSeen: false,
  });
});

it('reads the config without a session and keeps this platform’s values', async () => {
  const request = jest.fn(() => Promise.resolve(ok(appConfigBody.parse(config))));
  await loadAppGate({ request } as never, 'ios');
  expect(request).toHaveBeenCalledWith('/api/app/config', expect.objectContaining({ auth: false }));
  expect(useAppGate.getState()).toMatchObject({
    minVersion: '1.2.0',
    storeUrl: 'https://apps.apple.com/app/id1',
    maintenance: 'Back at 2pm.',
  });
});

it('a failed read changes nothing (the app never blocks on it)', async () => {
  const request = jest.fn(() => Promise.resolve(err({ kind: 'network' })));
  await loadAppGate({ request } as never, 'android');
  expect(useAppGate.getState().minVersion).toBeNull();
});
