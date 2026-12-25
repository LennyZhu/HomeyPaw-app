import { useContentLayout } from '@/components/content-container';
import Feather from '@expo/vector-icons/Feather';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import { Tabs, useRouter } from 'expo-router';
import { PlatformPressable } from 'expo-router/react-navigation';
import { type ComponentProps, useEffect, useState } from 'react';
import type { ColorValue } from 'react-native';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { CHAT_ENABLED } from '@/config/features';
import {
  ChatSessionProvider,
  useChatSession,
} from '@/features/chat/chat-session-provider';
import { formatChatBadge } from '@/features/chat/chat-presentation';
import { layout } from '@/theme';
import { homeColors, tabColors } from '@/theme/home-and-tabs';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const tabBarHeight = 58;

function TabBarMaterial() {
  const [reduced, setReduced] = useState(Platform.OS === 'ios');
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let pending = true;
    const subscription = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      (value) => {
        pending = false;
        setReduced(value);
      },
    );
    void AccessibilityInfo.isReduceTransparencyEnabled()
      .then((value) => {
        if (pending) setReduced(value);
      })
      .catch(() => {
        // Keep the accessible solid surface if the preference is unavailable.
      });
    return () => {
      pending = false;
      subscription.remove();
    };
  }, []);

  const glass =
    !reduced && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  return (
    <View pointerEvents="none" style={styles.capsule}>
      {glass ? (
        <GlassView
          colorScheme="light"
          glassEffectStyle="regular"
          tintColor={tabColors.tint}
          style={styles.material}
        />
      ) : (
        <View
          style={[
            styles.material,
            { backgroundColor: reduced ? tabColors.solid : tabColors.fallback },
          ]}
        />
      )}
      <View style={styles.rim} />
    </View>
  );
}

type TabIconProps = {
  color: ColorValue;
  name: IoniconName;
};

function TabIcon({ color, name }: TabIconProps) {
  return <Ionicons accessible={false} color={color} name={name} size={26} />;
}

function TabButton({
  children,
  style,
  ...props
}: ComponentProps<typeof PlatformPressable>) {
  return (
    <PlatformPressable
      {...props}
      pressOpacity={0.72}
      style={[style, styles.button]}
    >
      {props['aria-selected'] ? (
        <View pointerEvents="none" style={styles.selection} />
      ) : null}
      {children}
    </PlatformPressable>
  );
}

export default function TabsLayout() {
  return (
    <ChatSessionProvider>
      <TabsNavigator />
    </ChatSessionProvider>
  );
}

function TabsNavigator() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isWide, width } = useContentLayout();
  const chatSession = useChatSession();
  const chatBadge = formatChatBadge(chatSession.unreadCount);

  const safeInset = Math.max(insets.left, insets.right);
  const preferredMargin = Math.max(
    safeInset + 20,
    isWide ? (width - layout.contentMaxWidth) / 2 : 0,
  );
  const minimumWidth = (CHAT_ENABLED ? 5 : 4) * layout.minimumTouchTarget;
  const marginHorizontal = Math.max(
    safeInset,
    Math.min(preferredMargin, (width - minimumWidth) / 2),
  );
  const paddingBottom = Math.max(12, insets.bottom);
  const barLayout = {
    height: tabBarHeight + paddingBottom,
    paddingBottom,
    marginHorizontal,
  };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveBackgroundColor: 'transparent',
        tabBarActiveTintColor: tabColors.active,
        tabBarInactiveTintColor: tabColors.inactive,
        tabBarInactiveBackgroundColor: 'transparent',
        tabBarShowLabel: false,
        tabBarHideOnKeyboard: true,
        tabBarLabelPosition: 'below-icon',
        tabBarIconStyle: styles.icon,
        tabBarItemStyle: styles.item,
        tabBarButton: TabButton,
        tabBarBackground: () => <TabBarMaterial />,
        tabBarStyle: [styles.tabBar, barLayout, styles.overlay],
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          sceneStyle: { backgroundColor: homeColors.background },
          tabBarAccessibilityLabel: t('tabs.home'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon color={color} name={focused ? 'home' : 'home-outline'} />
          ),
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: t('tabs.journal'),
          tabBarAccessibilityLabel: t('tabs.journal'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon color={color} name={focused ? 'book' : 'book-outline'} />
          ),
        }}
      />
      <Tabs.Screen
        name="compose"
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.navigate('/posts/new');
          },
        }}
        options={{
          title: t('tabs.create'),
          tabBarAccessibilityLabel: t('posts.create.title'),
          tabBarIcon: () => (
            <Feather
              accessible={false}
              color={tabColors.inactive}
              name="plus"
              size={28}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          ...(CHAT_ENABLED ? {} : { href: null }),
          ...(chatBadge === undefined ? {} : { tabBarBadge: chatBadge }),
          title: t('tabs.chat'),
          tabBarAccessibilityLabel: t('tabs.chat'),
          // Keep the fixed composer above the bar and let the navigator reclaim its space on keyboard open.
          tabBarStyle: [styles.tabBar, barLayout],
          tabBarBadgeStyle: styles.chatBadge,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              color={color}
              name={
                focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'
              }
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarAccessibilityLabel: t('tabs.profile'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              color={color}
              name={focused ? 'person' : 'person-outline'}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: 'transparent',
    borderTopWidth: 0,
    paddingHorizontal: 0,
    elevation: 0,
    shadowOpacity: 0,
  },
  overlay: { position: 'absolute' },
  capsule: {
    height: tabBarHeight,
    borderRadius: tabBarHeight / 2,
    boxShadow: '0 3px 14px rgba(0,0,0,0.08)',
  },
  material: {
    ...StyleSheet.absoluteFill,
    borderRadius: tabBarHeight / 2,
  },
  rim: {
    ...StyleSheet.absoluteFill,
    borderRadius: tabBarHeight / 2,
    borderWidth: 1.5,
    borderColor: tabColors.rim,
  },
  selection: {
    ...StyleSheet.absoluteFill,
    top: 5,
    bottom: 5,
    left: 3,
    right: 3,
    borderRadius: 24,
    backgroundColor: tabColors.selected,
  },
  item: {
    flex: 1,
    minWidth: layout.minimumTouchTarget,
  },
  icon: { width: 28, height: 28 },
  button: {
    flex: 1,
    minHeight: layout.minimumTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
  },
  chatBadge: {
    backgroundColor: tabColors.badgeBackground,
    borderColor: tabColors.onBadge,
    borderWidth: StyleSheet.hairlineWidth,
    color: tabColors.onBadge,
    fontSize: 10,
    minWidth: 18,
  },
});
