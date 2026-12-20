/**
 * Location for Nearby discussion — privacy-first, no new native dependency.
 *
 * The app already ships react-native-permissions, so we can request the OS
 * location permission, but there is no geolocation library in the project
 * and adding one needs a native rebuild Syed must do in his RN CLI project.
 * Until then (and as a permanent fallback), the user picks an approximate
 * area: public city centres, coarsened to ~1 km before leaving the device.
 * Exact coordinates are never shown for anyone; the backend returns only
 * rounded distance_km. See docs/discuss_backend_contract.md §Privacy.
 */
import { Platform } from 'react-native';
import type { CoarseLocation } from '../types/discuss';
import { coarsenCoordinate } from './discuss';

export interface AreaPreset {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

/** Public city-centre coordinates (approximate areas, not user locations). */
export const AREA_PRESETS: readonly AreaPreset[] = [
  { id: 'rawalpindi', label: 'Rawalpindi', lat: 33.6, lng: 73.04 },
  { id: 'islamabad', label: 'Islamabad', lat: 33.73, lng: 73.09 },
  { id: 'lahore', label: 'Lahore', lat: 31.55, lng: 74.34 },
  { id: 'karachi', label: 'Karachi', lat: 24.86, lng: 67.0 },
  { id: 'faisalabad', label: 'Faisalabad', lat: 31.45, lng: 73.14 },
  { id: 'peshawar', label: 'Peshawar', lat: 34.01, lng: 71.58 },
  { id: 'multan', label: 'Multan', lat: 30.16, lng: 71.52 },
  { id: 'quetta', label: 'Quetta', lat: 30.18, lng: 66.98 },
] as const;

export function locationFromPreset(preset: AreaPreset): CoarseLocation {
  return {
    lat: coarsenCoordinate(preset.lat),
    lng: coarsenCoordinate(preset.lng),
    areaLabel: preset.label,
    source: 'manual-area',
  };
}

export type LocationPermissionState =
  | 'granted'
  | 'denied'
  | 'blocked'
  | 'unavailable'
  | 'unknown';

/**
 * Request OS location permission. Called ONLY when the user opens the
 * Nearby tab / taps "Use my location" — never at app start.
 * Note: permission alone does not give coordinates without a geolocation
 * library; the UI explains this and offers the area picker either way.
 */
export async function requestLocationPermission(): Promise<LocationPermissionState> {
  try {
    const { request, PERMISSIONS, RESULTS } = await import('react-native-permissions');
    const permission =
      Platform.OS === 'ios'
        ? PERMISSIONS.IOS.LOCATION_WHEN_IN_USE
        : PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION;
    const result = await request(permission);
    switch (result) {
      case RESULTS.GRANTED:
      case RESULTS.LIMITED:
        return 'granted';
      case RESULTS.BLOCKED:
        return 'blocked';
      case RESULTS.UNAVAILABLE:
        return 'unavailable';
      default:
        return 'denied';
    }
  } catch {
    return 'unknown';
  }
}

export async function checkLocationPermission(): Promise<LocationPermissionState> {
  try {
    const { check, PERMISSIONS, RESULTS } = await import('react-native-permissions');
    const permission =
      Platform.OS === 'ios'
        ? PERMISSIONS.IOS.LOCATION_WHEN_IN_USE
        : PERMISSIONS.ANDROID.ACCESS_COARSE_LOCATION;
    const result = await check(permission);
    switch (result) {
      case RESULTS.GRANTED:
      case RESULTS.LIMITED:
        return 'granted';
      case RESULTS.BLOCKED:
        return 'blocked';
      case RESULTS.UNAVAILABLE:
        return 'unavailable';
      default:
        return 'denied';
    }
  } catch {
    return 'unknown';
  }
}
