import { Redirect } from 'expo-router';

// The tab press listener normally opens the editor before this route mounts.
export default function ComposeTab() {
  return <Redirect href="/posts/new" />;
}
