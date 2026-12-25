import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createInstance } from 'i18next';
import React from 'react';
import ts from 'typescript';

import {
  CHAT_MESSAGE_GROUP_WINDOW_MS,
  isChatMessageConsecutive,
} from '../src/features/chat/chat-message-grouping.ts';

const [screen, list, english, chinese, memberModal] = await Promise.all([
  readFile(
    new URL('../src/features/chat/chat-screen.tsx', import.meta.url),
    'utf8',
  ),
  readFile(
    new URL(
      '../src/features/chat/components/production-chat-message-list.tsx',
      import.meta.url,
    ),
    'utf8',
  ),
  readFile(
    new URL('../src/i18n/locales/en.json', import.meta.url),
    'utf8',
  ).then(JSON.parse),
  readFile(
    new URL('../src/i18n/locales/zh-HK.json', import.meta.url),
    'utf8',
  ).then(JSON.parse),
  readFile(
    new URL(
      '../src/features/chat/components/chat-members-modal.tsx',
      import.meta.url,
    ),
    'utf8',
  ),
]);

assert.match(screen, /numberOfLines=\{1\}[\s\S]*\{chatTitle\}/u);
assert.match(screen, /ellipsizeMode="tail"/u);
assert.match(screen, /chat\.live\.header\.memberCount/u);
assert.doesNotMatch(
  screen,
  /currentPet|activePet|selectedPet|PetSwitcherModal|PetAvatar|isSwitcherOpen|petSelector|chevron-down|switchPet|switchHint|familyPets|\/pets\/new/u,
);
assert.match(screen, /const chatTitle = t\('chat\.live\.header\.title'\)/u);
assert.match(screen, /const familyId = familyState\.currentFamilyId/u);
// Both siblings reset on family changes, but must never share a React key.
assert.match(
  screen,
  /<ProductionChatMessageList\b[\s\S]*?key=\{`messages:\$\{familyId\}`\}/u,
);
assert.match(screen, /<ProductionChatComposer\b[\s\S]*?key=\{familyId\}/u);
assert.match(screen, /count: members\.length/u);
for (const source of [screen, memberModal]) {
  assert.doesNotMatch(
    source,
    /familyName|familyLabel|familyId\.slice|family\.lifecycle\.emptyFamily/u,
  );
}
assert.equal(chinese.chat.live.header.title, '家庭聊天室');
assert.equal(english.chat.live.header.title, 'Family Chat');
assert.equal(chinese.chat.live.header.memberCount_other, '{{count}} 位家人');
assert.equal(
  english.chat.live.header.memberCount_other,
  '{{count}} family members',
);
for (const resources of [english, chinese]) {
  assert.equal(resources.chat.live.header.subtitle_one, undefined);
  assert.equal(resources.chat.live.header.subtitle_other, undefined);
  assert.doesNotMatch(resources.chat.live.members.body_one, /\{\{name\}\}/u);
  assert.doesNotMatch(resources.chat.live.members.body_other, /\{\{name\}\}/u);
}

