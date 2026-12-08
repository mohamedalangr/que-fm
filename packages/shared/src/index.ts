export type VibeFilterLevel = 'chill' | 'balanced' | 'strict';
export type QuestionStatus = 'pending' | 'answered' | 'hidden' | 'blocked';
export type QuestionMode = 'friend' | 'shoutout' | 'versus';
export type AnswerType = 'text' | 'voice' | 'hybrid' | 'photo';
export type CardTheme = 'midnight' | 'neon-pulse' | 'sunset-glow' | 'cyber-mint' | 'minimal-mono';

export interface PromptDeck {
  id: string;
  title: string;
  emoji: string;
  description: string;
  accent: string;
  prompts: string[];
}

export const PROMPT_DECKS: Record<string, PromptDeck> = {
  general: {
    id: 'general',
    title: 'Anything Goes',
    emoji: '✨',
    description: 'Open Q&A — curious thoughts, confessions, or random questions.',
    accent: 'from-violet-500 to-fuchsia-500',
    prompts: [
      'If you had one wish right now, what would you wish for?',
      'What has been the highlight of your week so far?',
      'What is your favorite sound in the world?',
      'Drop an honest first impression of me!'
    ]
  },
  hot_takes: {
    id: 'hot_takes',
    title: 'Unpopular Opinions',
    emoji: '🔥',
    description: 'Spicy debates, overrated trends, and bold takes.',
    accent: 'from-rose-500 to-orange-500',
    prompts: [
      'What is your most controversial opinion that you stand by 100%?',
      'What is something everyone loves right now that you think is overrated?',
      'Coffee vs Matcha — which one wins forever?',
      'What rule in life do you think is meant to be broken?'
    ]
  },
  late_night: {
    id: 'late_night',
    title: 'Late Night Thoughts',
    emoji: '🌙',
    description: 'Deep conversations, 2 AM reflections, and real talk.',
    accent: 'from-indigo-500 to-cyan-500',
    prompts: [
      'What has life taught you so far?',
      'How many times have you fallen in love?',
      'If you could give your younger self 15 seconds of advice, what would you say?',
      'What makes you feel genuinely understood by someone?'
    ]
  },
  tech_career: {
    id: 'tech_career',
    title: 'Tech & Career',
    emoji: '🚀',
    description: 'Building products, coding, startups, and career advice.',
    accent: 'from-emerald-500 to-teal-500',
    prompts: [
      'What are you building right now that excites you the most?',
      'What is the best piece of career or coding advice you ever received?',
      'Which tool or stack changed how you work this year?',
      'How do you bounce back when a project hits a wall?'
    ]
  }
};

export interface CardThemeConfig {
  id: CardTheme;
  name: string;
  tagline: string;
  bgGradient: string;
  borderClass: string;
  badgeClass: string;
  accentHex: string;
  secondaryHex: string;
}

export const CARD_THEMES: Record<CardTheme, CardThemeConfig> = {
  'midnight': {
    id: 'midnight',
    name: 'Midnight Obsidian',
    tagline: 'Deep indigo & violet electric glow',
    bgGradient: 'from-slate-950 via-indigo-950 to-slate-900',
    borderClass: 'border-indigo-500/30',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    accentHex: '#818cf8',
    secondaryHex: '#c084fc',
  },
  'neon-pulse': {
    id: 'neon-pulse',
    name: 'Neon Pulse',
    tagline: 'Electric fuchsia & cyber violet',
    bgGradient: 'from-fuchsia-950 via-purple-950 to-slate-950',
    borderClass: 'border-fuchsia-500/40',
    badgeClass: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30',
    accentHex: '#e879f9',
    secondaryHex: '#f43f5e',
  },
  'sunset-glow': {
    id: 'sunset-glow',
    name: 'Sunset Glow',
    tagline: 'Warm coral, amber & dusk crimson',
    bgGradient: 'from-rose-950 via-amber-950 to-slate-950',
    borderClass: 'border-amber-500/40',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    accentHex: '#FF5A36',
    secondaryHex: '#f43f5e',
  },
  'cyber-mint': {
    id: 'cyber-mint',
    name: 'Cyber Mint',
    tagline: 'Matrix emerald & cyan frequency',
    bgGradient: 'from-emerald-950 via-teal-950 to-slate-950',
    borderClass: 'border-emerald-500/40',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    accentHex: '#34d399',
    secondaryHex: '#22d3ee',
  },
  'minimal-mono': {
    id: 'minimal-mono',
    name: 'Minimal Mono',
    tagline: 'High-contrast editorial monochrome',
    bgGradient: 'from-zinc-900 via-neutral-950 to-black',
    borderClass: 'border-zinc-500/40',
    badgeClass: 'bg-zinc-800 text-zinc-200 border-zinc-600/40',
    accentHex: '#f4f4f5',
    secondaryHex: '#a1a1aa',
  },
};

