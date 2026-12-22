import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView, ScrollView, StyleSheet, View,
  type ScrollViewInstance, type TextInputInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, StepHeader, Text, TextField } from '@/components';
import { spacing, useTheme } from '@/theme';

import { resetPassword, signIn, signUp, useSyncStatus, type ResetResult, type SignInResult, type SignUpResult } from '..';

const PROBLEMS: Record<Exclude<SignInResult, 'ok'>, string> = {
  'wrong-password': 'The email or password is not right.',
  offline: 'No connection. Check the internet on this iPhone and try again.',
  unavailable:
    'The cloud does not answer. Your project may be paused. Resume it at supabase.com, then try again.',
  'other-account':
    'The clothes on this phone belong to another account, and this one already has its own wardrobe. Sign in with the account you used before.',
};

const SIGN_UP_PROBLEMS: Record<Exclude<SignUpResult, 'ok' | 'confirm'>, string> = {
  ...PROBLEMS,
  exists: 'There is an account with this email already. Sign in instead.',
  'weak-password': 'Choose a longer password, of at least 8 characters.',
  'bad-email': 'That email address does not look right.',
  closed: 'oevFits takes no new accounts right now.',
};

const RESET_PROBLEMS: Record<Exclude<ResetResult, 'sent'>, string> = {
  offline: PROBLEMS.offline,
  unavailable: 'The email could not be sent. Try again later.',
  'bad-email': SIGN_UP_PROBLEMS['bad-email'],
  'too-many': 'Too many emails were asked for just now. Wait a while, then try again.',
};

/** `welcome`: the first screen of the app, before anyone is signed in. There is no way around it. */
export function SignInScreen({ welcome = false }: { welcome?: boolean }) {
  const { colors } = useTheme();
  const router = useRouter();
  // Still known when the sign-in has expired.
  const known = useSyncStatus().knownEmail ?? '';
  const [email, setEmail] = useState(known);
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [typing, setTyping] = useState(false);
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // State updates too late to stop a second tap in the same frame.
  const busy = useRef(false);
  const emailInput = useRef<TextInputInstance>(null);
  const passwordInput = useRef<TextInputInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  const leave = () => {
    setPassword('');
    if (!welcome && router.canGoBack()) router.back();
    else router.replace('/');
  };

  const submit = async () => {
    if (busy.current) return;
    if (!email.trim()) return emailInput.current?.focus();
    if (!password) return passwordInput.current?.focus();
    busy.current = true;
    setSending(true);
    setProblem(null);
    // The error itself is never logged: it could hold what was typed.
    setNotice(null);
    if (creating) {
      const created = await signUp(email.trim(), password).catch(() => 'unavailable' as const);
      busy.current = false;
      setSending(false);
      if (created === 'confirm') {
        setCreating(false);
        setPassword('');
        return setNotice('Almost there. Open the link in the email we sent you, then sign in here.');
      }
      if (created !== 'ok') return setProblem(SIGN_UP_PROBLEMS[created]);
      return leave();
    }
    const result = await signIn(email.trim(), password).catch(() => 'unavailable' as const);
    busy.current = false;
    setSending(false);
    if (result !== 'ok') return setProblem(PROBLEMS[result]);
    // Syncing has already started.
    leave();
  };

  const forgot = async () => {
    if (busy.current) return;
    if (!email.trim()) {
      setNotice(null);
      setProblem('Type your email first, then tap Forgot password.');
      return emailInput.current?.focus();
    }
    busy.current = true;
    setSending(true);
    setProblem(null);
    setNotice(null);
    const result = await resetPassword(email.trim()).catch(() => 'unavailable' as const);
    busy.current = false;
    setSending(false);
    if (result !== 'sent') return setProblem(RESET_PROBLEMS[result]);
    setPassword('');
    // The same words for every email, so that nobody learns who has an account.
    setNotice('If there is an account with this email, a link is on its way. Choose a new password there, then sign in here.');
  };

  const keyboard = { onFocus: () => setTyping(true), onBlur: () => setTyping(false), editable: !sending };

  return (
    // Covers the whole screen, as it compares its own place with that of the keyboard.
    <KeyboardAvoidingView behavior="padding" style={[styles.fill, { backgroundColor: colors.background }]}>
      <StepHeader
        title={creating ? 'Create an account' : welcome ? 'Welcome to oevFits' : 'Sign in'}
        left={welcome ? undefined : <Button label="Cancel" variant="quiet" onPress={leave} disabled={sending} />}
      />
      <ScrollView
        ref={scroll}
        // With large text, the problem could be below the keyboard.
        onContentSizeChange={() => problem && scroll.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.content}
      >
        {welcome ? (
          <Text color="textMuted">
            Sign in to keep your wardrobe in your account. It works offline afterwards, and a new phone gets
            everything back.
          </Text>
        ) : null}
        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <TextField
            {...keyboard}
            ref={emailInput}
            accessibilityLabel="Email"
            autoFocus={!known}
            textContentType="username"
            keyboardType="email-address"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordInput.current?.focus()}
            value={email}
            onChangeText={setEmail}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <View style={styles.password}>
            <TextField
              {...keyboard}
              ref={passwordInput}
              accessibilityLabel="Password"
              autoFocus={!!known}
              textContentType={creating ? 'newPassword' : 'password'}
              secureTextEntry={!visible}
              returnKeyType="go"
              submitBehavior="submit"
              onSubmitEditing={() => void submit()}
              value={password}
              onChangeText={setPassword}
              style={styles.grow}
            />
            <Button
              label={visible ? 'Hide' : 'Show'}
              accessibilityLabel={visible ? 'Hide password' : 'Show password'}
              variant="quiet"
              onPress={() => setVisible(!visible)}
            />
          </View>
        </View>
        {problem ? (
          <Text color="danger" accessibilityRole="alert">
            {problem}
          </Text>
        ) : notice ? (
          <Text accessibilityRole="alert">{notice}</Text>
        ) : null}
        {creating ? null : (
          <Button label="Forgot password?" variant="quiet" onPress={() => void forgot()} disabled={sending} />
        )}
        <Button
          label={creating ? 'I have an account' : 'Create an account'}
          variant="quiet"
          onPress={() => {
            setCreating(!creating);
            setProblem(null);
            setNotice(null);
          }}
          disabled={sending}
        />
      </ScrollView>
      {/* Above the keyboard there is no home bar to stay away from. */}
      <SafeAreaView edges={typing ? [] : ['bottom']} style={styles.footer}>
        <Button
          label={creating ? 'Create account' : 'Sign in'}
          onPress={() => void submit()}
          loading={sending}
          disabled={!sending && (!email.trim() || !password)}
        />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.lg },
  field: { gap: spacing.sm },
  label: { fontWeight: '600' },
  password: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  grow: { flex: 1 },
  footer: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
});
