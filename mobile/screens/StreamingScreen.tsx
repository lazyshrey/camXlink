import React from 'react';
import { StyleSheet, View, Text, StatusBar, TouchableOpacity } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import RippleLogo from '../components/RippleLogo';
import BatteryBadge from '../components/BatteryBadge';

interface DiscoveredDevice {
  ip: string;
  pcName: string;
  port: number;
  lastSeen: number;
}

interface Resolution {
  label: string;
  width: number;
  height: number;
}

interface StreamingScreenProps {
  isLandscape: boolean;
  connectedDevice: DiscoveredDevice;
  screenSleepActive: boolean;
  RESOLUTIONS: Resolution[];
  selectedResIndex: number;
  batteryLevel: number | null;
  toggleScreenSleep: () => Promise<void>;
  handleDisconnect: () => Promise<void>;
}

export default function StreamingScreen({
  isLandscape,
  connectedDevice,
  screenSleepActive,
  RESOLUTIONS,
  selectedResIndex,
  batteryLevel,
  toggleScreenSleep,
  handleDisconnect,
}: StreamingScreenProps) {
  if (screenSleepActive) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.sleepContainer} edges={['top', 'bottom', 'left', 'right']}>
          <StatusBar barStyle="light-content" backgroundColor="#000000" hidden />
          <TouchableOpacity style={styles.sleepTouchTarget} activeOpacity={1} onPress={toggleScreenSleep}>
            <View style={styles.sleepContent}>
              <Text style={styles.sleepHintText}>Screen Dimmed (Streaming Active)</Text>
              <Text style={styles.sleepWakeText}>Tap anywhere to wake</Text>

              <TouchableOpacity style={styles.sleepDisconnectBtn} onPress={handleDisconnect}>
                <Text style={styles.sleepDisconnectBtnText}>Disconnect</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  const res = RESOLUTIONS[selectedResIndex];

  if (isLandscape) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={[styles.container, styles.bgDark]} edges={['top', 'bottom']}>
          <StatusBar barStyle="light-content" backgroundColor="#09090b" hidden />
          <View style={styles.streamLandscape}>
            {/* Left: camera icon area */}
            <View style={styles.streamLandscapeLeft}>
              <RippleLogo />
              <View style={styles.liveIndicatorContainer}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>STREAMING</Text>
              </View>
            </View>
            {/* Right: info + controls */}
            <View style={styles.streamLandscapeRight}>
              <View style={styles.streamLandscapeHeader}>
                <Text style={styles.streamingTitle}>camXlink</Text>
                <BatteryBadge batteryLevel={batteryLevel} />
              </View>
              <Text style={styles.connectedLabel}>Connected to</Text>
              <Text style={styles.connectedPcName}>{connectedDevice.pcName}</Text>
              <Text style={styles.connectedPcIp}>{connectedDevice.ip}:{connectedDevice.port}</Text>
              <View style={styles.resBadge}>
                <Text style={styles.resBadgeText}>
                  {res.label.split(' ')[0]} · {res.width}×{res.height}
                </Text>
              </View>
              <View style={styles.streamLandscapeActions}>
                <TouchableOpacity
                  style={[styles.actionBtn, screenSleepActive && styles.actionBtnActive]}
                  onPress={toggleScreenSleep}
                >
                  <Text style={styles.actionBtnText}>
                    {screenSleepActive ? '💡 Wake Screen' : '🌙 Screen Off'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.disconnectButton} onPress={handleDisconnect}>
                  <Text style={styles.disconnectButtonText}>Disconnect</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  // Portrait streaming layout
  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.container, styles.bgDark]} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar barStyle="light-content" backgroundColor="#09090b" />

        <View style={styles.streamingHeader}>
          <Text style={styles.streamingTitle}>camXlink</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <BatteryBadge batteryLevel={batteryLevel} />
            <View style={styles.liveIndicatorContainer}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>
        </View>

        <View style={styles.streamingBody}>
          <RippleLogo />
          <Text style={styles.connectedLabel}>Connected to</Text>
          <Text style={styles.connectedPcName}>{connectedDevice.pcName}</Text>
          <Text style={styles.connectedPcIp}>{connectedDevice.ip}:{connectedDevice.port}</Text>
          <View style={styles.resBadge}>
            <Text style={styles.resBadgeText}>{res.width}×{res.height}</Text>
          </View>
        </View>

        <View style={styles.streamingFooter}>
          <TouchableOpacity
            style={[styles.actionBtn, screenSleepActive && styles.actionBtnActive]}
            onPress={toggleScreenSleep}
          >
            <Text style={styles.actionBtnText}>
              {screenSleepActive ? '💡 Wake Screen' : '🌙 Screen Off (Save Battery)'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.disconnectButton} onPress={handleDisconnect}>
            <Text style={styles.disconnectButtonText}>Disconnect</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090b' },
  bgDark: { backgroundColor: '#09090b' },

  // Custom Sleep Overlay
  sleepContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sleepTouchTarget: {
    flex: 1,
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sleepContent: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  sleepHintText: {
    color: '#333333',
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 8,
    textAlign: 'center',
  },
  sleepWakeText: {
    color: '#222222',
    fontSize: 10,
    textAlign: 'center',
    marginBottom: 64,
  },
  sleepDisconnectBtn: {
    backgroundColor: '#111111',
    borderColor: '#222222',
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderRadius: 6,
  },
  sleepDisconnectBtnText: {
    color: '#555555',
    fontSize: 11,
    fontWeight: '600',
  },

  // Landscape Layout
  streamLandscape: { flex: 1, flexDirection: 'row' },
  streamLandscapeLeft: { flex: 1, justifyContent: 'center', alignItems: 'center', borderRightWidth: 1, borderRightColor: '#18181b' },
  streamLandscapeRight: { width: 260, paddingHorizontal: 24, paddingTop: 24 },
  streamLandscapeHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  streamLandscapeActions: { gap: 10, marginTop: 20 },

  // Portrait Layout
  streamingHeader: { paddingHorizontal: 20, paddingVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#18181b' },
  streamingTitle: { fontSize: 18, fontWeight: '700', color: '#f4f4f5' },
  liveIndicatorContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(239,68,68,0.08)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)' },
  liveDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#ef4444', marginRight: 5 },
  liveText: { fontSize: 9, fontWeight: '700', color: '#ef4444', letterSpacing: 1 },
  streamingBody: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },

  connectedLabel: { fontSize: 11, color: '#52525b', textTransform: 'uppercase', letterSpacing: 1 },
  connectedPcName: { fontSize: 20, fontWeight: '700', color: '#f4f4f5', marginTop: 6, textAlign: 'center' },
  connectedPcIp: { fontSize: 12, color: '#52525b', marginTop: 4, fontFamily: 'monospace' },
  resBadge: { marginTop: 16, backgroundColor: '#141414', borderWidth: 1, borderColor: '#1f1f1f', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 4 },
  resBadgeText: { fontSize: 11, color: '#a1a1aa', fontFamily: 'monospace' },
  streamingFooter: { padding: 20, gap: 10 },
  actionBtn: { backgroundColor: '#18181b', borderWidth: 1, borderColor: '#27272a', paddingVertical: 11, borderRadius: 8, alignItems: 'center' },
  actionBtnActive: { backgroundColor: '#1c1a00', borderColor: '#f59e0b' },
  actionBtnText: { color: '#f4f4f5', fontWeight: '500', fontSize: 13 },
  disconnectButton: { backgroundColor: '#ef4444', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  disconnectButtonText: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
