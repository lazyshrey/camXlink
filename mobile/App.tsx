import React, { useEffect, useState, useRef } from 'react';
import {
  Platform,
  NativeModules,
  NativeEventEmitter,
  Alert,
  PermissionsAndroid,
  useWindowDimensions,
  DeviceEventEmitter,
} from 'react-native';

// Import Screens and Components
import SplashScreen from './screens/SplashScreen';
import PermissionDeniedScreen from './screens/PermissionDeniedScreen';
import StreamingScreen from './screens/StreamingScreen';
import DiscoveryScreen from './screens/DiscoveryScreen';

const { DiscoveryModule, CameraStreamModule } = NativeModules;
const discoveryEmitter = DiscoveryModule ? new NativeEventEmitter(DiscoveryModule) : null;

// Battery level via NativeModules or fallback polling
const BatteryModule = NativeModules.BatteryManager ?? null;

interface DiscoveredDevice {
  ip: string;
  pcName: string;
  port: number;
  lastSeen: number;
}

type Resolution = { label: string; width: number; height: number };

const RESOLUTIONS: Resolution[] = [
  { label: '720p  (1280×720)', width: 1280, height: 720 },
  { label: '1080p (1920×1080)', width: 1920, height: 1080 },
  { label: '1440p (2560×1440)', width: 2560, height: 1440 },
  { label: '4K    (3840×2160)', width: 3840, height: 2160 },
];

// ────────────────────────────────────────────────────────────────
//  Permissions helper
// ────────────────────────────────────────────────────────────────
async function requestCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  const granted = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.CAMERA,
    {
      title: 'Camera Permission',
      message: 'camXlink needs access to your camera to stream video to your PC.',
      buttonPositive: 'Allow',
      buttonNegative: 'Deny',
    }
  );
  return granted === PermissionsAndroid.RESULTS.GRANTED;
}

async function requestNotificationPermission(): Promise<void> {
  if (Platform.OS !== 'android' || Platform.Version < 33) return;
  await PermissionsAndroid.request(
    (PermissionsAndroid.PERMISSIONS as any).POST_NOTIFICATIONS,
    {
      title: 'Notification Permission',
      message: 'camXlink needs to show a notification while streaming in the background.',
      buttonPositive: 'Allow',
      buttonNegative: 'Deny',
    }
  );
}

