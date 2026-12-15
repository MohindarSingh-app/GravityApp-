import { PermissionsAndroid, Platform } from 'react-native';
import Geolocation from '@react-native-community/geolocation';
import { DEMO_MODE_ENABLED } from '../config/demoBuild';

const DEMO_LOCATION = { latitude: 28.6139, longitude: 77.2090 };

export interface JobCoordinates {
  latitude: number;
  longitude: number;
  accuracyM?: number;
  headingDegrees?: number;
  speedMps?: number;
}

export type LocationCapture =
  | { status: 'granted'; location: JobCoordinates }
  | { status: 'denied' | 'unavailable'; location: null };

async function requestForegroundPermission(): Promise<boolean> {
  if (Platform.OS === 'ios') {
    Geolocation.setRNConfiguration({
      skipPermissionRequests: false,
      authorizationLevel: 'whenInUse',
      enableBackgroundLocationUpdates: false,
    });
    return new Promise((resolve) => {
      Geolocation.requestAuthorization(
        () => resolve(true),
        () => resolve(false),
      );
    });
  }

  if (Platform.OS !== 'android') return true;

  const permission = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
  const current = await PermissionsAndroid.check(permission);
  if (current) return true;

  const result = await PermissionsAndroid.request(permission, {
    title: 'Share foreground location',
    message: 'Your location is shared only while this app is open and you are online, travelling to an accepted service job, or checked in at a job. It is not tracked in the background.',
    buttonPositive: 'Allow',
    buttonNegative: 'Not now',
  });
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

function isValidCoordinates(location: JobCoordinates): boolean {
  return Number.isFinite(location.latitude) && location.latitude >= -90 && location.latitude <= 90 &&
    Number.isFinite(location.longitude) && location.longitude >= -180 && location.longitude <= 180;
}

export async function captureJobLocation(): Promise<LocationCapture> {
  if (DEMO_MODE_ENABLED) {
    return {
      status: 'granted',
      location: { ...DEMO_LOCATION, accuracyM: 10, speedMps: 0 },
    };
  }

  try {
    if (!await requestForegroundPermission()) return { status: 'denied', location: null };
  } catch {
    return { status: 'denied', location: null };
  }

  return new Promise((resolve) => {
    Geolocation.getCurrentPosition(
      ({ coords }) => {
        const location = {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracyM: coords.accuracy,
          headingDegrees: coords.heading,
          speedMps: coords.speed,
        };
        resolve(isValidCoordinates(location)
          ? { status: 'granted', location }
          : { status: 'unavailable', location: null });
      },
      (error) => resolve({
        status: error.code === 1 ? 'denied' : 'unavailable',
        location: null,
      }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 },
    );
  });
}

export async function watchActiveJobLocation(
  onLocation: (location: JobCoordinates) => void,
  onError: (permissionDenied: boolean) => void,
): Promise<{ status: 'watching' | 'denied'; stop: () => void }> {
  if (DEMO_MODE_ENABLED) {
    let step = 0;
    const emitDemoLocation = () => {
      const offset = (step++ % 6) * 0.0002;
      onLocation({
        latitude: DEMO_LOCATION.latitude + offset,
        longitude: DEMO_LOCATION.longitude + offset,
        accuracyM: 10,
        speedMps: 0.7,
      });
    };
    emitDemoLocation();
    const timer = setInterval(emitDemoLocation, 10000);
    return {
      status: 'watching',
      stop: () => clearInterval(timer),
    };
  }

  if (!await requestForegroundPermission()) {
    return { status: 'denied', stop: () => undefined };
  }

  const watchId = Geolocation.watchPosition(
    ({ coords }) => {
      const location = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyM: coords.accuracy,
        headingDegrees: coords.heading,
        speedMps: coords.speed,
      };
      if (isValidCoordinates(location)) onLocation(location);
    },
    (error) => onError(error.code === 1),
    {
      enableHighAccuracy: true,
      distanceFilter: 10,
      interval: 10000,
      fastestInterval: 5000,
      maximumAge: 5000,
    },
  );

  return {
    status: 'watching',
    stop: () => Geolocation.clearWatch(watchId),
  };
}

export async function watchPartnerAvailabilityLocation(
  onLocation: (location: JobCoordinates) => void,
  onError: (permissionDenied: boolean) => void,
): Promise<{ status: 'watching' | 'denied'; stop: () => void }> {
  if (DEMO_MODE_ENABLED) {
    let step = 0;
    const emitDemoLocation = () => {
      const offset = (step++ % 6) * 0.0002;
      onLocation({
        latitude: DEMO_LOCATION.latitude + offset,
        longitude: DEMO_LOCATION.longitude + offset,
        accuracyM: 10,
        speedMps: 0.7,
      });
    };
    emitDemoLocation();
    const timer = setInterval(emitDemoLocation, 30000);
    return {
      status: 'watching',
      stop: () => clearInterval(timer),
    };
  }

  if (!await requestForegroundPermission()) {
    return { status: 'denied', stop: () => undefined };
  }

  let latestLocation: JobCoordinates | null = null;
  const watchId = Geolocation.watchPosition(
    ({ coords }) => {
      const location = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracyM: coords.accuracy,
        headingDegrees: coords.heading,
        speedMps: coords.speed,
      };
      if (!isValidCoordinates(location)) return;
      latestLocation = location;
      onLocation(location);
    },
    (error) => {
      latestLocation = null;
      onError(error.code === 1);
    },
    {
      enableHighAccuracy: true,
      distanceFilter: 25,
      interval: 30000,
      fastestInterval: 15000,
      maximumAge: 10000,
    },
  );
  const heartbeat = setInterval(() => {
    if (latestLocation) onLocation(latestLocation);
  }, 30000);

  return {
    status: 'watching',
    stop: () => {
      clearInterval(heartbeat);
      Geolocation.clearWatch(watchId);
    },
  };
}
