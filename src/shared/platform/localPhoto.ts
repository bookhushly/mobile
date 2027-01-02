import { File } from 'expo-file-system';

/**
 * A photo on this phone as a multipart part. Expo's `fetch` (the global one) sends a part by its
 * `bytes()`; React Native's old `{ uri, name, type }` makes it throw before anything is sent.
 */
export function localPhoto(uri: string): Blob {
  const part = {
    name: 'photo.jpg',
    type: 'image/jpeg',
    bytes: () => new File(uri).bytes(),
  };
  return part as unknown as Blob;
}