// --- Backend API Interfaces ---
export interface UserPublicProfile {
  id: string;
  username: string;
  display_name: string;
  bio?: string | null;
  avatar_url?: string | null;
  cover_url?: string | null;
  accent_color?: string | null;
  mood_emoji?: string;
  location?: string | null;
  website_url?: string | null;
  hashtags?: string | null;
  is_online?: boolean;
  last_active_at?: string | null;
  allow_anonymous: boolean;
  vibe_filter_level: VibeFilterLevel;
  active_prompt_deck: string;
  theme_preference: CardTheme;
  answered_count: number;
  total_likes_count?: number;
  voice_answers_count?: number;
  coins_balance?: number;
  streak_days?: number;
  ama_topic?: string | null;
  is_boosted?: boolean;
  profile_views?: number;
  daily_claim_available?: boolean;
  muted_words?: string | null;
  is_admin?: boolean;
  is_suspended?: boolean;
  is_verified?: boolean;
  badges?: string[];
  followers_count: number;
  following_count: number;
  pending_inbox_count?: number;
  is_followed_by_me?: boolean;
  notification_prefs?: Record<string, boolean>;
  created_at: string;
}

export interface AuthTokenResponse {
  access_token: string;
  token_type: string;
  user: UserPublicProfile;
}

export interface SenderPreview {
  id: string;
  username: string;
  display_name: string;
  avatar_url?: string | null;
}

export interface QuestionCreateRequest {
  recipient_username: string;
  body: string;
  is_anonymous?: boolean;
  question_mode?: QuestionMode;
  is_super_ask?: boolean;
  poll_option_a?: string;
  poll_option_b?: string;
  prompt_tag?: string;
  sender_hint?: string;
  client_device_id?: string;
}

export interface QuestionSubmittedResponse {
  id: string;
  recipient_username: string;
  status: QuestionStatus;
  vibe_shield_passed: boolean;
  vibe_label: string;
  toxicity_score: number;
  is_super_ask?: boolean;
  shoutout_recipients_count?: number;
  message: string;
  created_at: string;
}

export interface QuestionInboxItem {
  id: string;
  recipient_id: string;
  is_anonymous: boolean;
  question_mode?: QuestionMode;
  is_super_ask?: boolean;
  poll_option_a?: string | null;
  poll_option_b?: string | null;
  sender?: SenderPreview | null;
  sender_fingerprint_short?: string | null;
  sender_hint?: string | null;
  safe_clues?: string[];
  prompt_tag?: string | null;
  body: string;
  toxicity_score: number;
  vibe_label: string;
  vibe_reason?: string | null;
  status: QuestionStatus;
  created_at: string;
}

export interface AnswerCommentItem {
  id: string;
  answer_id: string;
  is_anonymous: boolean;
  author_label: string;
  body: string;
  is_approved?: boolean;
  created_at: string;
}

export interface AnswerCreateRequest {
  question_id: string;
  answer_type: AnswerType;
  text_body?: string | null;
  photo_url?: string | null;
  audio_url?: string | null;
  audio_duration_sec?: number | null;
  waveform_peaks?: number[];
  track_title?: string | null;
  track_artist?: string | null;
  card_theme?: CardTheme;
  is_secret?: boolean;
}

export interface TopQuestionCard {
  id: string;
  prompt_body: string;
  category: string;
  author_name: string;
  author_avatar: string;
  bg_image: string;
  answers_count: number;
}

export interface QACardItem {
  answer_id: string;
  question_id: string;
  question_body: string;
  question_mode?: QuestionMode;
  is_super_ask?: boolean;
  poll_option_a?: string | null;
  poll_option_b?: string | null;
  poll_votes_a?: number;
  poll_votes_b?: number;
  question_prompt_tag?: string | null;
  question_is_anonymous: boolean;
  question_sender?: SenderPreview | null;
  question_sender_hint?: string | null;
  question_created_at: string;
  author: UserPublicProfile;
  answer_type: AnswerType;
  text_body?: string | null;
  photo_url?: string | null;
  audio_url?: string | null;
  audio_duration_sec?: number | null;
  waveform_peaks: number[];
  track_title?: string | null;
  track_artist?: string | null;
  card_theme: CardTheme;
  likes_count: number;
  is_pinned?: boolean;
  is_secret?: boolean;
  is_bookmarked?: boolean;
  reactions?: Record<string, number>;
  user_reaction?: string | null;
  comments?: AnswerCommentItem[];
  answered_at: string;
}

export interface VibeCheckResponse {
  toxicity_score: number;
  vibe_label: string;
  allowed: boolean;
  reason: string;
}

export interface NotificationActivityItem {
  id: string;
  kind: 'question' | 'like' | 'comment' | 'reward' | 'follow';
  title: string;
  subtitle: string;
  link: string;
  created_at: string;
}

export interface DailyClaimResponse {
  claimed: boolean;
  reward_coins: number;
  coins_balance: number;
  streak_days: number;
  message: string;
}

