// The opening screen: the street behind, the name sliding in, three rings and a loading line.
// It covers the game while it loads, then fades away. Dark or light, as the phone is set.
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, Text, useColorScheme, useWindowDimensions, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

void SplashScreen.preventAutoHideAsync();

/** The title picture, height over width. */
const RATIO = 493 / 900;
/** Long enough to be seen and for the opening tune to get going. A tap skips the wait. */
const STAY = 4200;

const LOOKS = {
  dark: { bg: '#000000', ink: '#f6f3ea', gold: '#f5b81c', track: 'rgba(255,255,255,.3)', art: require('./assets/splash-dark.jpg'), title: require('./assets/splash-title-dark.png'), rings: require('./assets/adinkrahene-dark.png') },
  light: { bg: '#f7f2e6', ink: '#101a33', gold: '#b26500', track: 'rgba(16,26,51,.22)', art: require('./assets/splash-light.jpg'), title: require('./assets/splash-title-light.png'), rings: require('./assets/adinkrahene-light.png') },
};

export default function Intro({ ready }: { ready: boolean }) {
  const look = LOOKS[useColorScheme() === 'light' ? 'light' : 'dark'];
  const { width, height } = useWindowDimensions();
  const [waited, setWaited] = useState(false);
  const [gone, setGone] = useState(false);
  const enter = useRef(new Animated.Value(0)).current;
  const drift = useRef(new Animated.Value(0)).current;
  const load = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 900, delay: 150, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    Animated.timing(drift, { toValue: 1, duration: STAY + 800, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
    Animated.timing(load, { toValue: 0.85, duration: STAY, easing: Easing.inOut(Easing.quad), useNativeDriver: true }).start();
    const t = setTimeout(() => setWaited(true), STAY);
    return () => clearTimeout(t);
  }, [enter, drift, load]);

  useEffect(() => {
    if (!ready || !waited) return;
    Animated.sequence([
      Animated.timing(load, { toValue: 1, duration: 200, useNativeDriver: true }),
      Animated.timing(out, { toValue: 0, duration: 450, useNativeDriver: true }),
    ]).start(() => setGone(true));
  }, [ready, waited, load, out]);

  if (gone) return null;
  const titleWidth = Math.min(width * 0.36, height * 0.82);
  const bar = width * 0.34;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: look.bg, opacity: out }]} onLayout={() => void SplashScreen.hideAsync()}>
      <Pressable style={styles.fill} onPress={() => setWaited(true)} accessibilityRole="button" accessibilityLabel="Small Poles, Ghana street football. Loading. Tap to skip.">
        <Animated.Image source={look.art} resizeMode="cover" style={[styles.art, { transform: [{ scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1.09, 1] }) }] }]} />
        <Animated.View style={[styles.words, { left: width * 0.07, top: height * 0.1, bottom: height * 0.08, opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }] }]}>
          <View style={styles.hello}>
            <Animated.Image source={look.rings} style={[styles.rings, { transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] }) }] }]} />
            <Text style={[styles.welcome, { color: look.gold }]}>AKWAABA</Text>
          </View>
          <Image source={look.title} resizeMode="contain" style={{ width: titleWidth, height: titleWidth * RATIO, marginTop: height * 0.035 }} />
          <Text style={[styles.line, { color: look.ink }]}>Ghana street football</Text>
          <View style={styles.space} />
          <View style={[styles.track, { width: bar, backgroundColor: look.track }]}>
            <Animated.View style={[styles.done, { width: bar, backgroundColor: look.gold, transform: [{ translateX: load.interpolate({ inputRange: [0, 1], outputRange: [-bar, 0] }) }] }]} />
          </View>
          <Text style={[styles.by, { color: look.ink }]}>Developed by: Ecstasy Technologies</Text>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  art: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  words: { position: 'absolute' },
  hello: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rings: { width: 28, height: 28 },
  welcome: { fontSize: 15, fontWeight: '900', letterSpacing: 6 },
  line: { fontSize: 18, fontWeight: '700', marginTop: 12 },
  space: { flex: 1 },
  track: { height: 5, borderRadius: 3, overflow: 'hidden' },
  done: { height: 5, borderRadius: 3 },
  by: { fontSize: 12, fontWeight: '500', marginTop: 10 },
});
