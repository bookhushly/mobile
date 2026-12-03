import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type Point = { latitude: number; longitude: number };

/**
 * An address as a point on the map, iOS only for now (owner, 2026-12-03): Apple's geocoder needs
 * no key and asks for no permission, while expo-location's Android geocoder needs location
 * permission (blocked in app.json) and an Android map needs a Google key. Listings store no
 * coordinates yet (BACKEND_STATUS §9), so the point can be approximate for a vague address.
 * Null for no match (a real answer, kept); a failed lookup throws, so it is never remembered as
 * "no match" (code review, 2026-12-03).
 */
export async function geocodeAddress(address: string): Promise<Point | null> {
  if (Platform.OS !== 'ios' || address.trim() === '') return null;
  const [first] = await Location.geocodeAsync(address);
  if (first === undefined) return null;
  if (!Number.isFinite(first.latitude) || !Number.isFinite(first.longitude)) return null;
  return { latitude: first.latitude, longitude: first.longitude };
}
