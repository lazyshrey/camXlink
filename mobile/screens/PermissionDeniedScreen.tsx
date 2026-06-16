import React from 'react';
import { StyleSheet, View, Text, StatusBar, TouchableOpacity, Linking } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

interface PermissionDeniedScreenProps {
  requestCameraPermission: () => Promise<boolean>;
  setCameraPermission: (status: 'granted' | 'denied' | 'pending') => void;
}

export default function PermissionDeniedScreen({
  requestCameraPermission,
  setCameraPermission,
}: PermissionDeniedScreenProps) {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#09090b" />
        <View style={styles.permDeniedContainer}>
          <Text style={styles.permIcon}>📷</Text>
          <Text style={styles.permTitle}>Camera Permission Required</Text>
          <Text style={styles.permDesc}>
            camXlink needs your camera to stream video to your PC. Please grant camera access in your device settings.
          </Text>
          <TouchableOpacity
            style={styles.permButton}
            onPress={() => Linking.openSettings()}
          >
            <Text style={styles.permButtonText}>Open Settings</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.permButton, styles.permButtonSecondary]}
            onPress={async () => {
              const ok = await requestCameraPermission();
              setCameraPermission(ok ? 'granted' : 'denied');
            }}
          >
            <Text style={styles.permButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#09090b',
  },
  permDeniedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    backgroundColor: '#09090b',
  },
  permIcon: {
    fontSize: 48,
    marginBottom: 20,
  },
  permTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#f4f4f5',
    textAlign: 'center',
    marginBottom: 12,
  },
  permDesc: {
    fontSize: 13,
    color: '#71717a',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 32,
  },
  permButton: {
    backgroundColor: '#f4f4f5',
    paddingVertical: 12,
    paddingHorizontal: 32,
    borderRadius: 8,
    marginBottom: 10,
    minWidth: 200,
    alignItems: 'center',
  },
  permButtonSecondary: {
    backgroundColor: '#18181b',
    borderWidth: 1,
    borderColor: '#27272a',
  },
  permButtonText: {
    color: '#09090b',
    fontWeight: '600',
    fontSize: 14,
  },
});
