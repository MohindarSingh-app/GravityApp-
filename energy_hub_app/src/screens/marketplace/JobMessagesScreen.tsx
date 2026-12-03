import React, { useCallback, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from '../../components/AppButton';
import { AppHeader, goBackOrHome } from '../../components/AppHeader';
import { registerThemeStyles, theme } from '../../components/theme';
import { apiService } from '../../services/api';
import { useUserPreferences } from '../../providers/UserPreferencesProvider';

type Message = {
  id: number;
  senderType: 'customer' | 'partner';
  body: string;
  createdAt: string;
  mine: boolean;
};

interface JobMessagesScreenProps {
  route: { params: { jobId: number; job?: { referenceId?: string; title?: string } } };
  navigation: any;
}

export const JobMessagesScreen: React.FC<JobMessagesScreenProps> = ({ route, navigation }) => {
  const { colors } = useUserPreferences();
  const { jobId, job } = route.params;
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [canSend, setCanSend] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockedByOther, setBlockedByOther] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const response = await apiService.listJobMessages(jobId);
      const data = response.data;
      setMessages(data?.messages || []);
      setCanSend(!!data?.canSend);
      setBlockedByMe(!!data?.blockedByMe);
      setBlockedByOther(!!data?.blockedByOther);
      setError('');
    } catch (loadError: any) {
      setError(loadError.response?.data?.message || 'Messages could not be loaded.');
    }
  }, [jobId]);

  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]));

  const send = async () => {
    const body = draft.trim();
    if (!body) return;
    setWorking(true);
    setError('');
    try {
      await apiService.sendJobMessage(jobId, body);
      setDraft('');
      await load();
    } catch (sendError: any) {
      setError(sendError.response?.data?.message || 'Message could not be sent.');
    } finally {
      setWorking(false);
    }
  };

  const toggleBlock = () => {
    Alert.alert(
      blockedByMe ? 'Unblock conversation?' : 'Block conversation?',
      blockedByMe ? 'Messages from this job will be allowed again.' : 'Neither party will be able to send more messages.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: blockedByMe ? 'Unblock' : 'Block',
          style: blockedByMe ? 'default' : 'destructive',
          onPress: async () => {
            try {
              await apiService.setJobConversationBlocked(jobId, !blockedByMe);
              await load();
            } catch (blockError: any) {
              setError(blockError.response?.data?.message || 'Conversation setting could not be changed.');
            }
          },
        },
      ],
    );
  };

  const report = async () => {
    try {
      await apiService.reportJobConversation(jobId, 'Inappropriate or off-platform contact request');
      Alert.alert('Report submitted', 'The conversation has been reported for review.');
    } catch (reportError: any) {
      setError(reportError.response?.data?.message || 'The report could not be submitted.');
    }
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title="Job messages"
        subtitle={job?.referenceId || `Job #${jobId}`}
        onBack={() => goBackOrHome(navigation)}
      />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Text style={styles.privacy}>
          Keep job communication here. Personal phone numbers and off-platform contact details are blocked.
        </Text>
        <ScrollView contentContainerStyle={styles.messages}>
          {messages.map((message) => (
            <View key={message.id} style={[styles.bubble, message.mine ? styles.mine : styles.theirs]}>
              <Text style={styles.sender}>{message.mine ? 'You' : 'Customer'}</Text>
              <Text style={styles.message}>{message.body}</Text>
              <Text style={styles.time}>{new Date(message.createdAt).toLocaleString()}</Text>
            </View>
          ))}
          {!messages.length ? <Text style={styles.empty}>No messages yet. Send a job update to begin.</Text> : null}
        </ScrollView>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {blockedByOther ? <Text style={styles.disabled}>The other participant has blocked this conversation.</Text> : null}
        {blockedByMe ? <Text style={styles.disabled}>You blocked this conversation.</Text> : null}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          editable={canSend && !working}
          maxLength={2000}
          multiline
          placeholder="Write a job message"
          placeholderTextColor={theme.colors.secondaryText}
          style={styles.input}
        />
        <View style={styles.actions}>
          <AppButton title="Send" onPress={send} loading={working} disabled={!canSend || !draft.trim()} style={styles.action} />
          <AppButton title={blockedByMe ? 'Unblock' : 'Block'} onPress={toggleBlock} variant="outline" style={styles.action} />
          <AppButton title="Report" onPress={report} variant="outline" style={styles.action} />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const build_styles = () => StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.primaryBackground },
  flex: { flex: 1, padding: theme.spacing.md },
  privacy: { color: theme.colors.secondaryText, fontSize: 12, lineHeight: 18, marginBottom: theme.spacing.sm },
  messages: { flexGrow: 1, gap: theme.spacing.sm, paddingBottom: theme.spacing.md },
  bubble: { maxWidth: '88%', padding: theme.spacing.sm, borderRadius: theme.borderRadius.md },
  mine: { alignSelf: 'flex-end', backgroundColor: theme.colors.primaryLight },
  theirs: { alignSelf: 'flex-start', backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  sender: { color: theme.colors.brandInk, fontSize: 11, fontWeight: '800', marginBottom: 3 },
  message: { color: theme.colors.mainText, fontSize: 13, lineHeight: 18 },
  time: { color: theme.colors.secondaryText, fontSize: 10, marginTop: 4 },
  empty: { color: theme.colors.secondaryText, fontSize: 13, textAlign: 'center', marginTop: theme.spacing.lg },
  input: { minHeight: 46, maxHeight: 120, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surface, color: theme.colors.mainText, padding: theme.spacing.sm },
  error: { color: theme.colors.error, fontSize: 12, marginBottom: theme.spacing.xs },
  disabled: { color: theme.colors.error, fontSize: 12, marginBottom: theme.spacing.xs },
  actions: { flexDirection: 'row', gap: theme.spacing.xs, marginTop: theme.spacing.sm },
  action: { flex: 1 },
});

let styles = build_styles();
registerThemeStyles(() => { styles = build_styles(); });
