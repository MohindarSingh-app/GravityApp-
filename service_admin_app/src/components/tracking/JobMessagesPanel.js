import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { customerApi } from '../../api/resources';
import { useTheme } from '../../theme/ThemeContext';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';

export function JobMessagesPanel({ requestId }) {
  const { colors, radius, type } = useTheme();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [canSend, setCanSend] = useState(false);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockedByOther, setBlockedByOther] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const state = await customerApi.serviceMessages(requestId);
      setMessages(state.messages || []);
      setCanSend(!!state.canSend);
      setBlockedByMe(!!state.blockedByMe);
      setBlockedByOther(!!state.blockedByOther);
      setError('');
    } catch (loadError) {
      setError(loadError.message || 'Messages could not be loaded.');
    }
  }, [requestId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  async function send() {
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    setError('');
    try {
      await customerApi.sendServiceMessage(requestId, body);
      setDraft('');
      await load();
    } catch (sendError) {
      setError(sendError.message || 'Message could not be sent.');
    } finally {
      setBusy(false);
    }
  }

  function toggleBlock() {
    const nextBlocked = !blockedByMe;
    Alert.alert(
      nextBlocked ? 'Block conversation?' : 'Unblock conversation?',
      nextBlocked ? 'Neither participant will be able to send messages.' : 'Messages will be allowed again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: nextBlocked ? 'Block' : 'Unblock',
          style: nextBlocked ? 'destructive' : 'default',
          onPress: async () => {
            try {
              await customerApi.setServiceConversationBlocked(requestId, nextBlocked);
              await load();
            } catch (blockError) {
              setError(blockError.message || 'Conversation setting could not be changed.');
            }
          },
        },
      ],
    );
  }

  async function report() {
    try {
      await customerApi.reportServiceConversation(requestId, 'Inappropriate or off-platform contact request');
      Alert.alert('Report submitted', 'The conversation has been reported for review.');
    } catch (reportError) {
      setError(reportError.message || 'The report could not be submitted.');
    }
  }

  return (
    <Card>
      <View style={styles.header}>
        <Text style={[type.heading, { color: colors.text }]}>Private job messages</Text>
        <Text style={[type.small, { color: colors.textSecondary }]}>
          Keep job communication here. Personal phone numbers are blocked.
        </Text>
      </View>
      <ScrollView style={styles.messages} contentContainerStyle={styles.messageList} nestedScrollEnabled>
        {messages.map((message) => (
          <View
            key={message.id}
            style={[
              styles.bubble,
              { borderRadius: radius.card, backgroundColor: message.mine ? colors.primaryLight : colors.surfaceVariant },
              message.mine ? styles.mine : styles.theirs,
            ]}
          >
            <Text style={[type.small, { color: colors.textTertiary }]}>
              {message.mine ? 'You' : 'Service partner'}
            </Text>
            <Text style={[type.body, { color: colors.text }]}>{message.body}</Text>
            <Text style={[type.small, { color: colors.textTertiary }]}>
              {new Date(message.createdAt).toLocaleString()}
            </Text>
          </View>
        ))}
        {!messages.length ? <Text style={[type.small, { color: colors.textSecondary }]}>No messages yet.</Text> : null}
      </ScrollView>
      {blockedByOther ? <Text style={[type.small, { color: colors.danger }]}>The other participant blocked this conversation.</Text> : null}
      {blockedByMe ? <Text style={[type.small, { color: colors.danger }]}>You blocked this conversation.</Text> : null}
      {error ? <Text accessibilityRole="alert" style={[type.small, { color: colors.danger }]}>{error}</Text> : null}
      <TextInput
        value={draft}
        onChangeText={setDraft}
        editable={canSend && !busy}
        maxLength={2000}
        multiline
        placeholder="Write a job message"
        placeholderTextColor={colors.textTertiary}
        style={[styles.input, { color: colors.text, borderColor: colors.border, borderRadius: radius.card, backgroundColor: colors.background }]}
      />
      <View style={styles.actions}>
        <View style={styles.action}><Button title="Send" onPress={send} disabled={!canSend || busy || !draft.trim()} /></View>
        <View style={styles.action}><Button title={blockedByMe ? 'Unblock' : 'Block'} variant="outline" onPress={toggleBlock} /></View>
        <View style={styles.action}><Button title="Report" variant="outline" onPress={report} /></View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { gap: 3, marginBottom: 8 },
  messages: { maxHeight: 280 },
  messageList: { gap: 8, paddingVertical: 6 },
  bubble: { maxWidth: '90%', padding: 9, gap: 3 },
  mine: { alignSelf: 'flex-end' },
  theirs: { alignSelf: 'flex-start' },
  input: { minHeight: 46, maxHeight: 120, borderWidth: 1, padding: 10, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 6, marginTop: 8 },
  action: { flex: 1 },
});
