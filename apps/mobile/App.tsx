import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  SafeAreaView,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  createVoxaClient,
  QACardItem,
  QuestionInboxItem,
  UserPublicProfile,
  VibeFilterLevel,
} from "@voxa/shared";

const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "http://localhost:8000/api/v1";

export default function VoxaMobileApp() {
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [activeTab, setActiveTab] = useState<"inbox" | "feed" | "profile">(
    "inbox"
  );

  const [inbox, setInbox] = useState<QuestionInboxItem[]>([]);
  const [feed, setFeed] = useState<QACardItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState<string>("");
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [voiceDurationSec, setVoiceDurationSec] = useState<number>(0);
  const [hasAttachedVoice, setHasAttachedVoice] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);

  const client = createVoxaClient({
    baseUrl: API_URL,
    getToken: () => token,
  });

  const bootstrapCreatorSession = async (username = "layla") => {
    setLoading(true);
    try {
      const auth = await client.login(username, "voxa2026");
      setToken(auth.access_token);
      setCurrentUser(auth.user);

      const authedClient = createVoxaClient({
        baseUrl: API_URL,
        getToken: () => auth.access_token,
      });

      const [inboxItems, feedItems] = await Promise.all([
        authedClient.getInbox("pending"),
        authedClient.getFeed("discover"),
      ]);
      setInbox(inboxItems);
      setFeed(feedItems);
      setReplyingToId(inboxItems[0]?.id || null);
    } catch (err: unknown) {
      Alert.alert(
        "Backend Connection",
        err instanceof Error
          ? err.message
          : "Ensure FastAPI is running on port 8000"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    bootstrapCreatorSession("layla");
  }, []);

  useEffect(() => {
    if (!isRecordingVoice) return;
    const timer = setInterval(() => {
      setVoiceDurationSec((prev) => {
        if (prev >= 15) {
          setIsRecordingVoice(false);
          setHasAttachedVoice(true);
          return 15;
        }
        return prev + 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecordingVoice]);

  const handleToggleVoiceRecord = () => {
    if (isRecordingVoice) {
      setIsRecordingVoice(false);
      setHasAttachedVoice(true);
    } else {
      setVoiceDurationSec(0);
      setHasAttachedVoice(false);
      setIsRecordingVoice(true);
    }
  };

  const handlePublishMobileReply = async (question: QuestionInboxItem) => {
    if (!token) return;
    if (!replyText.trim() && !hasAttachedVoice) {
      Alert.alert("Reply Empty", "Write an answer or record a 15s voice note.");
      return;
    }

    setPublishing(true);
    try {
      const created = await client.createAnswer({
        question_id: question.id,
        answer_type:
          hasAttachedVoice && replyText.trim()
            ? "hybrid"
            : hasAttachedVoice
            ? "voice"
            : "text",
        text_body: replyText.trim() || null,
        audio_url: hasAttachedVoice ? "/uploads/demo_layla_voice.wav" : null,
        audio_duration_sec: hasAttachedVoice
          ? Math.max(3, voiceDurationSec)
          : null,
        card_theme: "sunset-glow",
      });

      setReplyText("");
      setHasAttachedVoice(false);
      setVoiceDurationSec(0);
      setFeed((prev) => [created, ...prev]);
      const updatedInbox = await client.getInbox("pending");
      setInbox(updatedInbox);
      setReplyingToId(updatedInbox[0]?.id || null);
      Alert.alert("Posted!", "Your answer is now live on your profile.");
    } catch (err: unknown) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not post answer"
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleDeleteQuestion = async (q: QuestionInboxItem) => {
    try {
      await client.blockSender(q.id);
      const updatedInbox = await client.getInbox("pending");
      setInbox(updatedInbox);
    } catch {
      // ignore
    }
  };

  const handleShareCard = async (card: QACardItem) => {
    await Share.share({
      title: `Answered by @${card.author.username} on voxa.fm`,
      message: `"${card.question_body}" — Answered by @${card.author.username}: http://localhost:3000/@${card.author.username}`,
    });
  };

  const handleUpdateVibeLevel = async (level: VibeFilterLevel) => {
    if (!currentUser) return;
    const updated = await client.updateProfile({ vibe_filter_level: level });
    setCurrentUser(updated);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Clean White Top Bar */}
      <View style={styles.header}>
        <Text style={styles.brandTitle}>
          voxa<Text style={styles.brandCoral}>.fm</Text>
        </Text>
        <View style={styles.creatorSwitcher}>
          {(["layla", "zaid", "noor"] as const).map((u) => (
            <TouchableOpacity
              key={u}
              onPress={() => bootstrapCreatorSession(u)}
              style={[
                styles.switchChip,
                currentUser?.username === u && styles.switchChipActive,
              ]}
            >
              <Text
                style={[
                  styles.switchChipText,
                  currentUser?.username === u && styles.switchChipTextActive,
                ]}
              >
                @{u}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#FF5A36" />
        </View>
      ) : activeTab === "inbox" ? (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={styles.pageHeading}>
            New Questions ({inbox.length})
          </Text>

          {inbox.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No new questions right now. Share voxa.fm/@
                {currentUser?.username}!
              </Text>
            </View>
          ) : (
            inbox.map((item) => {
              const isOpen = replyingToId === item.id;
              return (
                <View key={item.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Text style={styles.anonLabel}>
                      {item.is_anonymous
                        ? "Asked anonymously"
                        : `From @${item.sender?.username}`}
                    </Text>
                    <TouchableOpacity onPress={() => handleDeleteQuestion(item)}>
                      <Text style={styles.deleteText}>Delete</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.questionText}>{item.body}</Text>

                  {!isOpen ? (
                    <TouchableOpacity
                      onPress={() => {
                        setReplyingToId(item.id);
                        setReplyText("");
                        setHasAttachedVoice(false);
                      }}
                      style={styles.replyOpenBtn}
                    >
                      <Text style={styles.replyOpenBtnText}>Reply</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.replyBox}>
                      <TextInput
                        style={styles.textInput}
                        multiline
                        placeholder="Write your answer..."
                        placeholderTextColor="#94A3B8"
                        value={replyText}
                        onChangeText={setReplyText}
                      />

                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          onPress={handleToggleVoiceRecord}
                          style={[
                            styles.voiceChip,
                            isRecordingVoice && styles.voiceChipRecording,
                          ]}
                        >
                          <Text
                            style={[
                              styles.voiceChipText,
                              isRecordingVoice && { color: "#FFFFFF" },
                            ]}
                          >
                            {isRecordingVoice
                              ? `⏹ Stop (${15 - voiceDurationSec}s)`
                              : hasAttachedVoice
                              ? `✅ ${Math.max(3, voiceDurationSec)}s Voice`
                              : "🎙️ Add 15s Voice"}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handlePublishMobileReply(item)}
                          disabled={publishing}
                          style={styles.postBtn}
                        >
                          <Text style={styles.postBtnText}>
                            {publishing ? "Posting..." : "Post Answer"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      ) : activeTab === "feed" ? (
        <FlatList
          data={feed}
          keyExtractor={(item) => item.answer_id}
          contentContainerStyle={styles.scrollContent}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <Text style={styles.anonLabel}>
                Asked to @{item.author.username}
              </Text>
              <Text style={styles.questionText}>{item.question_body}</Text>

              <View style={styles.answerSection}>
                {item.text_body && (
                  <Text style={styles.answerText}>{item.text_body}</Text>
                )}
                {item.audio_url && (
                  <View style={styles.voiceBadge}>
                    <Text style={styles.voiceBadgeText}>
                      ▶ 15s Voice Note ({item.audio_duration_sec || 7}s)
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.cardFooter}>
                <Text style={styles.likesText}>❤️ {item.likes_count}</Text>
                <TouchableOpacity onPress={() => handleShareCard(item)}>
                  <Text style={styles.shareText}>Share</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.card}>
            <Text style={styles.questionText}>
              @{currentUser?.username} Settings
            </Text>
            <Text style={styles.anonLabel}>
              Safety Filter (Blocks bots & harassment automatically)
            </Text>
            <View style={styles.filterRow}>
              {(["chill", "balanced", "strict"] as VibeFilterLevel[]).map(
                (lvl) => (
                  <TouchableOpacity
                    key={lvl}
                    onPress={() => handleUpdateVibeLevel(lvl)}
                    style={[
                      styles.filterBtn,
                      currentUser?.vibe_filter_level === lvl &&
                        styles.filterBtnActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterBtnText,
                        currentUser?.vibe_filter_level === lvl &&
                          styles.filterBtnTextActive,
                      ]}
                    >
                      {lvl === "chill"
                        ? "Relaxed"
                        : lvl === "balanced"
                        ? "Normal"
                        : "Strict"}
                    </Text>
                  </TouchableOpacity>
                )
              )}
            </View>
          </View>
        </ScrollView>
      )}

      {/* Clean White Bottom Tab Bar */}
      <View style={styles.tabBar}>
        {(
          [
            { id: "inbox", label: "Inbox" },
            { id: "feed", label: "Feed" },
            { id: "profile", label: "Settings" },
          ] as const
        ).map((t) => (
          <TouchableOpacity
            key={t.id}
            onPress={() => setActiveTab(t.id)}
            style={[
              styles.tabItem,
              activeTab === t.id && styles.tabItemActive,
            ]}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === t.id && styles.tabTextActive,
              ]}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandTitle: { color: "#0F172A", fontSize: 20, fontWeight: "900" },
  brandCoral: { color: "#FF5A36" },
  creatorSwitcher: { flexDirection: "row", gap: 6 },
  switchChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: "#F1F5F9",
  },
  switchChipActive: { backgroundColor: "#FF5A36" },
  switchChipText: { color: "#475569", fontSize: 12, fontWeight: "700" },
  switchChipTextActive: { color: "#FFFFFF" },
  centerBox: { flex: 1, justifyContent: "center", alignItems: "center" },
  scrollContent: { padding: 16, paddingBottom: 40 },
  pageHeading: {
    color: "#0F172A",
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 12,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 12,
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  anonLabel: { color: "#64748B", fontSize: 12, fontWeight: "600" },
  deleteText: { color: "#94A3B8", fontSize: 12, fontWeight: "600" },
  questionText: {
    color: "#0F172A",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 12,
  },
  replyOpenBtn: {
    alignSelf: "flex-start",
    backgroundColor: "#FF5A36",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 99,
  },
  replyOpenBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  replyBox: {
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 12,
  },
  textInput: {
    backgroundColor: "#F8FAFC",
    color: "#0F172A",
    borderRadius: 14,
    padding: 12,
    minHeight: 72,
    fontSize: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    marginBottom: 10,
  },
  actionRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  voiceChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  voiceChipRecording: {
    backgroundColor: "#E11D48",
    borderColor: "#E11D48",
  },
  voiceChipText: { color: "#334155", fontSize: 12, fontWeight: "700" },
  postBtn: {
    backgroundColor: "#FF5A36",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 99,
  },
  postBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  answerSection: {
    borderLeftWidth: 2,
    borderLeftColor: "#FF5A36",
    paddingLeft: 12,
    marginBottom: 12,
  },
  answerText: { color: "#334155", fontSize: 14, lineHeight: 20 },
  voiceBadge: {
    marginTop: 8,
    backgroundColor: "#FFF7F5",
    borderColor: "#FED7AA",
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  voiceBadgeText: { color: "#FF5A36", fontSize: 12, fontWeight: "700" },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  likesText: { color: "#64748B", fontSize: 12, fontWeight: "700" },
  shareText: { color: "#FF5A36", fontSize: 12, fontWeight: "700" },
  emptyCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 28,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  emptyText: { color: "#64748B", fontSize: 13 },
  filterRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  filterBtn: {
    flex: 1,
    paddingVertical: 10,
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    alignItems: "center",
  },
  filterBtnActive: { backgroundColor: "#FF5A36" },
  filterBtnText: { color: "#475569", fontSize: 12, fontWeight: "800" },
  filterBtnTextActive: { color: "#FFFFFF" },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 99,
  },
  tabItemActive: { backgroundColor: "#FFF7F5" },
  tabText: { color: "#64748B", fontSize: 13, fontWeight: "700" },
  tabTextActive: { color: "#FF5A36" },
});
