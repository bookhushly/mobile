import { convertFormDataAsync } from 'expo/src/winter/fetch/convertFormData';

import { localPhoto } from '@/shared/platform/localPhoto';

jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(from: string) {
      this.uri = from;
    }
    bytes() {
      return Promise.resolve(new TextEncoder().encode(`bytes of ${this.uri}`));
    }
  },
}));

// Expo's own converter, which the global fetch runs on a phone: what it can't convert is never sent.
const convert = (part: unknown) =>
  convertFormDataAsync({ entries: () => [['file', part]] } as unknown as FormData, 'B');

it('a photo goes out with its name, type and bytes', async () => {
  const { body } = await convert(localPhoto('file:///p.jpg'));
  const sent = new TextDecoder().decode(body);
  expect(sent).toContain('name="file"; filename="photo.jpg"');
  expect(sent).toContain('content-type: image/jpeg');
  expect(sent).toContain('bytes of file:///p.jpg');
});

it('React Native’s { uri } part is refused, which is why it isn’t used', async () => {
  await expect(
    convert({ uri: 'file:///p.jpg', name: 'p.jpg', type: 'image/jpeg' }),
  ).rejects.toThrow(/Unsupported/);
});
