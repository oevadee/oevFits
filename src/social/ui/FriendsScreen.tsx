import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { Button, EmptyState, Screen, Segmented, Text, TextField } from '@/components';
import { useSyncStatus } from '@/sync';
import { spacing, useTheme } from '@/theme';

import { refreshUnseen } from '../activity/store';
import type { FriendEntry, Person, Relation } from '../friends/api';
import { nameOf } from '../friends/names';
import {
  acceptRequest, declineRequest, refreshFriends, removeFriend, sendRequest, useFriends, type ActionResult,
} from '../friends/store';
import { PROBLEM_WORDS } from '../problems';
import { FeedView } from './FeedView';
import { OwnProfileForm } from './OwnProfileForm';
import { PersonRow } from './PersonRow';
import { useSearch } from './useSearch';

export function FriendsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { configured, email } = useSyncStatus();
  const { account, friends, loading, problem } = useFriends();
  useEffect(() => {
    void refreshUnseen({ ifStale: true });
  }, []);

  if (email === null) {
    return (
      <Screen>
        <EmptyState
          title="Sign in to add friends"
          body="Friends find each other by username, which lives in your account."
          action={configured ? { label: 'Sign in', onPress: () => router.navigate('/sign-in') } : undefined}
        />
      </Screen>
    );
  }
  if (account === undefined) {
    return (
      <Screen>
        {problem && !loading ? (
          <EmptyState title="Your friends could not be loaded" body={PROBLEM_WORDS[problem]} action={{ label: 'Try again', onPress: () => void refreshFriends() }} />
        ) : (
          <ActivityIndicator color={colors.textMuted} accessibilityLabel="Loading your friends" style={styles.fill} />
        )}
      </Screen>
    );
  }
  if (account === null) {
    return (
      <Screen scroll style={styles.content}>
        <Text variant="title">Pick a username</Text>
        <Text color="textMuted">
          Friends find you by it, and see your name. They see only the outfits you choose to share, never your wardrobe.
        </Text>
        <OwnProfileForm />
      </Screen>
    );
  }
  return <Tabs username={account.username} friends={friends} loading={loading} problem={problem} />;
}

type Shown = 'feed' | 'friends';

/** The feed first. Requests waiting for an answer show on the Friends switch. */
function Tabs(props: Parameters<typeof FriendsList>[0]) {
  const [view, setView] = useState<Shown>('feed');
  const waiting = props.friends.filter(({ state }) => state === 'received').length;
  const switcher = (
    <Segmented
      label="Show"
      options={[
        { value: 'feed', label: 'Feed' },
        { value: 'friends', label: waiting > 0 ? `Friends (${waiting})` : 'Friends' },
      ]}
      value={view}
      onChange={setView}
    />
  );
  return view === 'feed' ? <FeedView header={switcher} /> : <FriendsList {...props} header={switcher} />;
}

