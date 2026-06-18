import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  StatusBar,
  Image,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  TextInput,
  Alert,
  Modal,
  Linking,
  ScrollView,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

const logo = require('../assets/logo.png');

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

interface DiscoveryScreenProps {
  isLandscape: boolean;
  devices: DiscoveredDevice[];
  connectingTo: string | null;
  manualIp: string;
  setManualIp: (v: string) => void;
  selectedResIndex: number;
  setSelectedResIndex: (idx: number) => void;
  showResPicker: boolean;
  setShowResPicker: (v: boolean) => void;
  RESOLUTIONS: Resolution[];
  handleConnect: (d: DiscoveredDevice) => Promise<void>;
}

export default function DiscoveryScreen({
  isLandscape,
  devices,
  connectingTo,
  manualIp,
  setManualIp,
  selectedResIndex,
  setSelectedResIndex,
  showResPicker,
  setShowResPicker,
  RESOLUTIONS,
  handleConnect,
}: DiscoveryScreenProps) {
  const [showAbout, setShowAbout] = useState(false);

  const renderDevice = ({ item }: { item: DiscoveredDevice }) => (
    <View style={styles.deviceRow}>
      <View style={styles.deviceInfo}>
        <Text style={styles.deviceName}>{item.pcName}</Text>
        <Text style={styles.deviceIp}>{item.ip}:{item.port}</Text>
      </View>
      <TouchableOpacity
        style={styles.connectButton}
        onPress={() => handleConnect(item)}
        disabled={connectingTo !== null}
      >
        {connectingTo === item.ip ? (
          <ActivityIndicator size="small" color="#09090b" />
        ) : (
          <Text style={styles.connectButtonText}>Connect</Text>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderAboutModal = () => (
    <Modal
      visible={showAbout}
      animationType="slide"
      transparent={true}
      onRequestClose={() => setShowAbout(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <ScrollView contentContainerStyle={styles.modalScroll} showsVerticalScrollIndicator={false}>
            <Image source={logo} style={styles.modalLogo} resizeMode="contain" />
            <Text style={styles.modalTitle}>camXlink</Text>
            <Text style={styles.modalVersion}>Version 1.0.2</Text>
            <Text style={styles.modalSubtitle}>Wireless Mobile Webcam</Text>
            
            <Text style={styles.modalDesc}>
              camXlink turns your phone into a high-performance, wireless webcam for your PC.
              Supports real-time H.264 video decoding with ultra-low latency.
            </Text>

            <View style={styles.modalLinks}>
              <TouchableOpacity
                style={styles.modalGithubBtn}
                onPress={() => {
                  Linking.openURL('https://github.com/lazyshrey/camXlink').catch(() => {
                    Alert.alert('Error', 'Could not open repository URL.');
                  });
                }}
              >
                <Text style={styles.modalGithubText}>View on GitHub</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSectionTitle}>Tech Stack</Text>
            <View style={styles.techBadgeContainer}>
              <View style={styles.techBadge}><Text style={styles.techBadgeText}>React Native</Text></View>
              <View style={styles.techBadge}><Text style={styles.techBadgeText}>CameraX (Android)</Text></View>
              <View style={styles.techBadge}><Text style={styles.techBadgeText}>H.264 / TCP</Text></View>
              <View style={styles.techBadge}><Text style={styles.techBadgeText}>Rust + Tauri</Text></View>
            </View>

            <Text style={styles.modalSectionTitle}>Credits</Text>
            <Text style={styles.modalCredits}>Developed by lazyshrey</Text>
          </ScrollView>

          <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setShowAbout(false)}>
            <Text style={styles.modalCloseText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  if (isLandscape) {
    // Landscape discovery: two-column layout
    return (
      <SafeAreaProvider>
        <SafeAreaView style={[styles.container, styles.bgDark]} edges={['top', 'bottom']}>
          <StatusBar barStyle="light-content" backgroundColor="#09090b" hidden />
          <View style={styles.discoverLandscape}>
            {/* Left panel: header + resolution + USB */}
            <View style={styles.discoverLandscapeLeft}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.title}>camXlink</Text>
                  <Text style={styles.subtitle} numberOfLines={1}>Mobile Link</Text>
                </View>
                <TouchableOpacity style={styles.aboutButton} onPress={() => setShowAbout(true)}>
                  <Text style={styles.aboutButtonText}>ℹ️</Text>
                </TouchableOpacity>
              </View>

              {/* Resolution picker */}
              <Text style={[styles.sectionTitle, { marginTop: 16 }]}>Resolution</Text>
              <TouchableOpacity
                style={styles.resPickerBtn}
                onPress={() => setShowResPicker(!showResPicker)}
              >
                <Text style={styles.resPickerBtnText}>{RESOLUTIONS[selectedResIndex].label}</Text>
                <Text style={styles.resPickerChevron}>{showResPicker ? '▲' : '▼'}</Text>
              </TouchableOpacity>
              {showResPicker && (
                <View style={styles.resDropdown}>
                  {RESOLUTIONS.map((r, i) => (
                    <TouchableOpacity
                      key={r.label}
                      style={[styles.resOption, i === selectedResIndex && styles.resOptionSelected]}
                      onPress={() => {
                        setSelectedResIndex(i);
                        setShowResPicker(false);
                      }}
                    >
                      <Text style={[styles.resOptionText, i === selectedResIndex && styles.resOptionTextSelected]}>
                        {r.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* USB connect */}
              <TouchableOpacity
                style={[styles.usbButton, { marginTop: 12 }]}
                onPress={() => handleConnect({ ip: '127.0.0.1', pcName: 'USB PC', port: 9011, lastSeen: Date.now() })}
                disabled={connectingTo !== null}
              >
                <Text style={styles.usbButtonText}>🔌 Connect via USB</Text>
              </TouchableOpacity>
            </View>

            {/* Right panel: device list + manual IP */}
            <View style={styles.discoverLandscapeRight}>
              <Text style={styles.sectionTitle}>Discovered PCs</Text>
              {devices.length === 0 ? (
                <View style={styles.searchingContainer}>
                  <ActivityIndicator size="large" color="#f4f4f5" style={styles.spinner} />
                  <Text style={styles.searchingText}>Scanning Wi-Fi...</Text>
                </View>
              ) : (
                <FlatList
                  data={devices}
                  keyExtractor={(item) => item.ip}
                  renderItem={renderDevice}
                  contentContainerStyle={styles.listContainer}
                />
              )}

              {/* Manual IP */}
              <View style={styles.manualIpContainer}>
                <Text style={styles.sectionTitle}>Manual IP</Text>
                <View style={styles.manualIpRow}>
                  <TextInput
                    style={styles.ipInput}
                    placeholder="192.168.1.100"
                    placeholderTextColor="#3f3f46"
                    value={manualIp}
                    onChangeText={setManualIp}
                    keyboardType="numeric"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <TouchableOpacity
                    style={styles.ipConnectButton}
                    onPress={() => {
                      if (!manualIp.trim()) {
                        Alert.alert('Invalid IP', 'Enter a valid IP.');
                        return;
                      }
                      handleConnect({ ip: manualIp.trim(), pcName: 'Manual PC', port: 9011, lastSeen: Date.now() });
                    }}
                    disabled={connectingTo !== null}
                  >
                    <Text style={styles.ipConnectButtonText}>Go</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
          {renderAboutModal()}
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  // Portrait discovery layout
  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.container, styles.bgDark]} edges={['top', 'bottom', 'left', 'right']}>
        <StatusBar barStyle="light-content" backgroundColor="#09090b" />

        <View style={styles.header}>
          <Image source={logo} style={styles.headerLogo} resizeMode="contain" />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>camXlink</Text>
            <Text style={styles.subtitle}>Mobile Webcam Link</Text>
          </View>
          <TouchableOpacity style={styles.aboutButton} onPress={() => setShowAbout(true)}>
            <Text style={styles.aboutButtonText}>About</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.body}>
          {/* Resolution Picker */}
          <Text style={styles.sectionTitle}>Resolution</Text>
          <TouchableOpacity
            style={styles.resPickerBtn}
            onPress={() => setShowResPicker(!showResPicker)}
          >
            <Text style={styles.resPickerBtnText}>{RESOLUTIONS[selectedResIndex].label}</Text>
            <Text style={styles.resPickerChevron}>{showResPicker ? '▲' : '▼'}</Text>
          </TouchableOpacity>
          {showResPicker && (
            <View style={styles.resDropdown}>
              {RESOLUTIONS.map((r, i) => (
                <TouchableOpacity
                  key={r.label}
                  style={[styles.resOption, i === selectedResIndex && styles.resOptionSelected]}
                  onPress={() => {
                    setSelectedResIndex(i);
                    setShowResPicker(false);
                  }}
                >
                  <Text style={[styles.resOptionText, i === selectedResIndex && styles.resOptionTextSelected]}>
                    {r.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Discovered PCs</Text>

          <View style={{ flex: 1 }}>
            {devices.length === 0 ? (
              <View style={styles.searchingContainer}>
                <ActivityIndicator size="large" color="#f4f4f5" style={styles.spinner} />
                <Text style={styles.searchingText}>Scanning for computers on your Wi-Fi...</Text>
                <Text style={styles.searchingHelp}>
                  Ensure camXlink desktop is running and both are on the same network.
                </Text>
              </View>
            ) : (
              <FlatList
                data={devices}
                keyExtractor={(item) => item.ip}
                renderItem={renderDevice}
                contentContainerStyle={styles.listContainer}
              />
            )}
          </View>

          {/* Manual IP */}
          <View style={styles.manualIpContainer}>
            <Text style={styles.sectionTitle}>Connect via IP</Text>
            <View style={styles.manualIpRow}>
              <TextInput
                style={styles.ipInput}
                placeholder="e.g. 192.168.1.100"
                placeholderTextColor="#3f3f46"
                value={manualIp}
                onChangeText={setManualIp}
                keyboardType="numeric"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity
                style={styles.ipConnectButton}
                onPress={() => {
                  if (!manualIp.trim()) {
                    Alert.alert('Invalid IP', 'Enter a valid IP.');
                    return;
                  }
                  handleConnect({ ip: manualIp.trim(), pcName: 'Manual PC', port: 9011, lastSeen: Date.now() });
                }}
                disabled={connectingTo !== null}
              >
                <Text style={styles.ipConnectButtonText}>Connect</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* USB */}
          <View style={styles.usbContainer}>
            <TouchableOpacity
              style={styles.usbButton}
              onPress={() => handleConnect({ ip: '127.0.0.1', pcName: 'USB Connected PC', port: 9011, lastSeen: Date.now() })}
              disabled={connectingTo !== null}
            >
              <Text style={styles.usbButtonText}>🔌 Connect via USB</Text>
            </TouchableOpacity>
            <Text style={styles.usbHelpText}>Requires USB debugging & "Configure Android USB" on PC.</Text>
          </View>
        </View>
        {renderAboutModal()}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#09090b' },
  bgDark: { backgroundColor: '#09090b' },

  // Header
  header: { paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: 1, borderBottomColor: '#18181b', flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerLogo: { width: 36, height: 36, borderRadius: 9 },
  title: { fontSize: 20, fontWeight: '700', color: '#f4f4f5', letterSpacing: -0.5 },
  subtitle: { fontSize: 11, color: '#52525b', marginTop: 1 },
  body: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },

  sectionTitle: { fontSize: 10, fontWeight: '600', color: '#52525b', textTransform: 'uppercase', letterSpacing: 1.2, marginBottom: 8 },

  // Resolution Picker
  resPickerBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#18181b', borderWidth: 1, borderColor: '#27272a', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 4 },
  resPickerBtnText: { color: '#f4f4f5', fontSize: 13, fontWeight: '500', fontFamily: 'monospace' },
  resPickerChevron: { color: '#71717a', fontSize: 10 },
  resDropdown: { backgroundColor: '#141414', borderWidth: 1, borderColor: '#27272a', borderRadius: 8, marginBottom: 8, overflow: 'hidden' },
  resOption: { paddingHorizontal: 14, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#1f1f1f' },
  resOptionSelected: { backgroundColor: '#1c1c1c' },
  resOptionText: { color: '#71717a', fontSize: 13, fontFamily: 'monospace' },
  resOptionTextSelected: { color: '#f4f4f5', fontWeight: '600' },

  // Device List
  listContainer: { paddingBottom: 12 },
  deviceRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#111111', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 8, marginBottom: 8, borderWidth: 1, borderColor: '#1f1f1f' },
  deviceInfo: { flex: 1 },
  deviceName: { fontSize: 14, fontWeight: '600', color: '#f4f4f5' },
  deviceIp: { fontSize: 11, color: '#52525b', marginTop: 2, fontFamily: 'monospace' },
  connectButton: { backgroundColor: '#f4f4f5', paddingVertical: 7, paddingHorizontal: 16, borderRadius: 6, minWidth: 76, alignItems: 'center' },
  connectButtonText: { color: '#09090b', fontWeight: '600', fontSize: 13 },

  searchingContainer: { flex: 0.8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 30 },
  spinner: { marginBottom: 14 },
  searchingText: { fontSize: 14, fontWeight: '500', color: '#a1a1aa', textAlign: 'center' },
  searchingHelp: { fontSize: 11, color: '#52525b', textAlign: 'center', marginTop: 8, lineHeight: 16 },

  // Manual IP
  manualIpContainer: { paddingTop: 14, borderTopWidth: 1, borderTopColor: '#18181b', marginBottom: 8 },
  manualIpRow: { flexDirection: 'row', gap: 8 },
  ipInput: { flex: 1, height: 38, backgroundColor: '#111111', borderColor: '#1f1f1f', borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, color: '#f4f4f5', fontSize: 13, fontFamily: 'monospace' },
  ipConnectButton: { backgroundColor: '#f4f4f5', height: 38, paddingHorizontal: 16, borderRadius: 6, justifyContent: 'center', alignItems: 'center' },
  ipConnectButtonText: { color: '#09090b', fontWeight: '600', fontSize: 13 },

  // USB
  usbContainer: { paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#18181b', alignItems: 'center', marginBottom: 4 },
  usbButton: { backgroundColor: '#111111', borderColor: '#1f1f1f', borderWidth: 1, paddingVertical: 10, paddingHorizontal: 20, borderRadius: 6, width: '100%', alignItems: 'center' },
  usbButtonText: { color: '#f4f4f5', fontWeight: '600', fontSize: 13 },
  usbHelpText: { fontSize: 10, color: '#52525b', textAlign: 'center', marginTop: 5, lineHeight: 14 },

  // Landscape
  discoverLandscape: { flex: 1, flexDirection: 'row' },
  discoverLandscapeLeft: { width: 240, paddingHorizontal: 20, paddingTop: 20, borderRightWidth: 1, borderRightColor: '#18181b' },
  discoverLandscapeRight: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },

  // About Button
  aboutButton: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    backgroundColor: '#18181b',
    borderWidth: 1,
    borderColor: '#27272a',
  },
  aboutButtonText: {
    color: '#a1a1aa',
    fontSize: 12,
    fontWeight: '600',
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#111111',
    borderWidth: 1,
    borderColor: '#27272a',
    borderRadius: 16,
    width: '100%',
    maxHeight: '80%',
    padding: 20,
    alignItems: 'center',
  },
  modalScroll: {
    alignItems: 'center',
    paddingBottom: 20,
  },
  modalLogo: {
    width: 64,
    height: 64,
    borderRadius: 14,
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: '#f4f4f5',
    letterSpacing: -0.5,
  },
  modalVersion: {
    fontSize: 12,
    color: '#71717a',
    marginTop: 2,
  },
  modalSubtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#a1a1aa',
    marginTop: 6,
  },
  modalDesc: {
    fontSize: 12,
    color: '#71717a',
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 12,
    paddingHorizontal: 10,
  },
  modalLinks: {
    width: '100%',
    marginTop: 18,
    marginBottom: 18,
  },
  modalGithubBtn: {
    backgroundColor: '#f4f4f5',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    width: '100%',
  },
  modalGithubText: {
    color: '#09090b',
    fontWeight: '600',
    fontSize: 13,
  },
  modalSectionTitle: {
    fontSize: 10,
    fontWeight: '600',
    color: '#52525b',
    textTransform: 'uppercase',
    letterSpacing: 1.2,
    marginTop: 14,
    marginBottom: 8,
    alignSelf: 'flex-start',
  },
  techBadgeContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'flex-start',
    alignSelf: 'flex-start',
    width: '100%',
  },
  techBadge: {
    backgroundColor: '#18181b',
    borderWidth: 1,
    borderColor: '#27272a',
    borderRadius: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  techBadgeText: {
    color: '#a1a1aa',
    fontSize: 10,
    fontWeight: '500',
  },
  modalCredits: {
    fontSize: 12,
    color: '#71717a',
    alignSelf: 'flex-start',
    marginTop: 2,
  },
  modalCloseBtn: {
    borderTopWidth: 1,
    borderTopColor: '#18181b',
    paddingTop: 12,
    width: '100%',
    alignItems: 'center',
  },
  modalCloseText: {
    color: '#f4f4f5',
    fontWeight: '600',
    fontSize: 14,
  },
});
