import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, Animated, Easing, Image } from 'react-native';

const logo = require('../assets/logo.png');

export default function RippleLogo() {
  const anim1 = useRef(new Animated.Value(0)).current;
  const anim2 = useRef(new Animated.Value(0)).current;
  const anim3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const createAnimation = (value: Animated.Value, delay: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(value, {
            toValue: 1,
            duration: 3000,
            easing: Easing.out(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
    };

    const a1 = createAnimation(anim1, 0);
    const a2 = createAnimation(anim2, 1000);
    const a3 = createAnimation(anim3, 2000);

    a1.start();
    a2.start();
    a3.start();

    return () => {
      a1.stop();
      a2.stop();
      a3.stop();
    };
  }, [anim1, anim2, anim3]);

  const getRippleStyle = (value: Animated.Value) => ({
    position: 'absolute' as const,
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    transform: [
      {
        scale: value.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 2.2],
        }),
      },
    ],
    opacity: value.interpolate({
      inputRange: [0, 0.8, 1],
      outputRange: [0.5, 0.2, 0],
    }),
  });

  return (
    <View style={styles.rippleWrapper}>
      <Animated.View style={getRippleStyle(anim1)} />
      <Animated.View style={getRippleStyle(anim2)} />
      <Animated.View style={getRippleStyle(anim3)} />
      <View style={styles.logoContainer}>
        <Image source={logo} style={styles.streamingLogoImage} resizeMode="cover" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rippleWrapper: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 28,
    position: 'relative',
  },
  logoContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#18181b',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    overflow: 'hidden',
  },
  streamingLogoImage: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
});
