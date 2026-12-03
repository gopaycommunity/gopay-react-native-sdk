import { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Console } from './Console';
import { DemoCheckout } from './DemoCheckout';
import { DEFAULT_SETTINGS, type DemoSettings } from './DemoSettings';
import { Home } from './Home';

// The example app, as the native demos: a main menu, a demo checkout and a developer console. The
// screens are switched with state, so the example needs no navigation library; Android's back
// gesture goes back to the menu.

type Route = 'home' | 'checkout' | 'console';

export default function App() {
  const [route, setRoute] = useState<Route>('home');
  const [settings, setSettings] = useState<DemoSettings>(DEFAULT_SETTINGS);
  const home = () => setRoute('home');

  useEffect(() => {
    if (route === 'home') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setRoute('home');
      return true;
    });
    return () => subscription.remove();
  }, [route]);

  return <SafeAreaProvider>{screen(route)}</SafeAreaProvider>;

  function screen(current: Route) {
    switch (current) {
      case 'checkout':
        return <DemoCheckout settings={settings} onClose={home} />;
      case 'console':
        return <Console settings={settings} onClose={home} />;
      default:
        return (
          <Home
            settings={settings}
            onSettings={setSettings}
            onCheckout={() => setRoute('checkout')}
            onConsole={() => setRoute('console')}
          />
        );
    }
  }
}