function App() {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;

  // Splash screen
  const [showSplash, setShowSplash] = useState(true);

  // Permission state
  const [cameraPermission, setCameraPermission] = useState<'granted' | 'denied' | 'pending'>('pending');

  // Discovery state
  const [devices, setDevices] = useState<DiscoveredDevice[]>([]);
  const [connectingTo, setConnectingTo] = useState<string | null>(null);
  const [connectedDevice, setConnectedDevice] = useState<DiscoveredDevice | null>(null);
  const [manualIp, setManualIp] = useState('');

  // Resolution picker state
  const [selectedResIndex, setSelectedResIndex] = useState(0); // default 720p
  const [showResPicker, setShowResPicker] = useState(false);

  // Battery state
  const [batteryLevel, setBatteryLevel] = useState<number | null>(null);
  const batteryInterval = useRef<ReturnType<typeof setInterval> | null>(null);

  // Screen sleep state
  const [screenSleepActive, setScreenSleepActive] = useState(false);

  // ── Permissions ──────────────────────────────────────────────
  useEffect(() => {
    // Show splash for 1.5s then proceed
    const splashTimer = setTimeout(() => setShowSplash(false), 1500);
    return () => clearTimeout(splashTimer);
  }, []);

  useEffect(() => {
    if (showSplash) return;
    (async () => {
      const hasCamera = await requestCameraPermission();
      setCameraPermission(hasCamera ? 'granted' : 'denied');
      if (hasCamera) await requestNotificationPermission();
    })();
  }, [showSplash]);

  // ── Battery polling ──────────────────────────────────────────
  useEffect(() => {
    const pollBattery = () => {
      if (BatteryModule && typeof BatteryModule.getBatteryLevel === 'function') {
        BatteryModule.getBatteryLevel((level: number) => setBatteryLevel(Math.round(level * 100)));
      }
    };
    pollBattery();
    batteryInterval.current = setInterval(pollBattery, 30000);
    return () => { if (batteryInterval.current) clearInterval(batteryInterval.current); };
  }, []);

  // ── Discovery ────────────────────────────────────────────────
  useEffect(() => {
    if (cameraPermission !== 'granted' || !discoveryEmitter) return;
    if (DiscoveryModule) DiscoveryModule.startListening();

    const subscription = discoveryEmitter.addListener(
      'onDeviceDiscovered',
      (device: { ip: string; pcName: string; port: number }) => {
        setDevices((prev) => {
          const now = Date.now();
          const exists = prev.some((d) => d.ip === device.ip);
          if (exists) {
            return prev.map((d) => d.ip === device.ip ? { ...d, ...device, lastSeen: now } : d);
          }
          return [...prev, { ...device, lastSeen: now }];
        });
      }
    );

    const cleanupInterval = setInterval(() => {
      setDevices((prev) => prev.filter((d) => Date.now() - d.lastSeen < 8000));
    }, 4000);

    return () => {
      subscription.remove();
      if (DiscoveryModule) DiscoveryModule.stopListening();
      clearInterval(cleanupInterval);
    };
  }, [cameraPermission]);

  // ── Listen to desktop events (quality & disconnect) ────────
  useEffect(() => {
    const subRes = DeviceEventEmitter.addListener(
      'onResolutionChanged',
      (event: any) => {
        if (!event) return;
        const w = Number(event.width);
        const h = Number(event.height);
        const idx = RESOLUTIONS.findIndex(
          (r) => r.width === w && r.height === h
        );
        if (idx !== -1) {
          setSelectedResIndex(idx);
        }
      }
    );

    const subDisconnect = DeviceEventEmitter.addListener(
      'onStreamDisconnected',
      () => {
        Alert.alert('Disconnected', 'The computer disconnected or lost connection.');
        handleDisconnect();
      }
    );

    return () => {
      subRes.remove();
      subDisconnect.remove();
    };
  }, [screenSleepActive]);

  // ── Handlers ─────────────────────────────────────────────────
  const handleConnect = async (device: DiscoveredDevice) => {
    setConnectingTo(device.ip);
    if (DiscoveryModule) DiscoveryModule.stopListening();

    const res = RESOLUTIONS[selectedResIndex];
    try {
      await CameraStreamModule.startStreaming(device.ip, device.port, res.width, res.height);
      setConnectedDevice(device);
      setConnectingTo(null);
    } catch (error: any) {
      Alert.alert('Connection Failed', error.message || 'Could not connect to PC server.');
      setConnectingTo(null);
      if (DiscoveryModule) DiscoveryModule.startListening();
    }
  };

  const handleDisconnect = async () => {
    try {
      // Restore screen first
      if (screenSleepActive && CameraStreamModule?.keepScreenOn) {
        await CameraStreamModule.keepScreenOn();
        setScreenSleepActive(false);
      }
      await CameraStreamModule.stopStreaming();
    } catch (_) {}
    setConnectedDevice(null);
    if (DiscoveryModule) DiscoveryModule.startListening();
  };

  const toggleScreenSleep = async () => {
    if (!CameraStreamModule) return;
    if (screenSleepActive) {
      if (CameraStreamModule.keepScreenOn) {
        await CameraStreamModule.keepScreenOn();
      }
      setScreenSleepActive(false);
    } else {
      if (CameraStreamModule.keepScreenOff) {
        await CameraStreamModule.keepScreenOff();
      }
      setScreenSleepActive(true);
    }
  };

  // ── Render ───────────────────────────────────────────────────
  if (showSplash) {
    return <SplashScreen />;
  }

  if (cameraPermission === 'denied') {
    return (
      <PermissionDeniedScreen
        requestCameraPermission={requestCameraPermission}
        setCameraPermission={setCameraPermission}
      />
    );
  }

  if (connectedDevice) {
    return (
      <StreamingScreen
        isLandscape={isLandscape}
        connectedDevice={connectedDevice}
        screenSleepActive={screenSleepActive}
        RESOLUTIONS={RESOLUTIONS}
        selectedResIndex={selectedResIndex}
        batteryLevel={batteryLevel}
        toggleScreenSleep={toggleScreenSleep}
        handleDisconnect={handleDisconnect}
      />
    );
  }

  return (
    <DiscoveryScreen
      isLandscape={isLandscape}
      devices={devices}
      connectingTo={connectingTo}
      manualIp={manualIp}
      setManualIp={setManualIp}
      selectedResIndex={selectedResIndex}
      setSelectedResIndex={setSelectedResIndex}
      showResPicker={showResPicker}
      setShowResPicker={setShowResPicker}
      RESOLUTIONS={RESOLUTIONS}
      handleConnect={handleConnect}
    />
  );
}

export default App;