// Render the actual Header JSX and its title declaration. Native
// primitives are inert tags; no App render, query, navigation or device runs.
function extractHeader(source, filename) {
  const parsed = ts.createSourceFile(
    filename,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  let header;
  let titleDeclaration;
  function visit(node) {
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText(parsed) === 'chatTitle'
    )
      titleDeclaration = node.getText(parsed);
    if (
      ts.isJsxElement(node) &&
      node.openingElement.attributes.properties.some(
        (attribute) =>
          ts.isJsxAttribute(attribute) &&
          attribute.name.getText(parsed) === 'style' &&
          attribute.initializer &&
          ts.isJsxExpression(attribute.initializer) &&
          attribute.initializer.expression?.getText(parsed) === 'styles.header',
      )
    )
      header = node.getText(parsed);
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  assert.ok(header, `${filename} Header must exist`);
  return { header, titleDeclaration };
}
const { header, titleDeclaration } = extractHeader(screen, 'chat-screen.tsx');
const { header: modalHeader } = extractHeader(
  memberModal,
  'chat-members-modal.tsx',
);
assert.ok(titleDeclaration);
const compiled = ts.transpileModule(
  `function renderHeader(familyState, members, t, isSubscribed, setIsMembersOpen, styles, membersQuery = {data:members}, accessLost=false) {
    const ${titleDeclaration};
    return (${header});
  }
  function renderMembersHeader(members, t, onClose, styles) {
    return (${modalHeader});
  }`,
  {
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  },
).outputText;
const { renderHeader, renderMembersHeader } = new Function(
  'React',
  'View',
  'AppText',
  'Pressable',
  'Ionicons',
  'IconButton',
  'chatColors',
  `${compiled}\nreturn { renderHeader, renderMembersHeader };`,
)(React, 'View', 'AppText', 'Pressable', 'Ionicons', 'IconButton', {
  text: '#171717',
});
function descendants(node) {
  if (Array.isArray(node)) return node.flatMap(descendants);
  if (!React.isValidElement(node)) return [];
  return [node, ...descendants(node.props.children)];
}
const familyId = 'abcdef12-1111-4111-8111-111111111111';
for (const [language, resources, expectedTitle] of [
  ['zh-HK', chinese, '家庭聊天室'],
  ['en', english, 'Family Chat'],
]) {
  const translator = createInstance();
  await translator.init({
    lng: language,
    resources: { [language]: { translation: resources } },
  });
  let opened;
  const render = (petId, count = 2, subscribed = true, id = familyId) => {
    const state = { currentFamilyId: id, currentPetId: petId };
    Object.defineProperty(state, 'currentPet', {
      get: () => {
        throw new Error('Header must never read the current Pet');
      },
    });
    return descendants(
      renderHeader(
        state,
        Array.from({ length: count }, (_, index) => ({
          userId: `member-${index}`,
        })),
        translator.t,
        subscribed,
        (value) => {
          opened = value;
        },
        { titleCopy: 'title-copy' },
      ),
    );
  };
  const texts = (nodes) =>
    nodes
      .filter((node) => node.type === 'AppText')
      .map((node) => node.props.children);
  const mochi = render('Mochi');
  assert.deepEqual(texts(mochi), [
    expectedTitle,
    language === 'en' ? '2 family members' : '2 位家人',
  ]);
  assert.deepEqual(
    texts(render('Test')),
    texts(mochi),
    'Pet switch must not change Header identity',
  );
  assert.deepEqual(
    texts(render(null)),
    texts(mochi),
    'zero-Pet Family retains the same Header',
  );
  assert.equal(
    texts(render(null, 1))[1],
    language === 'en' ? '1 family member' : '1 位家人',
  );
  assert.equal(
    texts(render(null, 0))[1],
    language === 'en' ? '0 family members' : '0 位家人',
  );
  assert.equal(
    texts(render(null, 2, true, 'ffeeddcc-other-family'))[1],
    texts(mochi)[1],
    'Header exposes no Family identifier',
  );
  const title = mochi.find((node) => node.props.accessibilityRole === 'header');
  assert.equal(title.props.variant, 'title3');
  const subtitle = mochi.filter((node) => node.type === 'AppText')[1];
  assert.equal(subtitle.props.variant, 'caption');
  assert.equal(subtitle.props.tone, 'secondary');
  assert.doesNotMatch(
    texts(mochi).join(' '),
    /abcdef12|111111111111|Mochi|Test/u,
  );
  for (const count of [0, 1, 2]) {
    const modalTexts = texts(
      descendants(
        renderMembersHeader(
          Array.from({ length: count }, () => ({})),
          translator.t,
          () => {},
          {},
        ),
      ),
    );
    assert.deepEqual(modalTexts, [
      language === 'en' ? 'Family members' : '家庭成員',
      language === 'en'
        ? `${count} family member${count === 1 ? '' : 's'} can access this chat.`
        : `${count} 位家人可進入家庭聊天室。`,
    ]);
    assert.doesNotMatch(
      modalTexts.join(' '),
      /abcdef12|111111111111|Mochi|Test/u,
    );
  }
  const titleCopy = mochi.find((node) => node.props.style === 'title-copy');
  assert.equal(titleCopy.type, 'View');
  assert.equal(
    titleCopy.props.onPress,
    undefined,
    'Header title must not trigger a selector',
  );
  const buttons = mochi.filter((node) => node.type === 'Pressable');
  assert.equal(buttons.length, 1, 'only the members button remains');
  assert.equal(
    buttons[0].props.accessibilityLabel,
    translator.t('chat.live.header.members'),
  );
  assert.equal(buttons[0].props.disabled, false);
  buttons[0].props.onPress();
  assert.equal(opened, true, 'members button still opens members');
  assert.equal(
    render(null, 2, false).find((node) => node.type === 'Pressable').props
      .disabled,
    true,
  );
  const icon = mochi.find((node) => node.type === 'Ionicons');
  assert.equal(icon.props.name, 'people-outline');
  assert.equal(icon.props.color, '#171717');
  assert.equal(icon.props.size, 22);
}

assert.match(list, /member\?\.displayName/u);
assert.doesNotMatch(list, /member\?\.role|member\.role/u);
assert.match(list, /!isOwn && !consecutive/u);
assert.match(list, /consecutive && styles\.consecutiveRow/u);
assert.match(list, /consecutive \? \([\s\S]*styles\.avatarSpacer/u);

const message = (senderId, createdAt) => ({
  created_at: createdAt,
  sender_id: senderId,
});
const first = message('member-a', '2026-09-11T02:00:00.000Z');
assert.equal(
  isChatMessageConsecutive(
    message('member-a', '2026-09-11T02:04:59.000Z'),
    first,
  ),
  true,
);
assert.equal(
  isChatMessageConsecutive(
    message(
      'member-a',
      new Date(
        new Date(first.created_at).getTime() + CHAT_MESSAGE_GROUP_WINDOW_MS,
      ).toISOString(),
    ),
    first,
  ),
  true,
);
assert.equal(
  isChatMessageConsecutive(
    message('member-a', '2026-09-11T02:05:00.001Z'),
    first,
  ),
  false,
);
assert.equal(
  isChatMessageConsecutive(
    message('member-b', '2026-09-11T02:01:00.000Z'),
    first,
  ),
  false,
);
assert.equal(
  isChatMessageConsecutive(
    message('member-a', '2026-09-10T16:01:00.000Z'),
    message('member-a', '2026-09-10T15:59:00.000Z'),
  ),
  false,
);
assert.equal(
  isChatMessageConsecutive(
    message('current-user', '2026-09-11T02:02:00.000Z'),
    message('current-user', '2026-09-11T02:01:00.000Z'),
  ),
  true,
);

assert.match(list, /onLongPress=\{\(\) =>/u);
assert.match(list, /Haptics\.selectionAsync/u);
assert.match(list, /accessibilityActions=\{actions\}/u);
assert.doesNotMatch(list, /name="ellipsis-horizontal"/u);
assert.match(
  list,
  /onPress=\{canRetry \? \(\) => requestAction\(item\) : undefined\}/u,
);
assert.match(
  list,
  /const canDelete = !item\.optimistic && \(isOwn \|\| canModerate\)/u,
);
assert.match(list, /const canEdit = !item\.optimistic && isOwn/u);
assert.match(list, /canEdit=\{targetCanEdit\}/u);
assert.match(list, /canDelete=\{targetCanDelete\}/u);

assert.match(list, /useContentLayout\('modal'\)/u);
assert.match(list, /animationType=\{isWide \? 'fade' : 'slide'\}/u);
assert.match(list, /isWide && styles\.actionOverlayWide/u);
assert.match(list, /contentStyles\.modal/u);
assert.match(list, /accessibilityViewIsModal/u);
assert.match(list, /minHeight: 56/u);
assert.match(list, /cancel && styles\.cancelAction/u);
assert.match(list, /destructive \? lightColors\.error/u);

console.log(
  'PASS: actual bilingual Chat title/count-only subtitle and member modal; no Family identifiers or Pet selector; Pet switch and zero Pet retain Header; title3/caption hierarchy, members action/icon/disabled state, truncation and accessibility retained.',
);
console.log(
  'PASS: five-minute, sender, and local-date message grouping boundaries.',
);
console.log(
  'PASS: own/member/owner actions remain permission-scoped and accessible.',
);
console.log('PASS: long press replaces permanent message action affordances.');
console.log('PASS: iPhone sheet and iPad centered action modal variants.');

// Exercise the production list callbacks without mounting a native screen.
const { outputText } = ts.transpileModule(list, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
});
const modules = {
  react: {
    useCallback: (fn) => fn,
    useRef: (current) => ({ current }),
    useState: (value) => [value, () => {}],
    useEffect: () => {},
  },
  'react/jsx-runtime': await import('react/jsx-runtime'),
  'react-native': {
    Platform: { OS: 'ios' },
    StyleSheet: { create: (s) => s },
    FlatList: 'FlatList',
    View: 'View',
    Pressable: 'Pressable',
  },
  'react-i18next': {
    useTranslation: () => ({ i18n: { language: 'en' }, t: (key) => key }),
  },
  '@expo/vector-icons/Ionicons': { default: 'Icon' },
  '@/components/app-text': { AppText: 'AppText' },
  '@/components/avatar': { Avatar: 'Avatar' },
  '@/components/content-container': { contentStyles: {} },
  '@/features/family/historical-actor': {
    resolveHistoricalActorDisplayName: ({ displayName }) => displayName,
  },
  '@/features/media/storage-signed-url': {
    createStorageImageSource: () => null,
  },
  '@/theme': { lightColors: {}, radius: {}, spacing: {} },
  '../chat-colors': { chatColors: {} },
  '../chat-message-grouping': { isChatMessageConsecutive },
  '../chat-date': {
    formatChatTime: (date) => date.slice(11, 16),
    getChatDateOnly: (date) => date.slice(0, 10),
    formatChatDateLabel: () => 'Today',
  },
};
const chat = {};
new Function('require', 'exports', outputText)((id) => modules[id] ?? {}, chat);
const rows = [
  { ...first, id: 'a', body: 'Hello' },
  {
    ...first,
    id: 'b',
    body: '長文\n'.repeat(600),
    created_at: '2026-09-11T02:01:00.000Z',
  },
  {
    ...first,
    id: 'c',
    sender_id: 'me',
    body: 'Retry',
    optimistic: true,
    deliveryState: 'failed',
  },
  {
    ...first,
    id: 'd',
    sender_id: 'me',
    body: 'Sending',
    optimistic: true,
    deliveryState: 'sending',
  },
];
let retried, visible;
let jumps = 0,
  loads = 0;
const props = chat.ProductionChatMessageList({
  messages: rows,
  currentUserId: 'me',
  members: [{ userId: 'member-a', displayName: 'Alex' }],
  isChatActive: true,
  hasEarlier: true,
  earlierFailed: true,
  onLoadEarlier: () => loads++,
  onRetry: (item) => {
    retried = item;
  },
  onVisibleMessageChange: (id) => {
    visible = id;
  },
}).props.children[0].props;
const rendered = rows.map((item, index) =>
  descendants(props.renderItem({ item, index })),
);
const pressable = (index) =>
  rendered[index].find((node) => node.type === 'Pressable').props;
assert.equal(rendered[0].filter((node) => node.type === 'Avatar').length, 1);
assert.equal(rendered[1].filter((node) => node.type === 'Avatar').length, 0);
assert.equal(
  pressable(1).accessibilityLabel,
  'Alex, ' + rows[1].body + ', 02:01',
);
assert.equal(
  rendered[1].find((node) => node.props.children === rows[1].body).props
    .numberOfLines,
  undefined,
);
assert.match(pressable(2).accessibilityLabel, /02:00, chat.live.sendFailed/);
pressable(2).onPress();
assert.equal(retried, rows[2]);
assert.match(pressable(3).accessibilityLabel, /chat.live.sending/);
assert.deepEqual(pressable(3).accessibilityActions, []);
props.onViewableItemsChanged({ viewableItems: rows.map((item) => ({ item })) });
assert.equal(visible, 'b', 'optimistic rows cannot advance the read cursor');
props.ref.current = { scrollToEnd: () => jumps++ };
props.onLayout();
assert.equal(jumps, 1);
assert.equal(props.maintainVisibleContentPosition.minIndexForVisible, 0);
assert.ok(
  descendants(props.ListHeaderComponent).some(
    (node) => node.props.children === 'chat.live.retryEarlier',
  ),
);
props.ListHeaderComponent.props.onPress();
assert.equal(loads, 1);
props.onContentSizeChange();
props.onLayout();
assert.equal(
  jumps,
  1,
  'prepending history and resizing must preserve the anchor',
);
props.onScrollEndDrag({
  nativeEvent: {
    contentSize: { height: 1200 },
    layoutMeasurement: { height: 500 },
    contentOffset: { y: 700 },
  },
});
props.onLayout();
assert.equal(
  jumps,
  2,
  'follow the newest message again after returning to the bottom',
);
const composer = await readFile(
  new URL(
    '../src/features/chat/components/production-chat-composer.tsx',
    import.meta.url,
  ),
  'utf8',
);
assert.match(composer, /submitBehavior="newline"/);
assert.match(composer, /!disabled && trimmedDraft.length > 0/);
assert.match(composer, /if \(onSend\(trimmedDraft\)\) setDraft\(''\)/);
assert.doesNotMatch(composer, /useSafeAreaInsets|KeyboardAvoidingView/);
assert.match(
  screen,
  /messages.length === 0[\s\S]*chat.live.singleMember.title[\s\S]*chat.live.empty.title/,
);
console.log(
  'PASS: chat grouping, long text, delivery, retry, visible cursor, history anchor, composer and empty states.',
);