export interface CreatorAnalyticsResponse {
  profile_views: number;
  total_questions_received: number;
  answered_count: number;
  pending_count: number;
  blocked_spam_count: number;
  response_rate_percent: number;
  total_likes_count: number;
  voice_answers_count: number;
  secret_answers_count: number;
  super_asks_received: number;
  coins_balance: number;
  streak_days: number;
  reactions_breakdown: Record<string, number>;
  top_answer_question?: string | null;
  top_answer_likes: number;
}

export interface AdminOverviewResponse {
  total_users: number;
  suspended_users: number;
  total_questions: number;
  pending_questions: number;
  blocked_questions: number;
  total_answers: number;
  voice_answers: number;
  super_asks: number;
  boosted_creators: number;
}

export interface AdminModerationQuestionItem {
  id: string;
  recipient_username: string;
  body: string;
  vibe_label: string;
  vibe_reason?: string | null;
  sender_fingerprint?: string | null;
  sender_fingerprint_short?: string | null;
  status: string;
  is_super_ask: boolean;
  created_at: string;
}

export interface VoxaClientOptions {
  baseUrl?: string;
  getToken?: () => string | null;
}

export function createVoxaClient(options: VoxaClientOptions = {}) {
  const baseUrl = (options.baseUrl || 'http://localhost:8000/api/v1').replace(/\/$/, '');
  const backendOrigin = baseUrl.replace(/\/api\/v1$/, '');

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> || {}),
    };
    const token = options.getToken ? options.getToken() : null;
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const method = (init.method || 'GET').toUpperCase();
    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        ...init,
        headers,
      });
    } catch {
      if (method !== 'GET') {
        throw new Error('Network connection lost. Please check your internet and try again.');
      }
      await new Promise((r) => setTimeout(r, 600));
      try {
        res = await fetch(`${baseUrl}${path}`, {
          ...init,
          headers,
        });
      } catch {
        throw new Error('Network connection lost. Please check your internet and try again.');
      }
    }

    if (!res.ok) {
      let detail = `HTTP ${res.status}`;
      try {
        const errJson = await res.json();
        detail = errJson.detail || JSON.stringify(errJson);
      } catch {
        // ignore JSON parse error
      }
      throw new Error(detail);
    }
    return res.json() as Promise<T>;
  }

  return {
    backendOrigin,
    resolveMediaUrl(url?: string | null): string | null {
      if (!url) return null;
      if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
        return url;
      }
      return `${backendOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
    },
    listCreators(searchQuery?: string): Promise<UserPublicProfile[]> {
      const q = searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : '';
      return request<UserPublicProfile[]>(`/users${q}`);
    },
    checkUsernameAvailability(username: string): Promise<{ username: string; available: boolean; reason: string }> {
      return request<{ username: string; available: boolean; reason: string }>(
        `/users/check-username/${encodeURIComponent(username.replace(/^@/, ''))}`
      );
    },
    getProfile(username: string): Promise<UserPublicProfile> {
      return request<UserPublicProfile>(`/users/${encodeURIComponent(username.replace(/^@/, ''))}`);
    },
    getUserFollowers(username: string): Promise<UserPublicProfile[]> {
      return request<UserPublicProfile[]>(`/users/${encodeURIComponent(username.replace(/^@/, ''))}/followers`);
    },
    getMyFollowing(): Promise<UserPublicProfile[]> {
      return request<UserPublicProfile[]>('/users/me/following');
    },
    getUserAnswers(
      username: string,
      sort: 'latest' | 'top' = 'latest',
      filterType: 'all' | 'answers' | 'media' = 'all',
      limit = 20,
      offset = 0
    ): Promise<QACardItem[]> {
      const params = new URLSearchParams({
        sort,
        filter_type: filterType,
        limit: String(limit),
      });
      if (offset > 0) params.set('offset', String(offset));
      return request<QACardItem[]>(
        `/users/${encodeURIComponent(username.replace(/^@/, ''))}/answers?${params.toString()}`
      );
    },
    getTopQuestions(): Promise<TopQuestionCard[]> {
      return request<TopQuestionCard[]>('/top-questions');
    },
    getFeed(
      tab: 'discover' | 'voice' | 'following' | 'saved' = 'discover',
      promptTag?: string,
      searchQuery?: string,
      limit = 20,
      offset = 0
    ): Promise<QACardItem[]> {
      const params = new URLSearchParams({ tab, limit: String(limit) });
      if (promptTag && promptTag !== 'all') params.set('prompt_tag', promptTag);
      if (searchQuery && searchQuery.trim()) params.set('q', searchQuery.trim());
      if (offset > 0) params.set('offset', String(offset));
      return request<QACardItem[]>(`/feed?${params.toString()}`);
    },
    getAnswerById(answerId: string): Promise<QACardItem> {
      return request<QACardItem>(`/answers/${encodeURIComponent(answerId)}`);
    },
    toggleBookmark(answerId: string): Promise<{ bookmarked: boolean; answer_id: string }> {
      return request<{ bookmarked: boolean; answer_id: string }>(`/answers/${encodeURIComponent(answerId)}/bookmark`, {
        method: 'POST',
      });
    },
    login(username_or_email: string, password: string): Promise<AuthTokenResponse> {
      return request<AuthTokenResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username_or_email, password }),
      });
    },
    socialLogin(id_token: string, preferred_username?: string): Promise<AuthTokenResponse> {
      return request<AuthTokenResponse>('/auth/social-login', {
        method: 'POST',
        body: JSON.stringify({ id_token, preferred_username }),
      });
    },
    register(payload: {
      username: string;
      display_name: string;
      email: string;
      password: string;
      bio?: string;
      active_prompt_deck?: string;
      vibe_filter_level?: VibeFilterLevel;
      referred_by?: string;
    }): Promise<AuthTokenResponse> {
      return request<AuthTokenResponse>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    getMe(): Promise<UserPublicProfile> {
      return request<UserPublicProfile>('/auth/me');
    },
    changePassword(current_password: string, new_password: string): Promise<{ updated: boolean; message: string }> {
      return request<{ updated: boolean; message: string }>('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password, new_password }),
      });
    },
    requestPasswordReset(username_or_email: string): Promise<{ sent: boolean; message: string }> {
      return request<{ sent: boolean; message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ username_or_email }),
      });
    },
    confirmPasswordReset(
      username_or_email: string,
      code: string,
      new_password: string
    ): Promise<{ reset: boolean; message: string }> {
      return request<{ reset: boolean; message: string }>('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ username_or_email, code, new_password }),
      });
    },
    updateProfile(payload: Partial<{
      display_name: string;
      bio: string;
      avatar_url: string;
      cover_url: string;
      mood_emoji: string;
      location: string;
      website_url: string;
      hashtags: string;
      is_online: boolean;
      allow_anonymous: boolean;
      vibe_filter_level: VibeFilterLevel;
      active_prompt_deck: string;
      theme_preference: CardTheme;
      accent_color: string | null;
      ama_topic: string | null;
      muted_words: string | null;
      notification_prefs: Record<string, boolean>;
    }>): Promise<UserPublicProfile> {
      return request<UserPublicProfile>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    boostProfileWithCoins(): Promise<UserPublicProfile> {
      return request<UserPublicProfile>('/users/me/boost', {
        method: 'POST',
      });
    },
    claimDailyFlameReward(): Promise<DailyClaimResponse> {
      return request<DailyClaimResponse>('/users/me/daily-claim', {
        method: 'POST',
      });
    },
    getCreatorAnalytics(): Promise<CreatorAnalyticsResponse> {
      return request<CreatorAnalyticsResponse>('/users/me/analytics');
    },
    exportMyArchive(): Promise<{
      exported_at: string;
      platform: string;
      profile: UserPublicProfile;
      answers_count: number;
      answers: QACardItem[];
    }> {
      return request('/users/me/export');
    },
    deleteMyAccount(password: string): Promise<{ deleted: boolean }> {
      return request('/users/me', {
        method: 'DELETE',
        body: JSON.stringify({ password }),
      });
    },
    clearBlockedInbox(): Promise<{ cleared: boolean; deleted_count: number; message: string }> {
      return request('/questions/inbox/clear-blocked', {
        method: 'DELETE',
      });
    },
    adminGetOverview(): Promise<AdminOverviewResponse> {
      return request<AdminOverviewResponse>('/admin/overview');
    },
    adminListUsers(searchQuery?: string): Promise<UserPublicProfile[]> {
      const q = searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : '';
      return request<UserPublicProfile[]>(`/admin/users${q}`);
    },
    adminUpdateUser(
      userId: string,
      payload: Partial<{
        coins_balance: number;
        is_boosted: boolean;
        is_admin: boolean;
        is_suspended: boolean;
        is_verified: boolean;
      }>
    ): Promise<UserPublicProfile> {
      return request<UserPublicProfile>(`/admin/users/${encodeURIComponent(userId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    adminGetModeration(): Promise<{
      blocked_questions: AdminModerationQuestionItem[];
      recent_answers: QACardItem[];
    }> {
      return request('/admin/moderation');
    },
    adminApproveQuestion(questionId: string): Promise<{ approved: boolean; question_id: string }> {
      return request(`/admin/questions/${encodeURIComponent(questionId)}/approve`, {
        method: 'PATCH',
      });
    },
    adminDeleteQuestion(questionId: string): Promise<{ deleted: boolean; question_id: string }> {
      return request(`/admin/questions/${encodeURIComponent(questionId)}`, {
        method: 'DELETE',
      });
    },
    adminDeleteAnswer(answerId: string): Promise<{ deleted: boolean; answer_id: string }> {
      return request(`/admin/answers/${encodeURIComponent(answerId)}`, {
        method: 'DELETE',
      });
    },
    adminGetAnalytics(): Promise<{
      trends_7d: Array<{ date: string; label: string; users: number; questions: number; answers: number; blocked: number }>;
      content_mix: { text: number; voice: number; photo: number; secret: number; super_ask: number };
      top_creators: Array<{ username: string; display_name: string; answered_count: number; total_likes_count: number; coins_balance: number; streak_days: number }>;
    }> {
      return request('/admin/analytics');
    },
    getGlobalAnnouncement(): Promise<{ active: boolean; message: string; updated_by: string; updated_at: string; expires_at?: string }> {
      return request('/admin/announcement');
    },
    adminUpdateAnnouncement(
      active: boolean,
      message: string,
      expires_in_hours = 0
    ): Promise<{ active: boolean; message: string; updated_by: string; updated_at: string; expires_at?: string }> {
      return request('/admin/announcement', {
        method: 'POST',
        body: JSON.stringify({ active, message, expires_in_hours }),
      });
    },
    adminBroadcastQuestion(
      body: string,
      prompt_tag = 'general',
      audience: 'all' | 'verified' | 'boosted' | 'active_streaks' = 'all',
      is_super_ask = false
    ): Promise<{ delivered_count: number; message: string }> {
      return request('/admin/broadcast-question', {
        method: 'POST',
        body: JSON.stringify({ body, prompt_tag, audience, is_super_ask }),
      });
    },
    adminGetAuditLogs(): Promise<Array<{ id: string; admin_username: string; action: string; target: string; details: string; created_at: string }>> {
      return request('/admin/audit-logs');
    },
    adminResetUserPassword(userId: string, new_password: string): Promise<{ reset: boolean; username: string }> {
      return request(`/admin/users/${encodeURIComponent(userId)}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ new_password }),
      });
    },
    toggleFollow(username: string): Promise<{ following: boolean; username: string }> {
      return request<{ following: boolean; username: string }>(
        `/users/${encodeURIComponent(username.replace(/^@/, ''))}/follow`,
        { method: 'POST' }
      );
    },
    submitQuestion(payload: QuestionCreateRequest): Promise<QuestionSubmittedResponse> {
      return request<QuestionSubmittedResponse>('/questions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    getInbox(statusFilter: QuestionStatus | 'all' = 'pending', modeFilter?: string): Promise<QuestionInboxItem[]> {
      const params = new URLSearchParams({ status_filter: statusFilter });
      if (modeFilter && modeFilter !== 'all') params.set('mode_filter', modeFilter);
      return request<QuestionInboxItem[]>(`/questions/inbox?${params.toString()}`);
    },
    updateQuestionStatus(questionId: string, newStatus: 'pending' | 'hidden' | 'blocked'): Promise<{ id: string; status: string }> {
      return request<{ id: string; status: string }>(`/questions/${questionId}/status?new_status=${newStatus}`, {
        method: 'PATCH',
      });
    },
    blockSender(questionId: string): Promise<{ blocked: boolean; fingerprint_short: string | null }> {
      return request<{ blocked: boolean; fingerprint_short: string | null }>(`/questions/${questionId}/block-sender`, {
        method: 'POST',
      });
    },
    uploadAudioBase64(audio_base64: string, file_ext = 'webm', duration_sec = 8): Promise<{ audio_url: string; duration_sec: number }> {
      return request<{ audio_url: string; duration_sec: number }>('/answers/upload-audio', {
        method: 'POST',
        body: JSON.stringify({ audio_base64, file_ext, duration_sec }),
      });
    },
    uploadImageBase64(image_base64: string, file_ext = 'png'): Promise<{ image_url: string }> {
      return request<{ image_url: string }>('/uploads/image', {
        method: 'POST',
        body: JSON.stringify({ image_base64, file_ext }),
      });
    },
    receiveRandomQuestion(): Promise<QuestionInboxItem> {
      return request<QuestionInboxItem>('/questions/random', {
        method: 'POST',
      });
    },
    getNotifications(): Promise<NotificationActivityItem[]> {
      return request<NotificationActivityItem[]>('/notifications');
    },
    createAnswer(payload: AnswerCreateRequest): Promise<QACardItem> {
      return request<QACardItem>('/answers', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    answerDirectPrompt(payload: {
      prompt_body: string;
      prompt_tag?: string;
      text_body?: string | null;
      photo_url?: string | null;
      audio_url?: string | null;
      audio_duration_sec?: number | null;
      waveform_peaks?: number[];
    }): Promise<QACardItem> {
      return request<QACardItem>('/answers/direct-prompt', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    addAnswerComment(answerId: string, body: string, is_anonymous = true): Promise<AnswerCommentItem> {
      return request<AnswerCommentItem>(`/answers/${answerId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body, is_anonymous }),
      });
    },
    approveAnswerComment(answerId: string, commentId: string): Promise<AnswerCommentItem> {
      return request<AnswerCommentItem>(`/answers/${answerId}/comments/${commentId}/approve`, {
        method: 'POST',
      });
    },
    updateAnswerComment(answerId: string, commentId: string, body: string): Promise<AnswerCommentItem> {
      return request<AnswerCommentItem>(`/answers/${answerId}/comments/${commentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ body, is_anonymous: false }),
      });
    },
    deleteAnswerComment(answerId: string, commentId: string): Promise<void> {
      return request<void>(`/answers/${answerId}/comments/${commentId}`, {
        method: 'DELETE',
      });
    },
    likeAnswer(answerId: string): Promise<{
      answer_id: string;
      likes_count: number;
      reactions?: Record<string, number>;
      user_reaction?: string | null;
    }> {
      return request(`/answers/${answerId}/like`, {
        method: 'POST',
      });
    },
    reactToAnswer(
      answerId: string,
      reaction: 'heart' | 'laugh' | 'fire' | 'wow'
    ): Promise<{
      answer_id: string;
      likes_count: number;
      reactions: Record<string, number>;
      user_reaction?: string | null;
    }> {
      return request(`/answers/${answerId}/react?reaction=${reaction}`, {
        method: 'POST',
      });
    },
    getAnswerReactors(answerId: string): Promise<
      Array<{
        user_id: string;
        username: string;
        display_name: string;
        avatar_url?: string | null;
        is_verified?: boolean;
        reaction: string;
        updated_at: string;
      }>
    > {
      return request(`/answers/${answerId}/reactors`);
    },
    togglePinAnswer(answerId: string): Promise<{ answer_id: string; is_pinned: boolean }> {
      return request(`/answers/${answerId}/pin`, {
        method: 'POST',
      });
    },
    unlockSecretAnswer(answerId: string): Promise<{ unlocked: boolean; answer_id: string; remaining_coins: number }> {
      return request(`/answers/${answerId}/unlock-secret`, {
        method: 'POST',
      });
    },
    votePoll(
      answerId: string,
      option: 'a' | 'b'
    ): Promise<{
      answer_id: string;
      poll_votes_a: number;
      poll_votes_b: number;
      percent_a: number;
      percent_b: number;
    }> {
      return request(`/answers/${answerId}/vote?option=${option}`, {
        method: 'POST',
      });
    },
    tipAnswer(answerId: string, amount: number): Promise<{ answer_id: string; amount: number; remaining_coins: number }> {
      return request<{ answer_id: string; amount: number; remaining_coins: number }>(`/answers/${answerId}/tip`, {
        method: 'POST',
        body: JSON.stringify({ amount }),
      });
    },
    getPaymentPacks(): Promise<{
      currency: string;
      provider: string;
      packs: Array<{ id: string; title: string; coins: number; amount_egp: number; badge: string }>;
    }> {
      return request('/payments/packs');
    },
    createPaymobCheckout(packId: string): Promise<{ checkout_url: string }> {
      return request<{ checkout_url: string }>('/payments/paymob/checkout', {
        method: 'POST',
        body: JSON.stringify({ pack_id: packId }),
      });
    },
    changeUsername(username: string): Promise<{ username: string; changes_remaining: number }> {
      return request<{ username: string; changes_remaining: number }>('/users/me/username', {
        method: 'POST',
        body: JSON.stringify({ username }),
      });
    },
    deleteAnswer(answerId: string): Promise<{ deleted: boolean; answer_id: string }> {
      return request<{ deleted: boolean; answer_id: string }>(`/answers/${answerId}`, {
        method: 'DELETE',
      });
    },
    previewVibeShield(body: string, vibe_filter_level: VibeFilterLevel = 'balanced'): Promise<VibeCheckResponse> {
      return request<VibeCheckResponse>('/moderation/vibe-check', {
        method: 'POST',
        body: JSON.stringify({ body, vibe_filter_level }),
      });
    },
    getMyVerificationRequest(): Promise<{
      is_verified: boolean;
      eligibility?: {
        eligible: boolean;
        completed: number;
        total: number;
        checks: Array<{ id: string; label: string; met: boolean }>;
      };
      request: {
        user_id: string;
        username: string;
        display_name: string;
        avatar_url?: string;
        reason: string;
        social_link?: string;
        status: 'pending' | 'approved' | 'rejected';
        admin_note?: string;
        reviewed_by?: string;
        created_at: string;
        reviewed_at?: string;
      } | null;
    }> {
      return request('/users/me/verification-request');
    },
    submitVerificationRequest(payload: {
      reason: string;
      social_link?: string;
    }): Promise<{ submitted: boolean; request: Record<string, unknown> }> {
      return request('/users/me/verification-request', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    getAdminVerificationRequests(statusFilter = 'all'): Promise<
      Array<{
        user_id: string;
        username: string;
        display_name: string;
        avatar_url?: string;
        reason: string;
        social_link?: string;
        status: 'pending' | 'approved' | 'rejected';
        admin_note?: string;
        reviewed_by?: string;
        created_at: string;
        reviewed_at?: string;
      }>
    > {
      return request(`/admin/verification-requests?status=${encodeURIComponent(statusFilter)}`);
    },
    reviewAdminVerificationRequest(
      userId: string,
      decision: 'approve' | 'reject',
      adminNote = ''
    ): Promise<{ reviewed: boolean; is_verified: boolean }> {
      return request(`/admin/verification-requests/${encodeURIComponent(userId)}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, admin_note: adminNote }),
      });
    },
    submitSupportInquiry(payload: {
      name: string;
      email?: string;
      topic: string;
      message: string;
      username?: string;
    }): Promise<{
      submitted: boolean;
      tracking_code: string;
      inquiry: {
        tracking_code: string;
        name: string;
        email: string;
        username: string;
        topic: string;
        message: string;
        status: string;
        admin_reply: string;
        replied_by: string;
        created_at: string;
        replied_at: string;
      };
    }> {
      return request('/admin/support/inquiries', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    trackSupportInquiry(trackingCode: string): Promise<{
      tracking_code: string;
      name: string;
      email: string;
      username: string;
      topic: string;
      message: string;
      status: string;
      admin_reply: string;
      replied_by: string;
      created_at: string;
      replied_at: string;
    }> {
      return request(`/admin/support/inquiries/track/${encodeURIComponent(trackingCode)}`);
    },
    getAdminInquiries(statusFilter = 'all'): Promise<
      Array<{
        tracking_code: string;
        name: string;
        email: string;
        username: string;
        topic: string;
        message: string;
        status: string;
        admin_reply: string;
        replied_by: string;
        created_at: string;
        replied_at: string;
      }>
    > {
      return request(`/admin/inquiries?status=${encodeURIComponent(statusFilter)}`);
    },
    replyAdminInquiry(
      trackingCode: string,
      reply: string,
      status: 'replied' | 'resolved' = 'replied'
    ): Promise<{ replied: boolean; email_sent?: boolean }> {
      return request(`/admin/inquiries/${encodeURIComponent(trackingCode)}/reply`, {
        method: 'POST',
        body: JSON.stringify({ reply, status }),
      });
    },
    reportAnswer(answerId: string, reason = 'Inappropriate content', reporter = 'user'): Promise<{ reported: boolean }> {
      return request(`/admin/reports/answers/${encodeURIComponent(answerId)}`, {
        method: 'POST',
        body: JSON.stringify({ reason, reporter }),
      });
    },
    getAdminReports(): Promise<
      Array<{
        id: string;
        answer_id: string;
        reporter: string;
        reason: string;
        status: string;
        created_at: string;
        answer_exists?: boolean;
        author_id?: string;
        author_username?: string;
        author_is_suspended?: boolean;
        question_body?: string;
        answer_body?: string;
        audio_url?: string | null;
        photo_url?: string | null;
      }>
    > {
      return request('/admin/reports');
    },
    dismissAdminReport(reportId: string): Promise<{ dismissed: boolean }> {
      return request(`/admin/reports/${encodeURIComponent(reportId)}`, {
        method: 'DELETE',
      });
    },
    exportAdminBackup(): Promise<Record<string, unknown>> {
      return request('/admin/backup');
    },
    getAdminSystemHealth(): Promise<{
      environment: string;
      firebase_rtdb: boolean;
      firebase_project_id: string;
      media_storage_provider: string;
      smtp_configured: boolean;
      cors_origins: string[];
      access_token_expire_days: number;
    }> {
      return request('/admin/system-health');
    },
    clearAdminCache(): Promise<{ cleared: boolean; message: string }> {
      return request('/admin/clear-cache', { method: 'POST' });
    },
    listAdminAnswers(q?: string): Promise<
      Array<{
        answer_id: string;
        author_id?: string;
        author_username: string;
        author_display_name: string;
        question_body: string;
        answer_body: string;
        answer_type: string;
        audio_url?: string | null;
        photo_url?: string | null;
        is_secret?: boolean;
        comments_count?: number;
        likes_count: number;
        created_at: string;
      }>
    > {
      const qs = q && q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
      return request(`/admin/answers${qs}`);
    },
    adminGetUserDetails(userId: string): Promise<{
      email: string;
      vibe_filter_level: string;
      last_streak_date?: string | null;
      recent_answers: Array<{
        answer_id: string;
        question_body: string;
        answer_body: string;
        audio_url?: string | null;
        photo_url?: string | null;
        likes_count: number;
        created_at: string;
      }>;
      recent_questions: Array<{
        id: string;
        body: string;
        status: string;
        vibe_label: string;
        created_at: string;
      }>;
    }> {
      return request(`/admin/users/${encodeURIComponent(userId)}/details`);
    },
    adminPurgeBlockedQuestions(): Promise<{ deleted_count: number }> {
      return request('/admin/moderation/purge-blocked', { method: 'POST' });
    },
    adminApproveAllBlockedQuestions(): Promise<{ approved_count: number }> {
      return request('/admin/moderation/approve-all-blocked', { method: 'POST' });
    },
    adminListBannedFingerprints(): Promise<
      Array<{
        fingerprint: string;
        fingerprint_short: string;
        reason: string;
        banned_by: string;
        created_at: string;
      }>
    > {
      return request('/admin/banned-fingerprints');
    },
    adminBanFingerprint(
      fingerprint: string,
      reason = 'Abusive anonymous device'
    ): Promise<{
      fingerprint: string;
      fingerprint_short: string;
      reason: string;
      banned_by: string;
      created_at: string;
    }> {
      return request('/admin/banned-fingerprints', {
        method: 'POST',
        body: JSON.stringify({ fingerprint, reason }),
      });
    },
    adminUnbanFingerprint(fingerprint: string): Promise<{ unbanned: boolean; fingerprint: string }> {
      return request(`/admin/banned-fingerprints/${encodeURIComponent(fingerprint)}`, {
        method: 'DELETE',
      });
    },
    getAdminFeatureFlags(): Promise<{
      allow_signups: boolean;
      maintenance_mode: boolean;
      updated_by: string;
      updated_at: string;
    }> {
      return request('/admin/feature-flags');
    },
    updateAdminFeatureFlags(payload: {
      allow_signups: boolean;
      maintenance_mode: boolean;
    }): Promise<{
      allow_signups: boolean;
      maintenance_mode: boolean;
      updated_by: string;
      updated_at: string;
    }> {
      return request('/admin/feature-flags', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    adminDeleteUser(userId: string): Promise<{ deleted: boolean; username: string }> {
      return request(`/admin/users/${encodeURIComponent(userId)}`, {
        method: 'DELETE',
      });
    },
    adminSendDirectNote(userId: string, body: string): Promise<{ sent: boolean; username: string }> {
      return request(`/admin/users/${encodeURIComponent(userId)}/message`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      });
    },
    adminSanitizeProfile(
      userId: string,
      payload: { reset_avatar?: boolean; reset_cover?: boolean; clear_bio?: boolean }
    ): Promise<UserPublicProfile> {
      return request(`/admin/users/${encodeURIComponent(userId)}/sanitize-profile`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    getAdminBlockedWords(): Promise<{
      words: string;
      updated_by: string;
      updated_at: string;
    }> {
      return request('/admin/blocked-words');
    },
    updateAdminBlockedWords(words: string): Promise<{
      words: string;
      updated_by: string;
      updated_at: string;
    }> {
      return request('/admin/blocked-words', {
        method: 'POST',
        body: JSON.stringify({ words }),
      });
    },
    adminBootstrap(): Promise<{
      overview: AdminOverviewResponse;
      analytics: {
        trends_7d: Array<{
          date: string;
          label: string;
          users: number;
          questions: number;
          answers: number;
          blocked: number;
        }>;
        content_mix: {
          text: number;
          voice: number;
          photo: number;
          secret: number;
          super_ask: number;
        };
        top_creators: Array<{
          username: string;
          display_name: string;
          answered_count: number;
          total_likes_count: number;
          coins_balance: number;
          streak_days: number;
        }>;
      };
      users: UserPublicProfile[];
      blocked_questions: AdminModerationQuestionItem[];
      announcement: { active: boolean; message: string };
      audit_logs: Array<{
        id: string;
        admin_username: string;
        action: string;
        target: string;
        details: string;
        created_at: string;
      }>;
      verification_requests: Array<{
        user_id: string;
        username: string;
        display_name: string;
        avatar_url?: string;
        reason: string;
        social_link?: string;
        status: 'pending' | 'approved' | 'rejected';
        admin_note?: string;
        reviewed_by?: string;
        created_at: string;
      }>;
      inquiries: Array<{
        tracking_code: string;
        name: string;
        email: string;
        username: string;
        topic: string;
        message: string;
        status: string;
        admin_reply: string;
        replied_by: string;
        created_at: string;
      }>;
      content_reports: Array<{
        id: string;
        answer_id: string;
        reporter: string;
        reason: string;
        status: string;
        created_at: string;
        answer_exists?: boolean;
        author_id?: string;
        author_username?: string;
        author_is_suspended?: boolean;
        question_body?: string;
        answer_body?: string;
        audio_url?: string | null;
        photo_url?: string | null;
      }>;
      weekly_challenge: {
        active: boolean;
        title: string;
        prompt: string;
        reward_coins: number;
      };
      blocked_words: {
        words: string;
        updated_by: string;
        updated_at: string;
      };
      banned_fingerprints?: Array<{
        fingerprint: string;
        fingerprint_short: string;
        reason: string;
        banned_by: string;
        created_at: string;
      }>;
    }> {
      return request('/admin/bootstrap');
    },
    getWeeklyChallenge(): Promise<{
      active: boolean;
      title: string;
      prompt: string;
      reward_coins: number;
    }> {
      return request('/admin/weekly-challenge');
    },
    updateWeeklyChallenge(payload: {
      active: boolean;
      title: string;
      prompt: string;
      reward_coins: number;
    }): Promise<{ active: boolean; title: string; prompt: string; reward_coins: number }> {
      return request('/admin/weekly-challenge', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    getEmailVerificationStatus(): Promise<{
      email: string;
      email_verified: boolean;
    }> {
      return request('/users/me/email-verification');
    },
    sendEmailVerificationCode(): Promise<{
      sent: boolean;
      configured?: boolean;
      already_verified?: boolean;
      message: string;
    }> {
      return request('/users/me/email-verification/send', {
        method: 'POST',
      });
    },
    confirmEmailVerificationCode(code: string): Promise<{
      verified: boolean;
      message: string;
    }> {
      return request('/users/me/email-verification/confirm', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
    },
  };
}
