import { useContentLayout } from '@/components/content-container';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Tabs, useRouter } from 'expo-router';
import { PlatformPressable } from 'expo-router/react-navigation';
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { CHAT_ENABLED } from '@/config/features';
import {
  ChatSessionProvider,
  useChatSession,
} from '@/features/chat/chat-session-provider';
import { formatChatBadge } from '@/features/chat/chat-presentation';
import { lightColors, layout } from '@/theme';
import { homeColors, tabColors } from '@/theme/home-and-tabs';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const capsuleHeight = 64;
const capsuleTopInset = 4;
const crestHeight = 12;
const crestWidth = 104;
const createButtonLift = 12;
const createIconSize = 52;

type TabIconProps = {
  color: ColorValue;
  name: IoniconName;
};

function TabIcon({ color, name }: TabIconProps) {
  return <Ionicons accessible={false} color={color} name={name} size={24} />;
}

function TabButton({
  children,
  createSize,
  style,
  ...props
}: ComponentProps<typeof PlatformPressable> & { createSize?: number }) {
  return (
    <PlatformPressable
      {...props}
      pressOpacity={0.72}
      style={[
        style,
        styles.button,
        createSize !== undefined && {
          justifyContent: 'flex-start',
          paddingHorizontal: 0,
          paddingTop:
            crestHeight + capsuleHeight / 2 - createButtonLift - createSize / 2,
        },
      ]}
    >
      {createSize === undefined && props['aria-selected'] ? (
        <View pointerEvents="none" style={styles.selection} />
      ) : null}
      {children}
    </PlatformPressable>
  );
}

function TabBarBackground({
  inset,
  bottom,
  createCenter,
  backgroundColor,
}: {
  inset: number;
  bottom: number;
  createCenter: number;
  backgroundColor: ColorValue;
}) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor }]}>
      <View style={[styles.capsule, { left: inset, right: inset, bottom }]} />
      <Image
        accessible={false}
        source={require('../../../assets/tabs/create-crest.svg')}
        contentFit="fill"
        style={[styles.crest, { start: createCenter - crestWidth / 2 }]}
      />
    </View>
  );
}

