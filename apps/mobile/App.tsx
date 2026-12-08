import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Image,
  LayoutAnimation,
  Modal,
  Platform,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  View,
} from "react-native";

if (
  Platform.OS === "android" &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { Audio } from "expo-av";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  CreatorAnalyticsResponse,
  createVoxaClient,
  QACardItem,
  QuestionInboxItem,
  QuestionMode,
  TopQuestionCard,
  UserPublicProfile,
  VibeFilterLevel,
} from "@voxa/shared";

const API_URL =
  process.env.EXPO_PUBLIC_API_URL || "https://que-fm-api.vercel.app/api/v1";
const PUBLIC_WEB_ORIGIN =
  process.env.EXPO_PUBLIC_WEB_ORIGIN || "https://quefm.space";
const AUTH_STORAGE_KEY = "@voxa/auth_session_v1";

type MobileLang = "en" | "ar";

const MOBILE_I18N = {
  en: {
    landingTag: "✨ ASK. VOICE. REPEAT. ANONYMOUSLY.",
    landingTitle: "Curious what people really want to ask you?",
    landingSub:
      "Claim your personal que.fm/@username link. Reply with text, photos, or 15-second voice notes.",
    login: "Log in",
    signup: "Sign up",
    wall: "Wall",
    inbox: "Inbox",
    profile: "Profile",
    settings: "Settings",
    topQuestions: "Top questions",
    topCreators: "Top Creators • Streak Leaderboard",
    all: "All",
    voice: "Voice",
    following: "Following",
    newQuestionsBanner: (n: number) =>
      `You have ${n} new ${n === 1 ? "question" : "questions"} :)`,
    randomQ: "🎲 Random Q",
    senderHint: "👁️ Sender Hint (Free)",
    reply: "Answer",
    postAnswer: "Post Answer",
    pinned: "📌 Pinned Answer",
    pin: "📌 Pin",
    unpin: "Unpin",
    chatAnon: "💬 Chat Anonymously",
    qrCode: "📱 QR Code",
    logout: "Log out of Que.fm",
  },
  ar: {
    landingTag: "✨ اسأل. سجّل صوتك. كرر. بمجهولية.",
    landingTitle: "هل لديك فضول لمعرفة ما يريد الناس سؤالك عنه؟",
    landingSub:
      "احجز رابطك الشخصي que.fm/@username وأجب بالنص أو الصور أو الملاحظات الصوتية (15 ثانية).",
    login: "تسجيل الدخول",
    signup: "إنشاء حساب",
    wall: "الحائط",
    inbox: "الوارد",
    profile: "حسابي",
    settings: "الإعدادات",
    topQuestions: "أشهر الأسئلة",
    topCreators: "أبرز صناع المحتوى • سلسلة التفاعل",
    all: "الكل",
    voice: "صوتيات",
    following: "أتابعهم",
    newQuestionsBanner: (n: number) => `لديك ${n} أسئلة جديدة في صندوق الوارد :)`,
    randomQ: "🎲 سؤال عشوائي",
    senderHint: "👁️ تلميح المرسل (مجاني)",
    reply: "أجب الآن",
    postAnswer: "نشر الإجابة",
    pinned: "📌 إجابة مثبتة",
    pin: "📌 تثبيت",
    unpin: "إلغاء التثبيت",
    chatAnon: "💬 دردشة مجهولة",
    qrCode: "📱 رمز QR",
    logout: "تسجيل الخروج",
  },
};

