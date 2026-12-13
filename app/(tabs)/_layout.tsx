import { Tabs } from 'expo-router';
import { TabBar } from '@/components/player/TabBar';

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: 'transparent' } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="library" />
      <Tabs.Screen name="downloads" />
      <Tabs.Screen name="search" />
    </Tabs>
  );
}