function CreateTabIcon({ size }: { size: number }) {
  return (
    <View
      style={[
        styles.createIcon,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Image
        accessible={false}
        source={require('../../../assets/tabs/create-plus.svg')}
        style={styles.plus}
      />
    </View>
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
  const { isWide, width, fontScale } = useContentLayout();
  const chatSession = useChatSession();
  const chatBadge = formatChatBadge(chatSession.unreadCount);

  const safeInset = Math.max(insets.left, insets.right);
  const preferredInset = Math.max(
    safeInset + 16,
    isWide ? (width - layout.contentMaxWidth) / 2 : 16,
  );
  const visibleSlots = CHAT_ENABLED ? 5 : 4;
  const paddingHorizontal = Math.max(
    safeInset,
    Math.min(
      preferredInset + 6,
      (width - visibleSlots * layout.minimumTouchTarget) / 2,
    ),
  );
  const inset = Math.min(preferredInset, paddingHorizontal);
  const bottom = insets.bottom + 8;
  const height =
    capsuleHeight +
    Math.max(0, fontScale - 1) * 28 +
    bottom +
    capsuleTopInset +
    crestHeight;
  const slotWidth = (width - 2 * paddingHorizontal) / visibleSlots;
  // Keep the full visible circle inside the tappable slot in compact windows.
  const createSize = Math.min(createIconSize, slotWidth);
  const renderBackground = (backgroundColor: ColorValue) => (
    <TabBarBackground
      backgroundColor={backgroundColor}
      bottom={bottom}
      createCenter={paddingHorizontal + 2.5 * slotWidth}
      inset={inset}
    />
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveBackgroundColor: 'transparent',
        tabBarActiveTintColor: tabColors.onSelected,
        tabBarInactiveTintColor: tabColors.inactive,
        tabBarAllowFontScaling: true,
        tabBarHideOnKeyboard: true,
        tabBarLabelPosition: 'below-icon',
        tabBarLabel: ({ children, color }) => (
          <Text numberOfLines={2} style={[styles.label, { color }]}>
            {children}
          </Text>
        ),
        tabBarItemStyle: styles.item,
        tabBarButton: TabButton,
        tabBarBackground: () => renderBackground(lightColors.background),
        tabBarStyle: [
          styles.tabBar,
          { height, paddingBottom: bottom, paddingHorizontal },
        ],
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.home'),
          sceneStyle: { backgroundColor: homeColors.background },
          tabBarBackground: () => renderBackground(homeColors.background),
          tabBarAccessibilityLabel: t('tabs.home'),
          tabBarIcon: ({ color }) => (
            <TabIcon color={color} name="home-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: t('tabs.journal'),
          tabBarAccessibilityLabel: t('tabs.journal'),
          tabBarIcon: ({ color }) => (
            <TabIcon color={color} name="book-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="create"
        listeners={{
          tabPress: (event) => {
            event.preventDefault();
            router.navigate('/posts/new');
          },
        }}
        options={{
          title: t('tabs.create'),
          tabBarAccessibilityLabel: t('posts.create.title'),
          tabBarButton: (props) => (
            <TabButton {...props} createSize={createSize} />
          ),
          tabBarItemStyle: [styles.item, styles.createItem],
          tabBarIcon: () => <CreateTabIcon size={createSize} />,
          tabBarIconStyle: { width: createSize, height: createSize },
          tabBarLabel: () => null,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          ...(CHAT_ENABLED ? {} : { href: null }),
          ...(chatBadge === undefined ? {} : { tabBarBadge: chatBadge }),
          title: t('tabs.chat'),
          tabBarAccessibilityLabel: t('tabs.chat'),
          tabBarBadgeStyle: styles.chatBadge,
          tabBarIcon: ({ color }) => (
            <TabIcon color={color} name="chatbubble-ellipses-outline" />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarAccessibilityLabel: t('tabs.profile'),
          tabBarIcon: ({ color }) => (
            <TabIcon color={color} name="person-outline" />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    borderTopWidth: 0,
    elevation: 0,
    paddingTop: capsuleTopInset,
  },
  capsule: {
    position: 'absolute',
    top: capsuleTopInset + crestHeight,
    backgroundColor: tabColors.surface,
    borderRadius: 44,
    borderCurve: 'continuous',
    shadowColor: '#171717',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.07,
    shadowRadius: 12,
    elevation: 2,
  },
  crest: {
    position: 'absolute',
    top: capsuleTopInset,
    width: crestWidth,
    height: crestHeight + 1,
    zIndex: 1,
  },
  item: {
    flex: 1,
    minWidth: layout.minimumTouchTarget,
    marginTop: crestHeight,
  },
  createItem: { marginTop: 0 },
  button: {
    flex: 1,
    minHeight: layout.minimumTouchTarget,
    borderRadius: 32,
    justifyContent: 'center',
    padding: 0,
    paddingHorizontal: 1,
    gap: 3,
  },
  selection: {
    position: 'absolute',
    top: 5,
    bottom: 5,
    left: '6%',
    right: '6%',
    backgroundColor: tabColors.selected,
    borderRadius: 32,
    borderCurve: 'continuous',
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: '100%',
  },
  chatBadge: {
    backgroundColor: tabColors.selected,
    borderColor: tabColors.onSelected,
    borderWidth: StyleSheet.hairlineWidth,
    color: tabColors.onSelected,
    fontSize: 10,
    minWidth: 18,
  },
  createIcon: {
    alignItems: 'center',
    backgroundColor: tabColors.selected,
    justifyContent: 'center',
  },
  plus: { width: 28, height: 28 },
});