export default function VoxaMobileApp() {
  const [lang, setLang] = useState<MobileLang>("en");
  const t = MOBILE_I18N[lang];

  // Standalone Auth Screen State ('landing' | 'login' | 'signup' | 'app')
  const [screenMode, setScreenMode] = useState<
    "landing" | "login" | "signup" | "app"
  >("landing");
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserPublicProfile | null>(null);
  const [activeTab, setActiveTab] = useState<
    "wall" | "inbox" | "profile" | "settings"
  >("wall");

  // Auth form fields
  const [authUsername, setAuthUsername] = useState("");
  const [authDisplayName, setAuthDisplayName] = useState("");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Main App Data State
  const [creators, setCreators] = useState<UserPublicProfile[]>([]);
  const [topQuestions, setTopQuestions] = useState<TopQuestionCard[]>([]);
  const [feed, setFeed] = useState<QACardItem[]>([]);
  const [feedTab, setFeedTab] = useState<
    "discover" | "voice" | "following" | "saved"
  >("discover");
  const [selectedTopic, setSelectedTopic] = useState<string>("all");
  const [darkMode, setDarkMode] = useState(false);
  const [mutedWordsInput, setMutedWordsInput] = useState("");
  const [wallSearchQuery, setWallSearchQuery] = useState<string>("");
  const [inbox, setInbox] = useState<QuestionInboxItem[]>([]);
  const [inboxFilter, setInboxFilter] = useState<
    "all" | "vip" | "friend" | "shoutout" | "personal" | "blocked"
  >("all");
  const [myAnswers, setMyAnswers] = useState<QACardItem[]>([]);
  const [profileSort, setProfileSort] = useState<"latest" | "top">("latest");
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [restoringSession, setRestoringSession] = useState(true);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const [analyticsData, setAnalyticsData] =
    useState<CreatorAnalyticsResponse | null>(null);
  const [insightsModalOpen, setInsightsModalOpen] = useState(false);
  const [followingModalOpen, setFollowingModalOpen] = useState(false);
  const [followingList, setFollowingList] = useState<UserPublicProfile[]>([]);
  const [globalBanner, setGlobalBanner] = useState<string | null>(null);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    Array<{ id: string; message: string; created_at: string }>
  >([]);
  const [mediaTarget, setMediaTarget] = useState<"avatar" | "cover" | null>(
    null
  );
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Inbox Reply & 15s Voice Recorder State
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [expandedClueId, setExpandedClueId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [isSecretReply, setIsSecretReply] = useState(false);
  const [unlockedSecrets, setUnlockedSecrets] = useState<Record<string, boolean>>({});
  const [wheelPrompt, setWheelPrompt] = useState<string | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceDurationSec, setVoiceDurationSec] = useState(0);
  const [hasAttachedVoice, setHasAttachedVoice] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Native Spring Entrance Animation Value
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(16)).current;
  const streakPulseAnim = useRef(new Animated.Value(1)).current;

  // Floating Emoji Burst Micro-Animation
  const [burstEmoji, setBurstEmoji] = useState<string | null>(null);
  const burstOpacity = useRef(new Animated.Value(0)).current;
  const burstTranslateY = useRef(new Animated.Value(0)).current;
  const burstScale = useRef(new Animated.Value(0.5)).current;

  const triggerHaptic = (kind: "light" | "medium" | "success" = "light") => {
    try {
      if (kind === "success") {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else if (kind === "medium") {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch {
      // Haptics unavailable on simulator/web
    }
  };

  const triggerEmojiBurst = (emoji: string) => {
    setBurstEmoji(emoji);
    burstOpacity.setValue(1);
    burstTranslateY.setValue(0);
    burstScale.setValue(0.6);
    Animated.parallel([
      Animated.spring(burstScale, {
        toValue: 1.45,
        friction: 4,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.timing(burstTranslateY, {
        toValue: -120,
        duration: 680,
        useNativeDriver: true,
      }),
      Animated.timing(burstOpacity, {
        toValue: 0,
        duration: 680,
        useNativeDriver: true,
      }),
    ]).start(() => setBurstEmoji(null));
  };

  // Continuous subtle breathing pulse on Daily Flame Streak pill
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(streakPulseAnim, {
          toValue: 1.05,
          duration: 1100,
          useNativeDriver: true,
        }),
        Animated.timing(streakPulseAnim, {
          toValue: 1,
          duration: 1100,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const triggerScreenSpring = () => {
    fadeAnim.setValue(0);
    slideAnim.setValue(16);
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 280,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 7,
        tension: 65,
        useNativeDriver: true,
      }),
    ]).start();
  };

  useEffect(() => {
    triggerScreenSpring();
  }, [activeTab, screenMode]);

  // Floating '+' Ask Composer Modal State
  const [askModalOpen, setAskModalOpen] = useState(false);
  const [askTargetUsername, setAskTargetUsername] = useState<string | null>(null);
  const [askMode, setAskMode] = useState<QuestionMode>("friend");
  const [askBody, setAskBody] = useState("");
  const [pollOptA, setPollOptA] = useState("Coffee ☕");
  const [pollOptB, setPollOptB] = useState("Matcha 🍵");
  const [askAnon, setAskAnon] = useState(true);
  const [askSuperVip, setAskSuperVip] = useState(false);

  // Anonymous Thread Reply State
  const [openThreadAnswerId, setOpenThreadAnswerId] = useState<string | null>(
    null
  );
  const [threadCommentBody, setThreadCommentBody] = useState("");

  // QR Code Modal & Settings State
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [verifReason, setVerifReason] = useState("");
  const [verifSocialLink, setVerifSocialLink] = useState("");
  const [submittingVerif, setSubmittingVerif] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpVerified, setEmailOtpVerified] = useState(false);

  // Mobile Guest/User Support Inquiry State
  const [inqName, setInqName] = useState("");
  const [inqMessage, setInqMessage] = useState("");
  const [inqTrackCode, setInqTrackCode] = useState("");
  const [inqTrackResult, setInqTrackResult] = useState<string | null>(null);
  const [sendingInq, setSendingInq] = useState(false);
  const [showMobileOnboarding, setShowMobileOnboarding] = useState(true);

  const client = createVoxaClient({
    baseUrl: API_URL,
    getToken: () => token,
  });

  const persistSession = async (
    nextToken: string,
    nextUser: UserPublicProfile
  ) => {
    try {
      await AsyncStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({ token: nextToken, user: nextUser })
      );
    } catch {
      // ignore storage errors
    }
  };

  const loadAppContent = async (
    activeToken: string,
    userObj: UserPublicProfile,
    currentFeedTab = feedTab,
    currentInboxFilter = inboxFilter,
    currentProfileSort = profileSort,
    silent = false
  ) => {
    if (!silent) setLoading(true);
    setNetworkError(null);
    try {
      const authed = createVoxaClient({
        baseUrl: API_URL,
        getToken: () => activeToken,
      });

      const statusParam =
        currentInboxFilter === "blocked" ? "blocked" : "pending";
      const modeParam =
        currentInboxFilter === "blocked" || currentInboxFilter === "all"
          ? undefined
          : currentInboxFilter;

      const [cList, tqList, fList, iList, uAnswers, annRes, notifRes] = await Promise.all([
        authed.listCreators(),
        authed.getTopQuestions(),
        authed.getFeed(
          currentFeedTab,
          selectedTopic !== "all" ? selectedTopic : undefined,
          wallSearchQuery.trim() || undefined
        ),
        authed.getInbox(statusParam, modeParam),
        authed.getUserAnswers(userObj.username, currentProfileSort, "all"),
        authed.getGlobalAnnouncement().catch(() => ({ active: false, message: "" })),
        authed.getNotifications().catch(() => []),
      ]);

      setCreators(cList);
      setTopQuestions(tqList);
      setFeed(fList);
      setInbox(iList);
      setMyAnswers(uAnswers);
      setGlobalBanner(annRes.active && annRes.message ? annRes.message : null);
      setNotifications(
        (notifRes || []).map((n) => ({
          id: n.id,
          message: n.subtitle ? `${n.title}: ${n.subtitle}` : n.title,
          created_at: n.created_at,
        }))
      );
    } catch (err: unknown) {
      setNetworkError(
        err instanceof Error && err.message
          ? err.message
          : "No internet connection. Tap to retry."
      );
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Restore saved session on app launch
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
        if (raw && active) {
          const parsed = JSON.parse(raw) as {
            token?: string;
            user?: UserPublicProfile;
          };
          if (parsed?.token && parsed?.user) {
            setToken(parsed.token);
            setCurrentUser(parsed.user);
            setMutedWordsInput(parsed.user.muted_words || "");
            setScreenMode("app");
            setActiveTab("wall");
            loadAppContent(parsed.token, parsed.user);
            // Refresh profile silently in background
            const authed = createVoxaClient({
              baseUrl: API_URL,
              getToken: () => parsed.token || null,
            });
            authed
              .getMe()
              .then((freshUser) => {
                if (!active) return;
                setCurrentUser(freshUser);
                persistSession(parsed.token!, freshUser);
              })
              .catch(() => {
                // Keep cached session if offline
              });
          }
        }
      } catch {
        // ignore corrupt cache
      } finally {
        if (active) setRestoringSession(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleRefresh = async () => {
    if (!token || !currentUser) return;
    setRefreshing(true);
    try {
      await loadAppContent(
        token,
        currentUser,
        feedTab,
        inboxFilter,
        profileSort,
        true
      );
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (token && currentUser && screenMode === "app") {
      loadAppContent(token, currentUser, feedTab, inboxFilter, profileSort);
    }
  }, [feedTab, inboxFilter, profileSort, selectedTopic, wallSearchQuery]);

  // 15s Voice Recorder Timer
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

  const handleSocialLogin = async (provider: "google" | "facebook") => {
    triggerHaptic("light");
    setAuthLoading(true);
    try {
      const authUrl = `${PUBLIC_WEB_ORIGIN}/mobile-auth?provider=${provider}`;
      const result = await WebBrowser.openAuthSessionAsync(
        authUrl,
        "voxa://auth"
      );
      if (result.type === "success" && result.url) {
        const match = result.url.match(/[?&]token=([^&]+)/);
        const accessToken = match ? decodeURIComponent(match[1]) : null;
        if (!accessToken) {
          throw new Error("No session token received from social sign-in.");
        }
        const authed = createVoxaClient({
          baseUrl: API_URL,
          getToken: () => accessToken,
        });
        const me = await authed.getMe();
        setToken(accessToken);
        setCurrentUser(me);
        setMutedWordsInput(me.muted_words || "");
        await persistSession(accessToken, me);
        setScreenMode("app");
        setActiveTab("wall");
        await loadAppContent(accessToken, me);
        triggerHaptic("success");
      }
    } catch (err: unknown) {
      Alert.alert(
        "Social Sign-In",
        err instanceof Error ? err.message : `Could not sign in with ${provider}`
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (usernameInput?: string, passInput?: string) => {
    setAuthLoading(true);
    try {
      const u = usernameInput || authUsername.trim();
      const p = passInput || authPassword;
      const res = await client.login(u, p);
      setToken(res.access_token);
      setCurrentUser(res.user);
      setMutedWordsInput(res.user.muted_words || "");
      await persistSession(res.access_token, res.user);
      setScreenMode("app");
      setActiveTab("wall");
      await loadAppContent(res.access_token, res.user);
    } catch (err: unknown) {
      Alert.alert(
        "Login Failed",
        err instanceof Error ? err.message : "Invalid username or password"
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignup = async () => {
    const cleanUname = authUsername
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "");
    if (cleanUname.length < 3 || authPassword.length < 6) {
      Alert.alert(
        "Sign Up",
        "Username must be 3+ characters and password 6+ characters."
      );
      return;
    }
    setAuthLoading(true);
    try {
      const res = await client.register({
        username: cleanUname,
        display_name: authDisplayName.trim() || cleanUname,
        email: authEmail.trim() || `${cleanUname}@que.fm`,
        password: authPassword,
      });
      setToken(res.access_token);
      setCurrentUser(res.user);
      setMutedWordsInput(res.user.muted_words || "");
      await persistSession(res.access_token, res.user);
      setScreenMode("app");
      setActiveTab("inbox");
      await loadAppContent(res.access_token, res.user);
    } catch (err: unknown) {
      Alert.alert(
        "Sign Up Error",
        err instanceof Error ? err.message : "Could not create account"
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    AsyncStorage.removeItem(AUTH_STORAGE_KEY).catch(() => {});
    setToken(null);
    setCurrentUser(null);
    setNetworkError(null);
    setAuthUsername("");
    setAuthPassword("");
    setScreenMode("landing");
  };

  const handleReceiveRandomQuestion = async () => {
    if (!token || !currentUser) return;
    try {
      const newQ = await client.receiveRandomQuestion();
      setInbox((prev) => [newQ, ...prev]);
      setReplyingToId(newQ.id);
    } catch {
      // ignore
    }
  };

  const handlePublishMobileReply = async (question: QuestionInboxItem) => {
    if (!token || !currentUser) return;
    if (!replyText.trim() && !hasAttachedVoice) {
      Alert.alert("Empty Reply", "Write an answer or record a 15s voice note.");
      return;
    }
    setPublishing(true);
    try {
      await client.createAnswer({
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
        is_secret: isSecretReply,
      });
      setReplyText("");
      setIsSecretReply(false);
      setHasAttachedVoice(false);
      setVoiceDurationSec(0);
      setReplyingToId(null);
      await loadAppContent(token, currentUser);
    } catch (err: unknown) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not post answer"
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleSendQuestionFromModal = async () => {
    if (!currentUser) return;
    const bodyText =
      askMode === "versus" && !askBody.trim()
        ? `${pollOptA} vs ${pollOptB} — which wins?`
        : askBody.trim();
    if (bodyText.length < 2) return;

    try {
      const targetUser = askTargetUsername || currentUser.username;
      const res = await client.submitQuestion({
        recipient_username: targetUser,
        body: bodyText,
        is_anonymous: askAnon,
        question_mode: askMode,
        is_super_ask: askSuperVip,
        poll_option_a: askMode === "versus" ? pollOptA : undefined,
        poll_option_b: askMode === "versus" ? pollOptB : undefined,
      });
      setAskBody("");
      setAskSuperVip(false);
      setAskTargetUsername(null);
      setAskModalOpen(false);
      Alert.alert("Sent!", res.message || `Question sent to @${targetUser}`);
      if (token) await loadAppContent(token, currentUser);
    } catch (err: unknown) {
      Alert.alert(
        "Could not send",
        err instanceof Error ? err.message : "Please try again."
      );
    }
  };

  const handleVoteVersus = async (answerId: string, option: "a" | "b") => {
    try {
      const res = await client.votePoll(answerId, option);
      const updateList = (list: QACardItem[]) =>
        list.map((c) =>
          c.answer_id === answerId
            ? {
              ...c,
              poll_votes_a: res.poll_votes_a,
              poll_votes_b: res.poll_votes_b,
            }
            : c
        );
      setFeed(updateList);
      setMyAnswers(updateList);
    } catch {
      // ignore
    }
  };

  const handleEmojiReact = async (
    answerId: string,
    rx: "heart" | "laugh" | "fire" | "wow"
  ) => {
    const emojiMap = { heart: "❤️", laugh: "😂", fire: "🔥", wow: "😮" };
    triggerHaptic("light");
    triggerEmojiBurst(emojiMap[rx]);
    try {
      const res = await client.reactToAnswer(answerId, rx);
      const updateList = (list: QACardItem[]) =>
        list.map((c) =>
          c.answer_id === answerId
            ? {
              ...c,
              likes_count: res.likes_count,
              reactions: res.reactions,
            }
            : c
        );
      setFeed(updateList);
      setMyAnswers(updateList);
    } catch {
      // ignore
    }
  };

  const handleTogglePin = async (answerId: string) => {
    if (!token || !currentUser) return;
    try {
      await client.togglePinAnswer(answerId);
      await loadAppContent(token, currentUser);
    } catch {
      // ignore
    }
  };

  const handleAddComment = async (answerId: string) => {
    if (!threadCommentBody.trim() || !token || !currentUser) return;
    try {
      await client.addAnswerComment(answerId, threadCommentBody.trim(), true);
      setThreadCommentBody("");
      await loadAppContent(token, currentUser);
    } catch {
      // ignore
    }
  };

  const handlePickDeviceMedia = async (source: "gallery" | "camera") => {
    if (!mediaTarget || !currentUser) return;
    try {
      if (source === "camera") {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("Permission Needed", "Camera access is required to take a photo.");
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("Permission Needed", "Gallery access is required to pick a photo.");
          return;
        }
      }

      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: mediaTarget === "avatar" ? [1, 1] : [16, 9],
            quality: 0.75,
            base64: true,
          })
          : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            aspect: mediaTarget === "avatar" ? [1, 1] : [16, 9],
            quality: 0.75,
            base64: true,
          });

      if (result.canceled || !result.assets?.[0]?.base64) return;
      setUploadingMedia(true);
      const uploaded = await client.uploadImageBase64(
        result.assets[0].base64,
        "jpg"
      );
      const updated = await client.updateProfile(
        mediaTarget === "avatar"
          ? { avatar_url: uploaded.image_url }
          : { cover_url: uploaded.image_url }
      );
      setCurrentUser(updated);
      setMediaTarget(null);
      Alert.alert("Updated!", "Your profile image has been saved.");
    } catch (err: unknown) {
      Alert.alert(
        "Upload Error",
        err instanceof Error ? err.message : "Could not upload photo"
      );
    } finally {
      setUploadingMedia(false);
    }
  };

  if (restoringSession) {
    return (
      <SafeAreaView style={[styles.container, styles.centerBox]}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
        <Text style={[styles.brandTitle, { fontSize: 30, marginBottom: 14 }]}>
          que<Text style={styles.brandCoral}>.fm</Text>
        </Text>
        <ActivityIndicator size="large" color="#FF5A36" />
      </SafeAreaView>
    );
  }

  // ============================================================================
  // 1. STANDALONE PUBLIC SCREENS (LANDING, LOGIN, SIGNUP — NO APP BARS)
  // ============================================================================
  if (screenMode !== "app") {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

        {/* Minimal Public Header */}
        <View style={styles.publicHeader}>
          <TouchableOpacity onPress={() => setScreenMode("landing")}>
            <Text style={styles.brandTitle}>
              que<Text style={styles.brandCoral}>.fm</Text>
            </Text>
          </TouchableOpacity>

          <View style={styles.rowGap}>
            <TouchableOpacity
              onPress={() => setLang(lang === "en" ? "ar" : "en")}
              style={styles.langPill}
            >
              <Text style={styles.langPillText}>
                {lang === "en" ? "🌐 عربي" : "🌐 EN"}
              </Text>
            </TouchableOpacity>

            {screenMode === "landing" && (
              <>
                <TouchableOpacity
                  onPress={() => setScreenMode("login")}
                  style={styles.ghostBtn}
                >
                  <Text style={styles.ghostBtnText}>{t.login}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setScreenMode("signup")}
                  style={styles.coralPillBtn}
                >
                  <Text style={styles.coralPillBtnText}>{t.signup}</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.publicCenter}>
          {screenMode === "landing" && (
            <View style={[styles.card, { backgroundColor: "#0F172A", borderColor: "#1E293B", borderWidth: 1.5 }]}>
              <View style={{ alignItems: "center", marginBottom: 14 }}>
                <View style={{ backgroundColor: "#FF5A36", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 6, marginBottom: 6 }}>
                  <Text style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "900", letterSpacing: 1.2 }}>
                    {lang === "ar" ? "اسأل. جاوب. بصوتك." : "ASK. VOICE. REPEAT."}
                  </Text>
                </View>
                <View style={{ backgroundColor: "rgba(255,255,255,0.14)", paddingHorizontal: 12, paddingVertical: 4, borderRadius: 6 }}>
                  <Text style={{ color: "#FED7AA", fontSize: 12, fontWeight: "900", letterSpacing: 1.2 }}>
                    {lang === "ar" ? "بشكل مجهول." : "ANONYMOUSLY."}
                  </Text>
                </View>
              </View>
              <Text style={[styles.heroHeadline, { color: "#FFFFFF", textAlign: "center" }]}>{t.landingTitle}</Text>
              <Text style={[styles.heroSub, { color: "#CBD5E1", textAlign: "center" }]}>{t.landingSub}</Text>

              {/* Feature Trust Strip */}
              <View style={[styles.rowGap, { flexWrap: "wrap", marginBottom: 14 }]}>
                <View style={[styles.switchChip, { backgroundColor: "#FFF7ED" }]}>
                  <Text style={{ fontSize: 11, fontWeight: "800", color: "#EA580C" }}>
                    🎙️ 15s Voice
                  </Text>
                </View>
                <View style={[styles.switchChip, { backgroundColor: "#ECFDF5" }]}>
                  <Text style={{ fontSize: 11, fontWeight: "800", color: "#059669" }}>
                    🛡️ Zero Bots
                  </Text>
                </View>
                <View style={[styles.switchChip, { backgroundColor: "#F0F9FF" }]}>
                  <Text style={{ fontSize: 11, fontWeight: "800", color: "#0284C7" }}>
                    ✓ Verified
                  </Text>
                </View>
              </View>

              <View style={styles.claimRow}>
                <Text style={styles.claimPrefix}>que.fm/@</Text>
                <TextInput
                  style={styles.claimInput}
                  placeholder="yourname"
                  placeholderTextColor="#94A3B8"
                  value={authUsername}
                  onChangeText={setAuthUsername}
                />
              </View>

              <TouchableOpacity
                onPress={() => setScreenMode("signup")}
                style={styles.primaryFullBtn}
              >
                <Text style={styles.primaryFullBtnText}>{t.signup} →</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setScreenMode("login")}
                style={{ marginTop: 14, alignItems: "center" }}
              >
                <Text style={styles.linkText}>
                  Already have an account? {t.login}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {screenMode === "landing" && (
            <View style={[styles.card, { marginTop: 14 }]}>
              <Text style={styles.pageHeading}>📩 Contact Admin & FAQ</Text>
              <Text style={[styles.anonLabel, { marginBottom: 8 }]}>
                Questions about Que.fm? Send an inquiry (even without an account) or track an Admin reply.
              </Text>
              <TextInput
                style={styles.textInput}
                placeholder="Your Name"
                placeholderTextColor="#94A3B8"
                value={inqName}
                onChangeText={setInqName}
              />
              <TextInput
                style={styles.textInput}
                placeholder="Write your question or inquiry..."
                placeholderTextColor="#94A3B8"
                multiline
                value={inqMessage}
                onChangeText={setInqMessage}
              />
              <TouchableOpacity
                disabled={sendingInq}
                onPress={async () => {
                  if (inqName.trim().length < 2 || inqMessage.trim().length < 5) {
                    Alert.alert("Inquiry", "Please enter your name and a short message.");
                    return;
                  }
                  setSendingInq(true);
                  try {
                    const res = await client.submitSupportInquiry({
                      name: inqName.trim(),
                      topic: "Mobile Inquiry",
                      message: inqMessage.trim(),
                    });
                    setInqTrackCode(res.tracking_code);
                    setInqMessage("");
                    Alert.alert(
                      "Inquiry Sent ✓",
                      `Your tracking code is ${res.tracking_code}. Save it to check Admin's reply anytime!`
                    );
                  } catch (err: unknown) {
                    Alert.alert(
                      "Error",
                      err instanceof Error ? err.message : "Could not send inquiry"
                    );
                  } finally {
                    setSendingInq(false);
                  }
                }}
                style={styles.primaryFullBtn}
              >
                <Text style={styles.primaryFullBtnText}>
                  {sendingInq ? "Sending..." : "Send to Admin"}
                </Text>
              </TouchableOpacity>

              <View style={[styles.rowGap, { marginTop: 14 }]}>
                <TextInput
                  style={[styles.textInput, { flex: 1, marginBottom: 0, minHeight: 40 }]}
                  placeholder="Track code (e.g. VOXA-4829)"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="characters"
                  value={inqTrackCode}
                  onChangeText={setInqTrackCode}
                />
                <TouchableOpacity
                  onPress={async () => {
                    if (!inqTrackCode.trim()) return;
                    try {
                      const res = await client.trackSupportInquiry(inqTrackCode.trim());
                      setInqTrackResult(
                        res.admin_reply
                          ? `✓ Admin Reply: ${res.admin_reply}`
                          : "⏳ Open — Admin will reply soon!"
                      );
                    } catch {
                      setInqTrackResult("❌ Code not found.");
                    }
                  }}
                  style={styles.coralPillBtn}
                >
                  <Text style={styles.coralPillBtnText}>Check</Text>
                </TouchableOpacity>
              </View>
              {inqTrackResult && (
                <Text style={{ marginTop: 8, fontSize: 12, fontWeight: "700", color: "#0F172A" }}>
                  {inqTrackResult}
                </Text>
              )}
            </View>
          )}

          {screenMode === "login" && (
            <View style={styles.card}>
              <Text style={styles.pageHeading}>{t.login}</Text>
              <View style={[styles.rowGap, { marginBottom: 14 }]}>
                <TouchableOpacity
                  disabled={authLoading}
                  onPress={() => handleSocialLogin("google")}
                  style={[
                    styles.switchChip,
                    {
                      flex: 1,
                      alignItems: "center",
                      paddingVertical: 11,
                      backgroundColor: "#FFFFFF",
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                    },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "800", color: "#0F172A" }}>
                    <Text style={{ color: "#EA4335" }}>G </Text>Google
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={authLoading}
                  onPress={() => handleSocialLogin("facebook")}
                  style={[
                    styles.switchChip,
                    {
                      flex: 1,
                      alignItems: "center",
                      paddingVertical: 11,
                      backgroundColor: "#1877F2",
                    },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "800", color: "#FFFFFF" }}>
                    f Facebook
                  </Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.textInput}
                placeholder="Username or Email"
                placeholderTextColor="#94A3B8"
                value={authUsername}
                onChangeText={setAuthUsername}
              />
              <TextInput
                style={styles.textInput}
                placeholder="Password"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={authPassword}
                onChangeText={setAuthPassword}
              />
              <TouchableOpacity
                onPress={() => handleLogin()}
                disabled={authLoading}
                style={styles.primaryFullBtn}
              >
                <Text style={styles.primaryFullBtnText}>
                  {authLoading ? "..." : t.login}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {screenMode === "signup" && (
            <View style={styles.card}>
              <Text style={styles.pageHeading}>{t.signup}</Text>
              <View style={[styles.rowGap, { marginBottom: 14 }]}>
                <TouchableOpacity
                  disabled={authLoading}
                  onPress={() => handleSocialLogin("google")}
                  style={[
                    styles.switchChip,
                    {
                      flex: 1,
                      alignItems: "center",
                      paddingVertical: 11,
                      backgroundColor: "#FFFFFF",
                      borderWidth: 1,
                      borderColor: "#E2E8F0",
                    },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "800", color: "#0F172A" }}>
                    <Text style={{ color: "#EA4335" }}>G </Text>Google
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={authLoading}
                  onPress={() => handleSocialLogin("facebook")}
                  style={[
                    styles.switchChip,
                    {
                      flex: 1,
                      alignItems: "center",
                      paddingVertical: 11,
                      backgroundColor: "#1877F2",
                    },
                  ]}
                >
                  <Text style={{ fontSize: 13, fontWeight: "800", color: "#FFFFFF" }}>
                    f Facebook
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.coralTag}>
                que.fm/@{authUsername || "yourname"}
              </Text>
              <TextInput
                style={styles.textInput}
                placeholder="Username (e.g. omar)"
                placeholderTextColor="#94A3B8"
                value={authUsername}
                onChangeText={setAuthUsername}
              />
              <TextInput
                style={styles.textInput}
                placeholder="Display Name"
                placeholderTextColor="#94A3B8"
                value={authDisplayName}
                onChangeText={setAuthDisplayName}
              />
              <TextInput
                style={styles.textInput}
                placeholder="Email"
                placeholderTextColor="#94A3B8"
                value={authEmail}
                onChangeText={setAuthEmail}
              />
              <TextInput
                style={styles.textInput}
                placeholder="Password (6+ chars)"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={authPassword}
                onChangeText={setAuthPassword}
              />
              <TouchableOpacity
                onPress={handleSignup}
                disabled={authLoading}
                style={styles.primaryFullBtn}
              >
                <Text style={styles.primaryFullBtnText}>
                  {authLoading ? "..." : t.signup}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ============================================================================
  // 2. AUTHENTICATED APP VIEW (WALL, INBOX, PROFILE, SETTINGS)
  // ============================================================================
  const renderQACard = (item: QACardItem) => {
    const hasPoll = Boolean(item.poll_option_a && item.poll_option_b);
    const vA = item.poll_votes_a || 4;
    const vB = item.poll_votes_b || 2;
    const totalV = Math.max(1, vA + vB);
    const pctA = Math.round((vA / totalV) * 100);
    const pctB = 100 - pctA;
    const rx = item.reactions || {
      heart: item.likes_count,
      laugh: 0,
      fire: 2,
      wow: 0,
    };
    const isAuthor = currentUser?.username === item.author.username;

    return (
      <View
        key={item.answer_id}
        style={[
          styles.card,
          item.is_pinned && { borderColor: "#FF5A36", borderWidth: 2 },
        ]}
      >
        {item.is_pinned && <Text style={styles.coralTag}>{t.pinned}</Text>}

        <Text style={styles.anonLabel}>
          {item.question_is_anonymous
            ? "Anonymous"
            : `@${item.question_sender?.username}`}{" "}
          {item.question_mode === "shoutout"
            ? "• 👋 Shoutout"
            : hasPoll
              ? "• ❤️❤️ Versus Poll"
              : ""}
        </Text>

        <Text style={styles.questionText}>{item.question_body}</Text>

        {/* Interactive Versus Poll Voting */}
        {hasPoll && (
          <View style={styles.pollBox}>
            <TouchableOpacity
              onPress={() => handleVoteVersus(item.answer_id, "a")}
              style={styles.pollOptionBtn}
            >
              <Text style={styles.pollOptionText}>
                ❤️ {item.poll_option_a} ({pctA}%)
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleVoteVersus(item.answer_id, "b")}
              style={styles.pollOptionBtn}
            >
              <Text style={styles.pollOptionText}>
                🔥 {item.poll_option_b} ({pctB}%)
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.answerSection}>
          {item.is_secret && !unlockedSecrets[item.answer_id] ? (
            <TouchableOpacity
              onPress={async () => {
                try {
                  await client.unlockSecretAnswer(item.answer_id);
                  LayoutAnimation.configureNext(
                    LayoutAnimation.Presets.easeInEaseOut
                  );
                  setUnlockedSecrets((prev) => ({
                    ...prev,
                    [item.answer_id]: true,
                  }));
                } catch (e: unknown) {
                  Alert.alert(
                    "Flame Coins",
                    e instanceof Error ? e.message : "Need 50 🔥 Coins"
                  );
                }
              }}
              style={styles.secretGateBox}
            >
              <Text style={styles.secretGateTitle}>
                🙈 Secret Answer by @{item.author.username}
              </Text>
              <Text style={styles.secretGateBtn}>
                Tap to Unlock (50 🔥 Flame Coins)
              </Text>
            </TouchableOpacity>
          ) : (
            <>
              {item.text_body && (
                <Text style={styles.answerText}>{item.text_body}</Text>
              )}
              {item.audio_url && (
                <View style={styles.voiceBadge}>
                  <Text style={styles.voiceBadgeText}>
                    ▶ 15s Voice Note ({item.audio_duration_sec || 7}s) • 🎙️
                    Normal / 🕵️ Deep FX
                  </Text>
                </View>
              )}
            </>
          )}
        </View>

        {/* Emoji Reactions + Pin + Share Row */}
        <View style={styles.cardFooter}>
          <View style={styles.rowGap}>
            {(
              [
                { k: "heart", e: "❤️" },
                { k: "laugh", e: "😂" },
                { k: "fire", e: "🔥" },
                { k: "wow", e: "😮" },
              ] as const
            ).map((btn) => (
              <TouchableOpacity
                key={btn.k}
                onPress={() => handleEmojiReact(item.answer_id, btn.k)}
                style={styles.rxPill}
              >
                <Text style={styles.rxText}>
                  {btn.e} {rx[btn.k] || 0}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.rowGap}>
            <TouchableOpacity
              onPress={async () => {
                try {
                  const res = await client.toggleBookmark(item.answer_id);
                  const updateList = (list: QACardItem[]) =>
                    list.map((c) =>
                      c.answer_id === item.answer_id
                        ? { ...c, is_bookmarked: res.bookmarked }
                        : c
                    );
                  setFeed(updateList);
                  setMyAnswers(updateList);
                } catch {
                  // ignore
                }
              }}
            >
              <Text style={styles.shareText}>
                {item.is_bookmarked ? "🔖 Saved" : "🔖 Save"}
              </Text>
            </TouchableOpacity>
            {isAuthor && (
              <TouchableOpacity onPress={() => handleTogglePin(item.answer_id)}>
                <Text style={styles.shareText}>
                  {item.is_pinned ? t.unpin : t.pin}
                </Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              onPress={() =>
                setOpenThreadAnswerId(
                  openThreadAnswerId === item.answer_id ? null : item.answer_id
                )
              }
            >
              <Text style={styles.shareText}>
                {t.chatAnon} ({item.comments?.length || 0})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("light");
                const buttons: Array<{
                  text: string;
                  style?: "default" | "cancel" | "destructive";
                  onPress?: () => void;
                }> = [
                  {
                    text: "🔗 Share Permalink",
                    onPress: () =>
                      Share.share({
                        message: `${item.question_body}\n— @${item.author.username} on Que.fm\n${PUBLIC_WEB_ORIGIN}/q/${item.answer_id}`,
                      }),
                  },
                ];
                if (isAuthor) {
                  buttons.push({
                    text: item.is_pinned ? "Unpin Answer" : "📌 Pin to Profile",
                    onPress: () => handleTogglePin(item.answer_id),
                  });
                } else {
                  buttons.push({
                    text: "🚩 Report Answer",
                    style: "destructive",
                    onPress: () => {
                      client
                        .reportAnswer(
                          item.answer_id,
                          "Reported from Mobile app",
                          currentUser?.username || "mobile_user"
                        )
                        .catch(() => {});
                      Alert.alert(
                        "Reported",
                        "Thank you — our moderation team will review this."
                      );
                    },
                  });
                }
                buttons.push({ text: "Cancel", style: "cancel" });
                Alert.alert("Q&A Options", `@${item.author.username}`, buttons);
              }}
            >
              <Text style={[styles.shareText, { fontSize: 15 }]}>⋯</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Anonymous Chat Thread */}
        {openThreadAnswerId === item.answer_id && (
          <View style={styles.threadBox}>
            {(item.comments || []).map((c) => (
              <Text key={c.id} style={styles.threadComment}>
                <Text style={{ fontWeight: "800" }}>{c.author_label}: </Text>
                {c.body}
              </Text>
            ))}
            <View style={[styles.rowGap, { marginTop: 8 }]}>
              <TextInput
                style={[styles.textInput, { flex: 1, marginBottom: 0, minHeight: 38 }]}
                placeholder="Reply anonymously..."
                placeholderTextColor="#94A3B8"
                value={threadCommentBody}
                onChangeText={setThreadCommentBody}
              />
              <TouchableOpacity
                onPress={() => handleAddComment(item.answer_id)}
                style={styles.coralPillBtn}
              >
                <Text style={styles.coralPillBtnText}>Send</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView
      style={[
        styles.container,
        darkMode && { backgroundColor: "#0B0F19" },
      ]}
    >
      <StatusBar
        barStyle={darkMode ? "light-content" : "dark-content"}
        backgroundColor={darkMode ? "#111827" : "#FFFFFF"}
      />

      {/* Authenticated Top Header */}
      <View
        style={[
          styles.header,
          darkMode && {
            backgroundColor: "#111827",
            borderBottomColor: "#1E293B",
          },
        ]}
      >
        <Text style={[styles.brandTitle, darkMode && { color: "#F8FAFC" }]}>
          que<Text style={styles.brandCoral}>.fm</Text>
        </Text>

        <View style={styles.rowGap}>
          <TouchableOpacity
            onPress={() => setDarkMode(!darkMode)}
            style={styles.langPill}
          >
            <Text style={styles.langPillText}>
              {darkMode ? "☀️" : "🌙"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setLang(lang === "en" ? "ar" : "en")}
            style={styles.langPill}
          >
            <Text style={styles.langPillText}>
              {lang === "en" ? "عربي" : "EN"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              triggerHaptic("light");
              setNotifModalOpen(true);
            }}
            style={styles.langPill}
          >
            <Text style={styles.langPillText}>
              🔔{notifications.length > 0 ? ` ${notifications.length}` : ""}
            </Text>
          </TouchableOpacity>

          <Animated.View style={{ transform: [{ scale: streakPulseAnim }] }}>
            <TouchableOpacity
              onPress={async () => {
                triggerHaptic("success");
                triggerEmojiBurst("🔥");
                try {
                  const res = await client.claimDailyFlameReward();
                  const me = await client.getMe();
                  setCurrentUser(me);
                  Alert.alert("Daily Flame Reward 🔥", res.message);
                } catch (e: unknown) {
                  Alert.alert(
                    "Daily Claim",
                    e instanceof Error ? e.message : "Try again tomorrow!"
                  );
                }
              }}
              style={styles.streakPill}
            >
              <Text style={styles.streakText}>
                🎁 🔥 {currentUser?.streak_days || 3}d •{" "}
                {currentUser?.coins_balance || 150}
              </Text>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </View>

      {globalBanner && (
        <View
          style={{
            backgroundColor: "#FF3B5C",
            paddingHorizontal: 14,
            paddingVertical: 8,
            alignItems: "center",
          }}
        >
          <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "900" }}>
            📢 {globalBanner}
          </Text>
        </View>
      )}

      {networkError && (
        <TouchableOpacity
          onPress={handleRefresh}
          style={{
            backgroundColor: "#FEF2F2",
            borderBottomWidth: 1,
            borderBottomColor: "#FECACA",
            paddingHorizontal: 16,
            paddingVertical: 10,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <Text style={{ color: "#B91C1C", fontSize: 12, fontWeight: "700", flex: 1 }}>
            ⚠️ {networkError}
          </Text>
          <Text style={{ color: "#FF5A36", fontSize: 12, fontWeight: "900", marginLeft: 10 }}>
            Retry ↻
          </Text>
        </TouchableOpacity>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#FF5A36" />
        </View>
      ) : activeTab === "wall" ? (
        <Animated.ScrollView
          style={{
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          }}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#FF5A36"
              colors={["#FF5A36"]}
            />
          }
        >
          {showMobileOnboarding && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: "#FFF7ED",
                  borderColor: "#FED7AA",
                  marginBottom: 12,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <Text style={[styles.pageHeading, { marginBottom: 4, fontSize: 15 }]}>
                  ✨ Quick Start on Que.fm
                </Text>
                <TouchableOpacity onPress={() => setShowMobileOnboarding(false)}>
                  <Text style={styles.deleteText}>✕</Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.anonLabel, { marginBottom: 10 }]}>
                Share your personal link to receive anonymous questions!
              </Text>
              <View style={styles.rowGap}>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("light");
                    Share.share({
                      message: `Ask me anything anonymously on Que.fm! ${PUBLIC_WEB_ORIGIN}/u/${currentUser?.username}`,
                    });
                  }}
                  style={styles.coralPillBtn}
                >
                  <Text style={styles.coralPillBtnText}>🔗 Share My Link</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("light");
                    setActiveTab("inbox");
                  }}
                  style={styles.switchChip}
                >
                  <Text style={styles.switchChipText}>🎙️ Open Inbox</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={[styles.cardTop, { alignItems: "center", marginBottom: 10 }]}>
            <Text style={styles.pageHeading}>{t.topQuestions}</Text>
            <View style={styles.rowGap}>
              <TouchableOpacity
                onPress={() => {
                  const list = [
                    "🌶️ What is the biggest lie you ever told to get out of plans?",
                    "🎙️ Record a 15s voice note doing your best movie trailer voice!",
                    "🔥 What is something everyone pretends to like, but secretly hates?",
                  ];
                  LayoutAnimation.configureNext(
                    LayoutAnimation.Presets.easeInEaseOut
                  );
                  setWheelPrompt(list[Math.floor(Math.random() * list.length)]);
                }}
                style={styles.coralPillBtn}
              >
                <Text style={styles.coralPillBtnText}>🎡 Spin Wheel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  try {
                    const up = await client.boostProfileWithCoins();
                    setCurrentUser(up);
                    Alert.alert(
                      "Boosted!",
                      `⚡ @${up.username} is now featured #1 on the Wall!`
                    );
                  } catch (e: unknown) {
                    Alert.alert(
                      "Flame Coins",
                      e instanceof Error ? e.message : "Need 50 🔥"
                    );
                  }
                }}
                style={styles.switchChip}
              >
                <Text style={styles.switchChipText}>⚡ Boost (50 🔥)</Text>
              </TouchableOpacity>
            </View>
          </View>

          {wheelPrompt && (
            <View style={[styles.card, { borderColor: "#FF5A36", borderWidth: 2 }]}>
              <Text style={styles.coralTag}>🎡 Q&A WHEEL CHALLENGE (+25 🔥)</Text>
              <Text style={styles.questionText}>{wheelPrompt}</Text>
              <TouchableOpacity
                onPress={() => {
                  setAskBody(wheelPrompt);
                  setAskModalOpen(true);
                }}
                style={styles.replyOpenBtn}
              >
                <Text style={styles.replyOpenBtnText}>Answer Challenge</Text>
              </TouchableOpacity>
            </View>
          )}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 16 }}
          >
            {topQuestions.map((tq) => (
              <View
                key={tq.id}
                style={[
                  styles.topQCard,
                  {
                    backgroundColor: "#0F172A",
                    borderColor: "#1E293B",
                    borderRadius: 18,
                    width: 152,
                    minHeight: 168,
                    justifyContent: "space-between",
                    padding: 14,
                  },
                ]}
              >
                <Text style={[styles.topQAuthor, { color: "#FED7AA" }]}>🔥 {tq.author_name}</Text>
                <Text style={[styles.topQBody, { color: "#FFFFFF", fontWeight: "800" }]} numberOfLines={4}>
                  {tq.prompt_body}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setAskBody(tq.prompt_body);
                    setAskModalOpen(true);
                  }}
                  style={[
                    styles.topQBtn,
                    {
                      backgroundColor: "rgba(255,90,54,0.92)",
                      borderRadius: 999,
                      paddingVertical: 7,
                    },
                  ]}
                >
                  <Text style={[styles.topQBtnText, { color: "#FFFFFF", fontWeight: "900" }]}>
                    {lang === "ar" ? "أجب" : "Answer"}
                  </Text>
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>

          {/* Top Creators Streak Leaderboard */}
          <View style={styles.card}>
            <Text style={styles.coralTag}>🔥 {t.topCreators}</Text>
            {creators.slice(0, 3).map((c, idx) => (
              <View key={c.id} style={styles.leaderRow}>
                <Text style={styles.leaderName}>
                  #{idx + 1} {c.display_name} (@{c.username})
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setAskTargetUsername(c.username);
                    setAskModalOpen(true);
                  }}
                  style={{
                    backgroundColor: "#FFF7ED",
                    borderColor: "#FED7AA",
                    borderWidth: 1,
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: "800", color: "#FF5A36" }}>
                    {lang === "ar" ? "اسأل" : "Ask"}
                  </Text>
                </TouchableOpacity>
                <Text style={styles.streakText}>
                  🔥 {c.streak_days || 0}d • {c.total_likes_count || 0} ❤️
                </Text>
              </View>
            ))}
          </View>

          {/* Feed Filter Switch (All | Voice | Following | Saved) */}
          <View style={[styles.rowGap, { marginBottom: 12 }]}>
            {(
              [
                { id: "discover", label: t.all },
                { id: "voice", label: t.voice },
                { id: "following", label: t.following },
                { id: "saved", label: "🔖 Saved" },
              ] as const
            ).map((ft) => (
              <TouchableOpacity
                key={ft.id}
                onPress={() => setFeedTab(ft.id)}
                style={[
                  styles.switchChip,
                  feedTab === ft.id && styles.switchChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.switchChipText,
                    feedTab === ft.id && styles.switchChipTextActive,
                  ]}
                >
                  {ft.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Topic / Hashtag Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 12 }}
          >
            {(
              [
                { id: "all", label: "✨ All Topics" },
                { id: "general", label: "#general" },
                { id: "hot_takes", label: "🔥 #hot_takes" },
                { id: "late_night", label: "🌙 #late_night" },
                { id: "tech_career", label: "🚀 #tech_career" },
              ] as const
            ).map((tp) => (
              <TouchableOpacity
                key={tp.id}
                onPress={() => setSelectedTopic(tp.id)}
                style={[
                  styles.switchChip,
                  { marginRight: 6 },
                  selectedTopic === tp.id && styles.switchChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.switchChipText,
                    selectedTopic === tp.id && styles.switchChipTextActive,
                  ]}
                >
                  {tp.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Live Wall Search Input on Mobile */}
          <TextInput
            style={[styles.textInput, { marginBottom: 12, minHeight: 38 }]}
            placeholder="🔍 Search questions, answers, or #topics..."
            placeholderTextColor="#94A3B8"
            value={wallSearchQuery}
            onChangeText={setWallSearchQuery}
          />

          {feed.length === 0 ? (
            <View style={[styles.card, { alignItems: "center", paddingVertical: 28 }]}>
              <Text style={{ fontSize: 28, marginBottom: 8 }}>✨</Text>
              <Text style={[styles.pageHeading, { marginBottom: 4 }]}>
                {lang === "ar" ? "لا توجد إجابات هنا بعد" : "No Q&A cards here yet"}
              </Text>
              <Text style={[styles.heroSub, { textAlign: "center", marginBottom: 14 }]}>
                {lang === "ar"
                  ? "جرّب مسح البحث أو اختيار موضوع آخر."
                  : "Try clearing your search or switching to another topic."}
              </Text>
              {(wallSearchQuery || selectedTopic !== "all" || feedTab !== "discover") && (
                <TouchableOpacity
                  onPress={() => {
                    setWallSearchQuery("");
                    setSelectedTopic("all");
                    setFeedTab("discover");
                  }}
                  style={styles.coralPillBtn}
                >
                  <Text style={styles.coralPillBtnText}>
                    {lang === "ar" ? "عرض كل الإجابات" : "Show All Answers"}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            feed.map(renderQACard)
          )}
        </Animated.ScrollView>
      ) : activeTab === "inbox" ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#FF5A36"
              colors={["#FF5A36"]}
            />
          }
        >
          {showMobileOnboarding && (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: "#FFF7ED",
                  borderColor: "#FED7AA",
                  marginBottom: 12,
                },
              ]}
            >
              <View style={styles.cardTop}>
                <Text style={[styles.pageHeading, { marginBottom: 4, fontSize: 15 }]}>
                  ✨ Quick Start on Que.fm
                </Text>
                <TouchableOpacity onPress={() => setShowMobileOnboarding(false)}>
                  <Text style={styles.deleteText}>✕</Text>
                </TouchableOpacity>
              </View>
              <Text style={[styles.anonLabel, { marginBottom: 10 }]}>
                Share your personal link to receive anonymous questions!
              </Text>
              <View style={styles.rowGap}>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("light");
                    Share.share({
                      message: `Ask me anything anonymously on Que.fm! ${PUBLIC_WEB_ORIGIN}/u/${currentUser?.username}`,
                    });
                  }}
                  style={styles.coralPillBtn}
                >
                  <Text style={styles.coralPillBtnText}>🔗 Share My Link</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic("light");
                    setActiveTab("inbox");
                  }}
                  style={styles.switchChip}
                >
                  <Text style={styles.switchChipText}>🎙️ Open Inbox</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={[styles.cardTop, { alignItems: "center", marginBottom: 10 }]}>
            <Text style={styles.pageHeading}>{t.inbox}</Text>
            <View style={styles.rowGap}>
              <TouchableOpacity
                onPress={handleReceiveRandomQuestion}
                style={styles.coralPillBtn}
              >
                <Text style={styles.coralPillBtnText}>{t.randomQ}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  Share.share({
                    message: `Ask me anything anonymously on Que.fm! ${PUBLIC_WEB_ORIGIN}/@${currentUser?.username}`,
                  })
                }
                style={styles.switchChip}
              >
                <Text style={styles.switchChipText}>📲 IG/WA Story</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginBottom: 10 }}
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "vip", label: "👑 VIP Super" },
                { id: "friend", label: "👋 Questions" },
                { id: "shoutout", label: "💬 Shoutouts" },
                { id: "personal", label: "❓ Personal" },
                { id: "blocked", label: "🛡️ Filtered" },
              ] as const
            ).map((pil) => (
              <TouchableOpacity
                key={pil.id}
                onPress={() => setInboxFilter(pil.id)}
                style={[
                  styles.switchChip,
                  { marginRight: 6 },
                  inboxFilter === pil.id && styles.switchChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.switchChipText,
                    inboxFilter === pil.id && styles.switchChipTextActive,
                  ]}
                >
                  {pil.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Green Status Strip */}
          <View style={styles.greenStrip}>
            <Text style={styles.greenStripText}>
              {t.newQuestionsBanner(inbox.length)}
            </Text>
          </View>

          {inbox.map((item) => {
            const isOpen = replyingToId === item.id;
            const showClues = expandedClueId === item.id;
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.anonLabel}>
                    {item.is_anonymous
                      ? "🕵️ Anonymous"
                      : `@${item.sender?.username}`}{" "}
                    {item.question_mode === "shoutout"
                      ? "• 👋 Shoutout"
                      : item.question_mode === "versus"
                        ? "• ❤️❤️ Versus"
                        : ""}
                  </Text>
                  {item.is_anonymous && (
                    <TouchableOpacity
                      onPress={() =>
                        setExpandedClueId(showClues ? null : item.id)
                      }
                    >
                      <Text style={styles.shareText}>{t.senderHint}</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <Text style={styles.questionText}>{item.body}</Text>

                {showClues && (
                  <View style={styles.clueBox}>
                    {(item.safe_clues || ["📍 Verified Web/Mobile", "🛡️ SAFE"]).map(
                      (cl, ci) => (
                        <Text key={ci} style={styles.clueText}>
                          {cl}
                        </Text>
                      )
                    )}
                  </View>
                )}

                {!isOpen ? (
                  <TouchableOpacity
                    onPress={() => {
                      setReplyingToId(item.id);
                      setReplyText("");
                      setHasAttachedVoice(false);
                    }}
                    style={styles.replyOpenBtn}
                  >
                    <Text style={styles.replyOpenBtnText}>{t.reply}</Text>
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
                        onPress={() => {
                          if (isRecordingVoice) {
                            setIsRecordingVoice(false);
                            setHasAttachedVoice(true);
                          } else {
                            setVoiceDurationSec(0);
                            setHasAttachedVoice(false);
                            setIsRecordingVoice(true);
                          }
                        }}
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
                          {publishing ? "..." : t.postAnswer}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </ScrollView>
      ) : activeTab === "profile" ? (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#FF5A36"
              colors={["#FF5A36"]}
            />
          }
        >
          <View style={[styles.card, { padding: 0, overflow: "hidden" }]}>
            {/* Full-Width Cover Banner + Avatar Photo */}
            <View style={{ height: 140, backgroundColor: "#0F172A", position: "relative" }}>
              <Image
                source={{
                  uri:
                    client.resolveMediaUrl(currentUser?.cover_url) ||
                    "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=80",
                }}
                style={{ width: "100%", height: "100%", opacity: 0.85 }}
                resizeMode="cover"
              />
              <TouchableOpacity
                onPress={() => setMediaTarget("cover")}
                style={{
                  position: "absolute",
                  top: 10,
                  right: 10,
                  backgroundColor: "rgba(0,0,0,0.6)",
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 99,
                }}
              >
                <Text style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "800" }}>
                  📷 Edit Cover
                </Text>
              </TouchableOpacity>
            </View>

            <View style={{ padding: 16 }}>
              <View style={[styles.cardTop, { marginTop: -44, alignItems: "flex-end" }]}>
                <TouchableOpacity
                  onPress={() => setMediaTarget("avatar")}
                  style={{ position: "relative" }}
                >
                  <Image
                    source={{
                      uri:
                        client.resolveMediaUrl(currentUser?.avatar_url) ||
                        `https://api.dicebear.com/9.x/glass/svg?seed=${currentUser?.username}`,
                    }}
                    style={{
                      width: 76,
                      height: 76,
                      borderRadius: 38,
                      borderWidth: 3,
                      borderColor: "#FFFFFF",
                      backgroundColor: "#1E293B",
                    }}
                  />
                  <View
                    style={{
                      position: "absolute",
                      bottom: 0,
                      right: -2,
                      backgroundColor: "#FF5A36",
                      borderRadius: 12,
                      paddingHorizontal: 5,
                      paddingVertical: 2,
                    }}
                  >
                    <Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "900" }}>
                      📷
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.rowGap}>
                  <TouchableOpacity
                    onPress={async () => {
                      try {
                        const stats = await client.getCreatorAnalytics();
                        setAnalyticsData(stats);
                        setInsightsModalOpen(true);
                      } catch {
                        // ignore
                      }
                    }}
                    style={styles.switchChip}
                  >
                    <Text style={styles.switchChipText}>📊 Insights</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setQrModalOpen(true)}
                    style={styles.switchChip}
                  >
                    <Text style={styles.switchChipText}>{t.qrCode}</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={{ marginTop: 10 }}>
                <Text style={styles.pageHeading}>
                  {currentUser?.display_name} {currentUser?.mood_emoji || "😂"}
                </Text>
                <Text style={styles.coralTag}>
                  @{currentUser?.username} • ● Online
                </Text>
              </View>
              <Text style={styles.answerText}>{currentUser?.bio}</Text>

              <View style={[styles.rowGap, { marginTop: 10 }]}>
                <View style={styles.switchChip}>
                  <Text style={styles.switchChipText}>
                    🔒 {currentUser?.followers_count || 0} Followers
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={async () => {
                    try {
                      const list = await client.getMyFollowing();
                      setFollowingList(list);
                      setFollowingModalOpen(true);
                    } catch {
                      // ignore
                    }
                  }}
                  style={styles.switchChip}
                >
                  <Text style={[styles.switchChipText, { color: "#FF5A36" }]}>
                    Following ({currentUser?.following_count || 0}) ↗
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={[styles.rowGap, { marginTop: 12 }]}>
                {(["latest", "top"] as const).map((st) => (
                  <TouchableOpacity
                    key={st}
                    onPress={() => setProfileSort(st)}
                    style={[
                      styles.switchChip,
                      profileSort === st && styles.switchChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.switchChipText,
                        profileSort === st && styles.switchChipTextActive,
                      ]}
                    >
                      {st.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>

          {myAnswers.length === 0 ? (
            <View style={[styles.card, { alignItems: "center", paddingVertical: 26 }]}>
              <Text style={{ fontSize: 26, marginBottom: 8 }}>🎙️</Text>
              <Text style={[styles.pageHeading, { marginBottom: 4 }]}>
                {lang === "ar" ? "لا توجد إجابات منشورة بعد" : "No answers published yet"}
              </Text>
              <Text style={[styles.heroSub, { textAlign: "center", marginBottom: 14 }]}>
                {lang === "ar"
                  ? "شارك رابطك الشخصي لتبدأ في استقبال الأسئلة المجهولة!"
                  : "Share your personal Que.fm link to start receiving anonymous questions!"}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  Share.share({
                    message: `Ask me anything anonymously on Que.fm! ${PUBLIC_WEB_ORIGIN}/u/${currentUser?.username}`,
                  })
                }
                style={styles.coralPillBtn}
              >
                <Text style={styles.coralPillBtnText}>
                  {lang === "ar" ? "🔗 مشاركة رابطي" : "🔗 Share My Que.fm Link"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            myAnswers.map(renderQACard)
          )}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Email Verification (6-Digit OTP) Card */}
          <View style={styles.card}>
            <Text style={styles.pageHeading}>✉️ Email Verification</Text>
            {emailOtpVerified ? (
              <Text style={{ color: "#059669", fontSize: 13, fontWeight: "800" }}>
                ✓ Your email is verified!
              </Text>
            ) : (
              <>
                <Text style={[styles.anonLabel, { marginBottom: 8 }]}>
                  Send a 6-digit verification code to your registered email address.
                </Text>
                <TouchableOpacity
                  onPress={async () => {
                    triggerHaptic("light");
                    try {
                      const res = await client.sendEmailVerificationCode();
                      if (res.sent) setEmailOtpSent(true);
                      Alert.alert("Email Verification", res.message);
                    } catch (err: unknown) {
                      Alert.alert(
                        "Error",
                        err instanceof Error ? err.message : "Could not send code"
                      );
                    }
                  }}
                  style={[styles.primaryFullBtn, { marginBottom: 10 }]}
                >
                  <Text style={styles.primaryFullBtnText}>
                    {emailOtpSent ? "Resend 6-Digit Code" : "Send 6-Digit Code to Email"}
                  </Text>
                </TouchableOpacity>
                {emailOtpSent && (
                  <View style={styles.rowGap}>
                    <TextInput
                      style={[styles.textInput, { flex: 1, marginBottom: 0, minHeight: 40 }]}
                      placeholder="6-digit code"
                      placeholderTextColor="#94A3B8"
                      keyboardType="number-pad"
                      maxLength={6}
                      value={emailOtpCode}
                      onChangeText={setEmailOtpCode}
                    />
                    <TouchableOpacity
                      onPress={async () => {
                        try {
                          const res = await client.confirmEmailVerificationCode(emailOtpCode);
                          setEmailOtpVerified(true);
                          setEmailOtpCode("");
                          triggerHaptic("success");
                          Alert.alert("Verified ✓", res.message);
                        } catch (err: unknown) {
                          Alert.alert(
                            "Invalid Code",
                            err instanceof Error ? err.message : "Try again"
                          );
                        }
                      }}
                      style={[styles.coralPillBtn, { backgroundColor: "#059669" }]}
                    >
                      <Text style={styles.coralPillBtnText}>Verify ✓</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            )}
          </View>

          {/* Custom Profile Accent & Share My Que.fm Stats */}
          <View style={styles.card}>
            <Text style={styles.pageHeading}>🎨 Profile Accent &amp; Vibe Stats</Text>
            <View style={[styles.rowGap, { flexWrap: "wrap", marginBottom: 12 }]}>
              {(
                [
                  { id: "sunset-glow", label: "Coral", hex: "#FF5A36" },
                  { id: "neon-pulse", label: "Violet", hex: "#7C3AED" },
                  { id: "cyber-mint", label: "Emerald", hex: "#059669" },
                  { id: "midnight", label: "Ocean", hex: "#0284C7" },
                ] as const
              ).map((sw) => (
                <TouchableOpacity
                  key={sw.id}
                  onPress={async () => {
                    triggerHaptic("light");
                    try {
                      const updated = await client.updateProfile({
                        theme_preference: sw.id,
                      });
                      setCurrentUser(updated);
                      Alert.alert("Theme Saved 🎨", `Accent set to ${sw.label}!`);
                    } catch {
                      // ignore
                    }
                  }}
                  style={[
                    styles.switchChip,
                    {
                      backgroundColor:
                        currentUser?.theme_preference === sw.id ? sw.hex : "#F1F5F9",
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color:
                        currentUser?.theme_preference === sw.id ? "#FFFFFF" : "#334155",
                    }}
                  >
                    {sw.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("success");
                Share.share({
                  message: `Join me on Que.fm & we BOTH get +100 🔥 Flame Coins! ${PUBLIC_WEB_ORIGIN}/signup?ref=${currentUser?.username}`,
                });
              }}
              style={[styles.primaryFullBtn, { backgroundColor: "#FF5A36", marginBottom: 10 }]}
            >
              <Text style={styles.primaryFullBtnText}>🎁 Invite Friends (+100 🔥 Each)</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                triggerHaptic("success");
                Share.share({
                  message: `My Que.fm Vibe Stats 🔥\n• ${currentUser?.answered_count || 0} Q&As Answered\n• ${currentUser?.streak_days || 3}d Flame Streak\nAsk me anything: ${PUBLIC_WEB_ORIGIN}/u/${currentUser?.username}`,
                });
              }}
              style={[styles.primaryFullBtn, { backgroundColor: "#0F172A" }]}
            >
              <Text style={styles.primaryFullBtnText}>📊 Share My Que.fm Stats</Text>
            </TouchableOpacity>
          </View>

          {/* Verified Profile Badge Request Card */}
          <View style={styles.card}>
            <Text style={styles.pageHeading}>Verified Profile Badge ✓</Text>
            {currentUser?.is_verified ? (
              <Text style={{ color: "#0284C7", fontSize: 13, fontWeight: "800" }}>
                ✓ Your profile is officially verified on Que.fm!
              </Text>
            ) : (
              <>
                <Text style={[styles.anonLabel, { marginBottom: 8 }]}>
                  Request an official blue checkmark reviewed by the Que.fm Admin team.
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Why should your account be verified?"
                  placeholderTextColor="#94A3B8"
                  value={verifReason}
                  onChangeText={setVerifReason}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Optional social link (Instagram, TikTok, X)"
                  placeholderTextColor="#94A3B8"
                  value={verifSocialLink}
                  onChangeText={setVerifSocialLink}
                />
                <TouchableOpacity
                  disabled={submittingVerif}
                  onPress={async () => {
                    if (verifReason.trim().length < 5) {
                      Alert.alert("Verified Badge", "Please enter at least 5 characters.");
                      return;
                    }
                    setSubmittingVerif(true);
                    try {
                      await client.submitVerificationRequest({
                        reason: verifReason.trim(),
                        social_link: verifSocialLink.trim() || undefined,
                      });
                      setVerifReason("");
                      setVerifSocialLink("");
                      Alert.alert(
                        "Request Sent ✓",
                        "Your verification request has been sent to the Admin Controller!"
                      );
                    } catch (err: unknown) {
                      Alert.alert(
                        "Request Error",
                        err instanceof Error ? err.message : "Could not submit request"
                      );
                    } finally {
                      setSubmittingVerif(false);
                    }
                  }}
                  style={[styles.primaryFullBtn, { backgroundColor: "#0EA5E9" }]}
                >
                  <Text style={styles.primaryFullBtnText}>
                    {submittingVerif ? "Submitting..." : "Request Verified Badge ✓"}
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.pageHeading}>{t.settings}</Text>
            <Text style={styles.anonLabel}>
              Smart Vibe Shield (Zero-Bot AI Filter)
            </Text>
            <View style={styles.filterRow}>
              {(["chill", "balanced", "strict"] as VibeFilterLevel[]).map(
                (lvl) => (
                  <TouchableOpacity
                    key={lvl}
                    onPress={async () => {
                      const updated = await client.updateProfile({
                        vibe_filter_level: lvl,
                      });
                      setCurrentUser(updated);
                    }}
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
                      {lvl.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                )
              )}
            </View>

            <View style={[styles.cardTop, { marginTop: 18, alignItems: "center" }]}>
              <Text style={styles.answerText}>Allow anonymous questions</Text>
              <Switch
                value={currentUser?.allow_anonymous ?? true}
                onValueChange={async (val) => {
                  const updated = await client.updateProfile({
                    allow_anonymous: val,
                  });
                  setCurrentUser(updated);
                }}
                trackColor={{ false: "#CBD5E1", true: "#FF5A36" }}
              />
            </View>

            {/* Custom Muted Words (Personal Vibe Shield) */}
            <View style={{ marginTop: 18 }}>
              <Text style={styles.anonLabel}>
                🛡️ Custom Muted Words (comma-separated)
              </Text>
              <TextInput
                style={[styles.textInput, { marginTop: 6 }]}
                placeholder="e.g. spoilers, crypto, promo"
                placeholderTextColor="#94A3B8"
                value={mutedWordsInput}
                onChangeText={setMutedWordsInput}
              />
              <TouchableOpacity
                onPress={async () => {
                  try {
                    const updated = await client.updateProfile({
                      muted_words: mutedWordsInput.trim() || null,
                    });
                    setCurrentUser(updated);
                    Alert.alert("Saved", "Custom muted words updated!");
                  } catch {
                    // ignore
                  }
                }}
                style={styles.switchChip}
              >
                <Text style={styles.switchChipText}>Save Muted Words</Text>
              </TouchableOpacity>
            </View>

            {/* Change Password */}
            <View style={{ marginTop: 20 }}>
              <Text style={styles.anonLabel}>Update Password</Text>
              <TextInput
                style={[styles.textInput, { marginTop: 6 }]}
                placeholder="Current Password"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={currentPassword}
                onChangeText={setCurrentPassword}
              />
              <TextInput
                style={styles.textInput}
                placeholder="New Password (6+ chars)"
                placeholderTextColor="#94A3B8"
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
              />
              <TouchableOpacity
                onPress={async () => {
                  try {
                    const res = await client.changePassword(
                      currentPassword,
                      newPassword
                    );
                    setCurrentPassword("");
                    setNewPassword("");
                    Alert.alert("Success", res.message);
                  } catch (e: unknown) {
                    Alert.alert(
                      "Error",
                      e instanceof Error ? e.message : "Failed"
                    );
                  }
                }}
                style={styles.switchChip}
              >
                <Text style={styles.switchChipText}>Save New Password</Text>
              </TouchableOpacity>
            </View>

            {/* Privacy & Spam Cleanup in Mobile Settings */}
            <View style={[styles.rowGap, { marginTop: 16 }]}>
              <TouchableOpacity
                onPress={async () => {
                  try {
                    const res = await client.clearBlockedInbox();
                    Alert.alert("Spam Cleared", res.message);
                  } catch {
                    // ignore
                  }
                }}
                style={styles.switchChip}
              >
                <Text style={styles.switchChipText}>
                  🧹 Clear Filtered Spam Inbox
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={handleLogout}
              style={[styles.primaryFullBtn, { marginTop: 22, backgroundColor: "#E11D48" }]}
            >
              <Text style={styles.primaryFullBtnText}>{t.logout}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* Native Notifications Modal (Click-Outside-to-Close) */}
      <Modal
        visible={notifModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setNotifModalOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setNotifModalOpen(false)}
          style={styles.modalBackdrop}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalCard}>
            <View style={styles.cardTop}>
              <Text style={styles.pageHeading}>🔔 Notifications</Text>
              <TouchableOpacity onPress={() => setNotifModalOpen(false)}>
                <Text style={styles.deleteText}>✕ Close</Text>
              </TouchableOpacity>
            </View>
            {notifications.length === 0 ? (
              <Text style={[styles.heroSub, { textAlign: "center", paddingVertical: 18 }]}>
                You&apos;re all caught up! No new notifications yet.
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 320 }}>
                {notifications.map((n) => (
                  <View
                    key={n.id}
                    style={{
                      paddingVertical: 10,
                      borderBottomWidth: 1,
                      borderBottomColor: "#F1F5F9",
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: "700", color: "#0F172A" }}>
                      {n.message}
                    </Text>
                  </View>
                ))}
              </ScrollView>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Floating Emoji Burst Overlay */}
      {burstEmoji && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            bottom: 110,
            alignSelf: "center",
            zIndex: 99,
            opacity: burstOpacity,
            transform: [
              { translateY: burstTranslateY },
              { scale: burstScale },
            ],
          }}
        >
          <Text style={{ fontSize: 44 }}>{burstEmoji}</Text>
        </Animated.View>
      )}

      {/* Ask Composer Modal ('+' Floating Button) */}
      <Modal
        visible={askModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAskModalOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setAskModalOpen(false)}
          style={styles.modalBackdrop}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalCard}>
            <View style={styles.cardTop}>
              <Text style={styles.pageHeading}>Ask Question</Text>
              <TouchableOpacity onPress={() => setAskModalOpen(false)}>
                <Text style={styles.deleteText}>✕ Close</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.rowGap, { marginBottom: 12 }]}>
              {(
                [
                  { id: "shoutout", label: "👋 Ask people" },
                  { id: "friend", label: "❓ Ask Friend" },
                  { id: "versus", label: "❤️❤️ Versus" },
                ] as const
              ).map((m) => (
                <TouchableOpacity
                  key={m.id}
                  onPress={() => setAskMode(m.id)}
                  style={[
                    styles.switchChip,
                    askMode === m.id && styles.switchChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.switchChipText,
                      askMode === m.id && styles.switchChipTextActive,
                    ]}
                  >
                    {m.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.textInput}
              multiline
              placeholder="What, when, why... ask"
              placeholderTextColor="#94A3B8"
              value={askBody}
              onChangeText={setAskBody}
            />

            {askMode === "versus" && (
              <View style={styles.rowGap}>
                <TextInput
                  style={[styles.textInput, { flex: 1 }]}
                  placeholder="Option A"
                  value={pollOptA}
                  onChangeText={setPollOptA}
                />
                <TextInput
                  style={[styles.textInput, { flex: 1 }]}
                  placeholder="Option B"
                  value={pollOptB}
                  onChangeText={setPollOptB}
                />
              </View>
            )}

            <View style={styles.actionRow}>
              <View style={styles.rowGap}>
                <TouchableOpacity
                  onPress={() => setAskAnon(!askAnon)}
                  style={styles.switchChip}
                >
                  <Text style={styles.switchChipText}>
                    {askAnon ? "🕵️ Anonym" : "Public"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setAskSuperVip(!askSuperVip)}
                  style={[
                    styles.switchChip,
                    askSuperVip && styles.switchChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.switchChipText,
                      askSuperVip && styles.switchChipTextActive,
                    ]}
                  >
                    👑 VIP (25 🔥)
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={handleSendQuestionFromModal}
                style={styles.postBtn}
              >
                <Text style={styles.postBtnText}>Send →</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* QR Code Badge Modal */}
      <Modal
        visible={qrModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQrModalOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setQrModalOpen(false)}
          style={styles.modalBackdrop}
        >
          <TouchableOpacity
            activeOpacity={1}
            style={[styles.modalCard, { alignItems: "center" }]}
          >
            <Text style={styles.pageHeading}>
              que.fm/@{currentUser?.username}
            </Text>
            <Text style={[styles.anonLabel, { marginBottom: 16 }]}>
              Scan to ask @{currentUser?.username} anonymously
            </Text>
            <TouchableOpacity
              onPress={() => setQrModalOpen(false)}
              style={styles.coralPillBtn}
            >
              <Text style={styles.coralPillBtnText}>Done</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Creator Analytics & Insights Modal */}
      <Modal
        visible={insightsModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setInsightsModalOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setInsightsModalOpen(false)}
          style={styles.modalBackdrop}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalCard}>
            <Text style={styles.pageHeading}>
              📊 Creator Insights (@{currentUser?.username})
            </Text>
            {analyticsData && (
              <View style={{ marginVertical: 12, gap: 6 }}>
                <Text style={styles.answerText}>
                  👁️ Profile Views: {analyticsData.profile_views}
                </Text>
                <Text style={styles.answerText}>
                  ✅ Response Rate: {analyticsData.response_rate_percent}% (
                  {analyticsData.answered_count}/
                  {analyticsData.total_questions_received})
                </Text>
                <Text style={styles.answerText}>
                  ❤️ Total Likes & Reacts: {analyticsData.total_likes_count}
                </Text>
                <Text style={styles.answerText}>
                  👑 VIP Super Asks: {analyticsData.super_asks_received}
                </Text>
                <Text style={styles.answerText}>
                  🎙️ Voice Replies: {analyticsData.voice_answers_count} • 🛡️ Bots
                  Blocked: {analyticsData.blocked_spam_count}
                </Text>
              </View>
            )}
            <TouchableOpacity
              onPress={() => setInsightsModalOpen(false)}
              style={styles.coralPillBtn}
            >
              <Text style={[styles.coralPillBtnText, { textAlign: "center" }]}>
                Done
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Following List Modal (Followers remain strictly private!) */}
      <Modal
        visible={followingModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFollowingModalOpen(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setFollowingModalOpen(false)}
          style={styles.modalBackdrop}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalCard}>
            <Text style={styles.pageHeading}>
              Creators You Follow ({followingList.length})
            </Text>
            <Text style={[styles.anonLabel, { marginBottom: 10 }]}>
              🔒 Who follows you remains strictly private on Que.fm
            </Text>
            {followingList.length === 0 ? (
              <Text style={styles.answerText}>
                You aren&apos;t following anyone yet.
              </Text>
            ) : (
              followingList.map((fu) => (
                <View key={fu.id} style={styles.leaderRow}>
                  <Text style={styles.leaderName}>
                    {fu.display_name} (@{fu.username})
                  </Text>
                  <TouchableOpacity
                    onPress={async () => {
                      await client.toggleFollow(fu.username);
                      setFollowingList((prev) =>
                        prev.filter((u) => u.id !== fu.id)
                      );
                    }}
                  >
                    <Text style={styles.deleteText}>Unfollow</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
            <TouchableOpacity
              onPress={() => setFollowingModalOpen(false)}
              style={[styles.coralPillBtn, { marginTop: 14 }]}
            >
              <Text style={[styles.coralPillBtnText, { textAlign: "center" }]}>
                Done
              </Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Mobile Camera / Gallery / Preset Picker Modal */}
      <Modal
        visible={mediaTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMediaTarget(null)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setMediaTarget(null)}
          style={styles.modalBackdrop}
        >
          <TouchableOpacity activeOpacity={1} style={styles.modalCard}>
            <Text style={styles.pageHeading}>
              {mediaTarget === "avatar"
                ? "Update Profile Picture"
                : "Update Cover Banner"}
            </Text>
            <Text style={[styles.anonLabel, { marginBottom: 14 }]}>
              Choose from your device gallery or open your camera
            </Text>

            <TouchableOpacity
              disabled={uploadingMedia}
              onPress={() => handlePickDeviceMedia("gallery")}
              style={[styles.primaryFullBtn, { marginBottom: 10 }]}
            >
              <Text style={styles.primaryFullBtnText}>
                {uploadingMedia ? "Uploading..." : "🖼️ Choose from Gallery"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              disabled={uploadingMedia}
              onPress={() => handlePickDeviceMedia("camera")}
              style={[
                styles.primaryFullBtn,
                { marginBottom: 10, backgroundColor: "#0F172A" },
              ]}
            >
              <Text style={styles.primaryFullBtnText}>
                📸 Open Camera &amp; Take Photo
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setMediaTarget(null)}
              style={[styles.switchChip, { alignItems: "center", paddingVertical: 10 }]}
            >
              <Text style={styles.switchChipText}>Cancel</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      {/* Bottom Navigation Bar with Floating Coral '+' Button */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          onPress={() => setActiveTab("wall")}
          style={[styles.tabItem, activeTab === "wall" && styles.tabItemActive]}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "wall" && styles.tabTextActive,
            ]}
          >
            {t.wall}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab("inbox")}
          style={[
            styles.tabItem,
            activeTab === "inbox" && styles.tabItemActive,
          ]}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "inbox" && styles.tabTextActive,
            ]}
          >
            {t.inbox} ({inbox.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setAskModalOpen(true)}
          style={styles.floatingPlusBtn}
        >
          <Text style={styles.floatingPlusText}>+</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab("profile")}
          style={[
            styles.tabItem,
            activeTab === "profile" && styles.tabItemActive,
          ]}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "profile" && styles.tabTextActive,
            ]}
          >
            {t.profile}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab("settings")}
          style={[
            styles.tabItem,
            activeTab === "settings" && styles.tabItemActive,
          ]}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "settings" && styles.tabTextActive,
            ]}
          >
            {t.settings}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  publicHeader: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
  },
  publicCenter: { padding: 20, justifyContent: "center" },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  brandTitle: { color: "#0F172A", fontSize: 22, fontWeight: "900" },
  brandCoral: { color: "#FF5A36" },
  rowGap: { flexDirection: "row", alignItems: "center", gap: 6 },
  langPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#F8FAFC",
  },
  langPillText: { color: "#334155", fontSize: 11, fontWeight: "800" },
  streakPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    backgroundColor: "#FFF7ED",
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  streakText: { color: "#FF5A36", fontSize: 11, fontWeight: "800" },
  ghostBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  ghostBtnText: { color: "#334155", fontSize: 13, fontWeight: "700" },
  coralPillBtn: {
    backgroundColor: "#FF5A36",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 99,
  },
  coralPillBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  coralTag: {
    color: "#FF5A36",
    fontSize: 11,
    fontWeight: "800",
    marginBottom: 6,
  },
  heroHeadline: {
    color: "#0F172A",
    fontSize: 26,
    fontWeight: "900",
    marginBottom: 8,
  },
  heroSub: {
    color: "#475569",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  claimRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  claimPrefix: { color: "#94A3B8", fontSize: 15, fontWeight: "800" },
  claimInput: {
    flex: 1,
    color: "#0F172A",
    fontSize: 15,
    fontWeight: "800",
    paddingVertical: 12,
  },
  primaryFullBtn: {
    backgroundColor: "#FF5A36",
    paddingVertical: 14,
    borderRadius: 99,
    alignItems: "center",
  },
  primaryFullBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "800" },
  linkText: { color: "#FF5A36", fontSize: 12, fontWeight: "700" },
  demoStrip: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    alignItems: "center",
  },
  switchChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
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
    fontWeight: "900",
    marginBottom: 10,
  },
  topQCard: {
    width: 155,
    backgroundColor: "#0F172A",
    borderRadius: 18,
    padding: 14,
    marginRight: 10,
    justifyContent: "space-between",
  },
  topQAuthor: { color: "#FBBF24", fontSize: 10, fontWeight: "800" },
  topQBody: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    marginVertical: 12,
  },
  topQBtn: {
    borderRadius: 99,
    borderWidth: 1,
    borderColor: "#FFFFFF",
    paddingVertical: 5,
    alignItems: "center",
  },
  topQBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "800" },
  leaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  leaderName: { color: "#0F172A", fontSize: 12, fontWeight: "800" },
  greenStrip: {
    backgroundColor: "#A3C940",
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  greenStripText: { color: "#FFFFFF", fontSize: 12, fontWeight: "800" },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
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
  deleteText: { color: "#94A3B8", fontSize: 12, fontWeight: "700" },
  questionText: {
    color: "#0F172A",
    fontSize: 16,
    fontWeight: "800",
    marginBottom: 10,
  },
  clueBox: {
    backgroundColor: "#FFF7ED",
    borderRadius: 12,
    padding: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#FED7AA",
  },
  clueText: { color: "#334155", fontSize: 11, fontWeight: "700", marginBottom: 2 },
  pollBox: { marginVertical: 8, gap: 6 },
  pollOptionBtn: {
    backgroundColor: "#FFF1F2",
    borderColor: "#FECDD3",
    borderWidth: 1,
    padding: 10,
    borderRadius: 12,
  },
  pollOptionText: { color: "#0F172A", fontSize: 12, fontWeight: "800" },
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
    minHeight: 46,
    fontSize: 13,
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
  secretGateBox: {
    backgroundColor: "#0F172A",
    padding: 14,
    borderRadius: 16,
    alignItems: "center",
  },
  secretGateTitle: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 6,
  },
  secretGateBtn: {
    color: "#FF5A36",
    fontSize: 12,
    fontWeight: "900",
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
    alignItems: "center",
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  rxPill: {
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  rxText: { color: "#334155", fontSize: 11, fontWeight: "700" },
  shareText: { color: "#FF5A36", fontSize: 11, fontWeight: "800" },
  threadBox: {
    marginTop: 10,
    backgroundColor: "#F8FAFC",
    padding: 10,
    borderRadius: 14,
  },
  threadComment: { color: "#334155", fontSize: 12, marginBottom: 4 },
  filterRow: { flexDirection: "row", gap: 8, marginTop: 10 },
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.6)",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    padding: 20,
  },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    paddingVertical: 10,
    paddingHorizontal: 12,
    alignItems: "center",
  },
  tabItem: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 99,
  },
  tabItemActive: { backgroundColor: "#FFF7F5" },
  tabText: { color: "#64748B", fontSize: 12, fontWeight: "700" },
  tabTextActive: { color: "#FF5A36" },
  floatingPlusBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FF5A36",
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 6,
  },
  floatingPlusText: { color: "#FFFFFF", fontSize: 22, fontWeight: "900" },
});
