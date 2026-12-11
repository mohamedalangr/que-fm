"use client";

import { useEffect, useState } from "react";

export type VoxaLang = "en" | "ar";

export const LANG_STORAGE_KEY = "voxa_lang";

export const TRANSLATIONS = {
  en: {
    // Global & Nav
    wall: "Wall",
    inbox: "Inbox",
    profile: "Profile",
    myProfile: "My Profile",
    settings: "Settings",
    login: "Log in",
    signup: "Sign up",
    backToHome: "Back to Home",
    searchPeople: "Search people...",
    addFriends: "Add friends",
    questionsAndAlerts: "Questions & alerts",
    safetyAndMore: "Safety & more",

    // Landing Page
    landingBadge: "ASK. VOICE. REPEAT. ANONYMOUSLY.",
    landingTitlePart1: "Curious what people",
    landingTitleHighlight: "really want to ask",
    landingTitlePart2: "you?",
    landingSubtitle:
      "Create your personal que.fm/@username link in seconds. Share it on Instagram, TikTok, or WhatsApp, and reply with text, photos, or 15-second voice notes.",
    getStarted: "Get Started",
    alreadyHaveAccount: "Already have an account?",
    loginHere: "Log in here →",
    dontHaveAccount: "Don't have an account yet?",
    feat1Title: "15s Voice & Photo Replies",
    feat1Desc: "Answer questions with your real voice waveform, photos, or text.",
    feat2Title: "Zero Fake Bots",
    feat2Desc: "Our Smart Vibe Shield blocks spam bots & harassment before they reach your inbox.",
    feat3Title: "1-Tap Story Cards",
    feat3Desc: "Share vertical 9:16 Q&A cards directly to Instagram Stories, TikTok & WhatsApp.",

    // Auth Pages
    loginSubtitle: "Welcome back! Enter your username or email to access your inbox.",
    usernameOrEmail: "Username or Email",
    password: "Password",
    createAccountTitle: "Create your account",
    createAccountSubtitle: "Claim your personal Q&A link and start receiving anonymous questions.",
    yourPersonalLink: "Your Personal Q&A Link",
    usernameLabel: "Username",
    displayNameLabel: "Display Name",
    emailLabel: "Email",
    starterBonusNote: "Includes 3 instant starter questions + 150 🔥 Flame Coins!",
    quickDemoLogin: "Quick Demo Account Login:",

    // Wall
    wallSub: "Also show answers my friends like",
    topQuestions: "Top questions",
    browseAll: "Browse all",
    answerBtn: "Answer",
    topCreators: "Top Creators This Week • Streak Leaderboard",
    tapToAsk: "Tap to Ask",
    latestAnswers: "Latest Answers",
    all: "All",
    voice: "Voice",
    following: "Following",

    // Inbox
    shareToStory: "Share to IG / WA Story",
    randomQ: "Random Q",
    questionsTab: "👋 Questions",
    shoutoutsTab: "💬 Shoutouts",
    personalTab: "❓ Personal",
    filteredSpamTab: "🛡️ Filtered Spam",
    newQuestionsBanner: (n: number) =>
      `You have ${n} new ${n === 1 ? "question" : "questions"} :)`,
    senderHintFree: "Sender Hint (Free)",
    writeYourAnswer: "Write your answer...",
    uploadPhoto: "Upload Photo",
    changePhoto: "Change Photo",
    cancel: "Cancel",
    postAnswer: "Post Answer",
    giveMeRandomQ: "Give me a Random Question",

    // Profile & Cards
    askPlaceholder: "What, when, why... ask",
    askingAnonymously: "Asking Anonymously",
    randomIdea: "Random idea",
    pinnedAnswer: "📌 Pinned Answer",
    pinToProfile: "Pin",
    unpin: "Unpin",
    qrCode: "QR Code",
    share: "Share",
    chatAnonymously: "Chat Anonymously",
    editProfile: "Edit profile",
    followBtn: "+ Follow",
    followingBtn: "✓ Following",
    postsStat: "Posts",
    likesStat: "Likes",
    followersStat: "Followers",
    latestTab: "Latest",
    topTab: "Top",
    bioTab: "Bio",
    answersFilter: "Answers",
    mediaFilter: "Voice & Photopolls",
    noAnswersYet: "You haven't answered any questions yet",
    shareToGetQuestions: "Share your profile to get questions!",
    unclaimedTitle: (u: string) => `@${u} is available!`,
    unclaimedSub: (u: string) =>
      `Nobody has claimed que.fm/@${u} yet. Want to claim this username for yourself right now?`,
    claimUsernameNow: (u: string) => `Claim @${u} Now →`,

    // Settings
    profileAndAppearance: "Profile & Appearance",
    uploadAvatarPhoto: "Upload Avatar Photo",
    uploadCoverBanner: "Upload Cover Banner",
    avatarMoodEmoji: "Avatar Mood Status Emoji",
    locationLabel: "Location (📍)",
    aboutBioLabel: "About / Bio",
    websiteLinkLabel: "Website / Social Link (🔗)",
    hashtagsLabel: "Interest Hashtags (#)",
    allowAnonSwitch: "Allow anonymous questions",
    showOnlineSwitch: "Show online status (● Online)",
    saveProfileBtn: "Save Profile & Appearance",
    notificationsHeader: "Notifications",
    securityAndAccount: "Security & Account",
    currentPasswordLabel: "Current Password",
    newPasswordLabel: "New Password (6+ chars)",
    updatePasswordBtn: "Update Password",
    logoutBtn: "Log out of Que.fm",
  },
  ar: {
    // Global & Nav
    wall: "الحائط",
    inbox: "الوارد",
    profile: "حسابي",
    myProfile: "صفحتي",
    settings: "الإعدادات",
    login: "تسجيل الدخول",
    signup: "إنشاء حساب",
    backToHome: "العودة للرئيسية",
    searchPeople: "ابحث عن أصدقاء...",
    addFriends: "إضافة أصدقاء",
    questionsAndAlerts: "الأسئلة والتنبيهات",
    safetyAndMore: "الأمان والخصوصية",

    // Landing Page
    landingBadge: "اسأل. سجّل صوتك. كرر. بمجهولية.",
    landingTitlePart1: "هل لديك فضول لمعرفة ما",
    landingTitleHighlight: "يريد الناس سؤالك",
    landingTitlePart2: "عنه فعلاً؟",
    landingSubtitle:
      "أنشئ رابطك الشخصي que.fm/@username في ثوانٍ. شاركه على إنستغرام أو تيك توك أو واتساب، وأجب بالنص أو الصور أو بملاحظة صوتية مدتها 15 ثانية.",
    getStarted: "ابدأ الآن",
    alreadyHaveAccount: "لديك حساب بالفعل؟",
    loginHere: "سجّل دخولك من هنا ←",
    dontHaveAccount: "ليس لديك حساب بعد؟",
    feat1Title: "ردود صوتية 15ث وصور",
    feat1Desc: "أجب عن الأسئلة بموجات صوتك الحقيقية أو بالصور أو بالنص.",
    feat2Title: "بدون بوتات مزيفة",
    feat2Desc: "درع الذكاء الاصطناعي يحظر الروابط المزعجة والإساءات قبل وصولها إليك.",
    feat3Title: "بطاقات ستوري بضغطة واحدة",
    feat3Desc: "شارك بطاقات الأسئلة والأجوبة مباشرة على ستوري إنستغرام وتيك توك وواتساب.",

    // Auth Pages
    loginSubtitle: "أهلاً بعودتك! أدخل اسم المستخدم أو البريد الإلكتروني لفتح صندوق الوارد.",
    usernameOrEmail: "اسم المستخدم أو البريد الإلكتروني",
    password: "كلمة المرور",
    createAccountTitle: "إنشاء حسابك الجديد",
    createAccountSubtitle: "احجز رابط الأسئلة الخاص بك وابدأ باستقبال الأسئلة المجهولة فوراً.",
    yourPersonalLink: "رابط الأسئلة الشخصي الخاص بك",
    usernameLabel: "اسم المستخدم",
    displayNameLabel: "الاسم المعروض",
    emailLabel: "البريد الإلكتروني",
    starterBonusNote: "يتضمن 3 أسئلة ترحيبية فورية + 150 🔥 عملة لهب مجاناً!",
    quickDemoLogin: "دخول سريع لحساب تجريبي:",

    // Wall
    wallSub: "عرض الإجابات التي أعجبت أصدقائي أيضاً",
    topQuestions: "أشهر الأسئلة",
    browseAll: "عرض الكل",
    answerBtn: "أجب الآن",
    topCreators: "أبرز صناع المحتوى هذا الأسبوع • سلسلة التفاعل",
    tapToAsk: "اضغط للسؤال",
    latestAnswers: "أحدث الإجابات",
    all: "الكل",
    voice: "صوتيات 15ث",
    following: "أتابعهم",

    // Inbox
    shareToStory: "مشاركة في ستوري IG / WA",
    randomQ: "سؤال عشوائي",
    questionsTab: "👋 أسئلة",
    shoutoutsTab: "💬 نداء للكل",
    personalTab: "❓ شخصية",
    filteredSpamTab: "🛡️ محظورة",
    newQuestionsBanner: (n: number) => `لديك ${n} أسئلة جديدة في صندوق الوارد :)`,
    senderHintFree: "تلميح المرسل (مجاني)",
    writeYourAnswer: "اكتب إجابتك هنا...",
    uploadPhoto: "إرفاق صورة",
    changePhoto: "تغيير الصورة",
    cancel: "إلغاء",
    postAnswer: "نشر الإجابة",
    giveMeRandomQ: "أعطني سؤالاً عشوائياً",

    // Profile & Cards
    askPlaceholder: "اسألني أي سؤال مجهول أو صريح...",
    askingAnonymously: "سؤال مجهول الهوية",
    randomIdea: "فكرة سؤال",
    pinnedAnswer: "📌 إجابة مثبتة",
    pinToProfile: "تثبيت",
    unpin: "إلغاء التثبيت",
    qrCode: "رمز QR",
    share: "مشاركة",
    chatAnonymously: "دردشة مجهولة",
    editProfile: "تعديل الحساب",
    followBtn: "+ متابعة",
    followingBtn: "✓ تتابعه",
    postsStat: "إجابات",
    likesStat: "إعجابات",
    followersStat: "متابعون",
    latestTab: "الأحدث",
    topTab: "الأكثر إعجاباً",
    bioTab: "نبذة",
    answersFilter: "الإجابات",
    mediaFilter: "صوتيات وصور",
    noAnswersYet: "لم تتم الإجابة على أي أسئلة بعد",
    shareToGetQuestions: "شارك رابط صفحتك مع أصدقائك لتلقي الأسئلة!",
    unclaimedTitle: (u: string) => `الاسم @${u} متاح للحجز!`,
    unclaimedSub: (u: string) =>
      `لم يقم أحد بحجز الرابط que.fm/@${u} حتى الآن. هل تريد حجز هذا الاسم لنفسك الآن؟`,
    claimUsernameNow: (u: string) => `احجز @${u} الآن ←`,

    // Settings
    profileAndAppearance: "الحساب والمظهر",
    uploadAvatarPhoto: "رفع صورة شخصية",
    uploadCoverBanner: "رفع صورة غلاف",
    avatarMoodEmoji: "إيموجي الحالة المزاجية",
    locationLabel: "الموقع (📍)",
    aboutBioLabel: "نبذة عني",
    websiteLinkLabel: "الموقع أو الرابط (🔗)",
    hashtagsLabel: "الاهتمامات (#)",
    allowAnonSwitch: "السماح بالأسئلة المجهولة",
    showOnlineSwitch: "إظهار حالة الاتصال (● متصل الآن)",
    saveProfileBtn: "حفظ التغييرات والمظهر",
    notificationsHeader: "الإشعارات والتنبيهات",
    securityAndAccount: "الأمان والحساب",
    currentPasswordLabel: "كلمة المرور الحالية",
    newPasswordLabel: "كلمة المرور الجديدة (6+ أحرف)",
    updatePasswordBtn: "تحديث كلمة المرور",
    logoutBtn: "تسجيل الخروج من Que.fm",
  },
} as const;

export function getStoredLang(): VoxaLang {
  if (typeof window === "undefined") return "en";
  const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
  return saved === "ar" ? "ar" : "en";
}

export function setStoredLang(lang: VoxaLang): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.documentElement.lang = lang;
  document.body.dir = lang === "ar" ? "rtl" : "ltr";
  document.body.lang = lang;
  window.dispatchEvent(new Event("voxa-lang-change"));
}

export function useVoxaLang() {
  const [lang, setLang] = useState<VoxaLang>("en");

  useEffect(() => {
    const sync = () => {
      const current = getStoredLang();
      setLang(current);
      document.documentElement.dir = current === "ar" ? "rtl" : "ltr";
      document.documentElement.lang = current;
    };
    sync();
    window.addEventListener("voxa-lang-change", sync);
    return () => window.removeEventListener("voxa-lang-change", sync);
  }, []);

  const toggleLang = () => {
    const next: VoxaLang = lang === "en" ? "ar" : "en";
    setStoredLang(next);
  };

  return {
    lang,
    isRtl: lang === "ar",
    t: TRANSLATIONS[lang],
    toggleLang,
  };
}
