import * as Location from 'expo-location';
import { Platform } from 'react-native';

export type Point = { latitude: number; longitude: number };

// Nigeria with a small margin. Every listing is in Nigeria, so a match outside it is the geocoder
// guessing (or 0,0): the map would open on the wrong place or on empty sea, without the pin in view.
const NIGERIA = { south: 4, north: 14, west: 2.5, east: 15 } as const;

function inNigeria(p: Point): boolean {
  return (
    p.latitude >= NIGERIA.south &&
    p.latitude <= NIGERIA.north &&
    p.longitude >= NIGERIA.west &&
    p.longitude <= NIGERIA.east
  );
}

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
  const point = { latitude: first.latitude, longitude: first.longitude };
  // A wrong place is worse than no map: the address row and "Open in Maps" show instead.
  return inNigeria(point) ? point : null;
}