function FriendsList({ username, friends, loading, problem, header }: {
  username: string; friends: FriendEntry[]; loading: boolean; problem: ReturnType<typeof useFriends>['problem'];
  header?: ReactNode;
}) {
  const { colors } = useTheme();
  const [typed, setTyped] = useState('');
  const [version, setVersion] = useState(0);
  const search = useSearch(typed, version);
  const [busy, setBusy] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const run = async (userId: string, task: (id: string) => Promise<ActionResult>) => {
    if (busy) return;
    setBusy(userId);
    setFailure(null);
    const result = await task(userId);
    setBusy(null);
    setVersion((value) => value + 1);
    if (result !== 'ok') setFailure(PROBLEM_WORDS[result]);
  };

  const confirmRemove = (person: Person) =>
    Alert.alert(`Remove ${nameOf(person)}?`, 'You stop seeing each other\u2019s outfits. They are not told.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void run(person.userId, removeFriend) },
    ]);

  const received = friends.filter(({ state }) => state === 'received');
  const sent = friends.filter(({ state }) => state === 'sent');
  const accepted = friends.filter(({ state }) => state === 'friend');

  const actionFor = (person: Person, relation: Relation): ReactNode => {
    const loadingThis = busy === person.userId;
    switch (relation) {
      case 'none':
        return <Button label="Add" variant="soft" accessibilityLabel={`Add ${nameOf(person)}`} onPress={() => void run(person.userId, sendRequest)} loading={loadingThis} />;
      case 'received':
        return <Button label="Accept" variant="soft" accessibilityLabel={`Accept ${nameOf(person)}`} onPress={() => void run(person.userId, acceptRequest)} loading={loadingThis} />;
      case 'sent':
        return <Text variant="caption" color="textMuted">Requested</Text>;
      case 'friend':
        return <Text variant="caption" color="textMuted">Friends</Text>;
    }
  };

  return (
    <ScrollView
      testID="friends"
      style={[styles.fill, { backgroundColor: colors.background }]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      automaticallyAdjustKeyboardInsets
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => void refreshFriends()} tintColor={colors.textMuted} />}
      contentContainerStyle={styles.content}
    >
      {header}
      <View style={styles.section}>
        <TextField
          accessibilityLabel="Find friends by username"
          placeholder="Find friends by username"
          returnKeyType="search"
          clearButtonMode="while-editing"
          value={typed}
          onChangeText={setTyped}
        />
        {search.ready ? (
          search.problem ? (
            <Text variant="caption" color="danger">{PROBLEM_WORDS[search.problem]}</Text>
          ) : search.hits.length === 0 ? (
            <Text variant="caption" color="textMuted">{search.searching ? 'Searching\u2026' : 'Nobody with that name yet.'}</Text>
          ) : (
            search.hits.map((hit) => (
              <PersonRow key={hit.userId} person={hit}>{actionFor(hit, hit.relation)}</PersonRow>
            ))
          )
        ) : (
          <Text variant="caption" color="textMuted">You are @{username}. Type three letters to see suggestions.</Text>
        )}
      </View>

      {failure ?? (problem && !loading) ? (
        <Text color="danger" accessibilityRole="alert">
          {failure ?? (problem ? PROBLEM_WORDS[problem] : '')}
        </Text>
      ) : null}

      {received.length > 0 ? (
        <Section title="Requests">
          {received.map((person) => (
            <PersonRow key={person.userId} person={person} note="wants to be friends">
              <Button label="Accept" variant="soft" accessibilityLabel={`Accept ${nameOf(person)}`} onPress={() => void run(person.userId, acceptRequest)} loading={busy === person.userId} />
              <Button label="Decline" accessibilityLabel={`Decline ${nameOf(person)}`} variant="quiet" onPress={() => void run(person.userId, declineRequest)} disabled={busy === person.userId} />
            </PersonRow>
          ))}
        </Section>
      ) : null}

      <Section title="Friends">
        {accepted.length === 0 ? (
          <Text color="textMuted">No friends yet. Search for their username above, and they accept your request.</Text>
        ) : (
          accepted.map((person) => (
            <PersonRow key={person.userId} person={person}>
              <Button label="Remove" accessibilityLabel={`Remove ${nameOf(person)}`} variant="quiet" onPress={() => confirmRemove(person)} disabled={busy === person.userId} />
            </PersonRow>
          ))
        )}
      </Section>

      {sent.length > 0 ? (
        <Section title="Waiting for an answer">
          {sent.map((person) => (
            <PersonRow key={person.userId} person={person} note="requested">
              <Button label="Cancel" accessibilityLabel={`Cancel the request to ${nameOf(person)}`} variant="quiet" onPress={() => void run(person.userId, removeFriend)} loading={busy === person.userId} />
            </PersonRow>
          ))}
        </Section>
      ) : null}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="heading">{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.xl },
  section: { gap: spacing.sm },
});
