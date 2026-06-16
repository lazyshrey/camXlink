import React from 'react';
import { StyleSheet, View, Text, StatusBar, Image } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const logo = require('../assets/logo.png');

export default function SplashScreen() {
  return (
    <SafeAreaProvider>
      <View style={styles.splashContainer}>
        <StatusBar barStyle="light-content" backgroundColor="#09090b" />
        <Image source={logo} style={styles.splashLogo} resizeMode="contain" />
        <Text style={styles.splashTitle}>camXlink</Text>
        <Text style={styles.splashSubtitle}>Mobile Webcam Link</Text>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splashContainer: {
    flex: 1,
    backgroundColor: '#09090b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashLogo: {
    width: 90,
    height: 90,
    borderRadius: 22,
    marginBottom: 20,
  },
  splashTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: '#f4f4f5',
    letterSpacing: -0.5,
  },
  splashSubtitle: {
    fontSize: 13,
    color: '#52525b',
    marginTop: 6,
  },
});
