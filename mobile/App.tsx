import { useEffect, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import * as ScreenOrientation from 'expo-screen-orientation';
import { StatusBar } from 'expo-status-bar';
import html from './game';
import { bridge } from './bridge';
import Intro from './Intro';

// The page is served from inside the app. Giving it the live address lets the parts that
// need the internet (playing a friend, crash reports, the privacy page) reach it.
const HOME = 'https://small-poles.vercel.app/';

export default function App() {
  const web = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  useKeepAwake();
  useEffect(() => {
    void ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
  }, []);

  const buzz = (e: WebViewMessageEvent) => {
    if (e.nativeEvent.data === 'tap') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (e.nativeEvent.data === 'goal') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      <WebView<object>
        ref={web}
        style={styles.screen}
        source={{ html, baseUrl: HOME }}
        originWhitelist={['*']}
        injectedJavaScript={bridge}
        onMessage={buzz}
        onLoadEnd={() => setReady(true)}
        // links that leave the game open in the phone's browser
        onShouldStartLoadWithRequest={(r) => {
          if (r.url === HOME || r.url.startsWith('about:')) return true;
          if (r.url.startsWith('https://')) void Linking.openURL(r.url);
          return false;
        }}
        onContentProcessDidTerminate={() => web.current?.reload()}
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        contentInsetAdjustmentBehavior="never"
      />
      <Intro ready={ready} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#101a33' },
});
