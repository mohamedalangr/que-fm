from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator, model_validator


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail

VibeFilterLevel = Literal["chill", "balanced", "strict"]
QuestionStatus = Literal["pending", "answered", "hidden", "blocked"]
QuestionMode = Literal["friend", "shoutout", "versus"]
AnswerType = Literal["text", "voice", "hybrid", "photo"]
CardTheme = Literal["midnight", "neon-pulse", "sunset-glow", "cyber-mint", "minimal-mono"]


class UserRegisterRequest(BaseModel):
    username: str = Field(..., min_length=3, max_length=30, pattern=r"^[a-zA-Z0-9_]+$")
    display_name: str = Field(..., min_length=1, max_length=60)
    email: str = Field(..., min_length=5, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(..., min_length=6, max_length=128)
    bio: Optional[str] = Field(default="Ask me anything — voice or text replies ✨", max_length=160)
    active_prompt_deck: str = Field(default="general", max_length=50)
    vibe_filter_level: VibeFilterLevel = "balanced"
    referred_by: Optional[str] = Field(default=None, max_length=30)

    @field_validator("username")
    @classmethod
    def lowercase_username(cls, v: str) -> str:
        return v.strip().lower()


class UserLoginRequest(BaseModel):
    username_or_email: str
    password: str


class SocialLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=20)
    preferred_username: Optional[str] = Field(default=None, max_length=30)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=6, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)


class ForgotPasswordRequest(BaseModel):
    username_or_email: str = Field(..., min_length=2, max_length=120)


class ResetPasswordConfirmRequest(BaseModel):
    username_or_email: str = Field(..., min_length=2, max_length=120)
    code: str = Field(..., min_length=6, max_length=6)
    new_password: str = Field(..., min_length=6, max_length=128)


class UserUpdateProfileRequest(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    bio: Optional[str] = Field(default=None, max_length=160)
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    mood_emoji: Optional[str] = Field(default=None, max_length=16)
    location: Optional[str] = Field(default=None, max_length=80)
    website_url: Optional[str] = Field(default=None, max_length=160)
    hashtags: Optional[str] = Field(default=None, max_length=160)
    is_online: Optional[bool] = None
    allow_anonymous: Optional[bool] = None
    vibe_filter_level: Optional[VibeFilterLevel] = None
    active_prompt_deck: Optional[str] = None
    theme_preference: Optional[CardTheme] = None
    accent_color: Optional[str] = Field(default=None, max_length=24)
    ama_topic: Optional[str] = Field(default=None, max_length=120)
    muted_words: Optional[str] = Field(default=None, max_length=500)
    notification_prefs: Optional[dict[str, bool]] = None

    model_config = {"extra": "forbid"}


class StagingProfileShadowFields(BaseModel):
    display_name: Optional[str] = Field(default=None, min_length=1, max_length=60)
    bio: Optional[str] = Field(default=None, max_length=160)
    mood_emoji: Optional[str] = Field(default=None, max_length=16)
    location: Optional[str] = Field(default=None, max_length=80)
    website_url: Optional[str] = Field(default=None, max_length=160)
    hashtags: Optional[str] = Field(default=None, max_length=160)

    model_config = {"extra": "forbid"}


class StagingProfileShadowUpdateRequest(StagingProfileShadowFields):
    @field_validator("display_name")
    @classmethod
    def strip_display_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return value
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Display name cannot be empty.")
        return cleaned

    @field_validator("bio", "location", "website_url", "hashtags")
    @classmethod
    def strip_optional_text(cls, value: Optional[str]) -> Optional[str]:
        return value.strip() if value is not None else value

    @model_validator(mode="after")
    def require_at_least_one_field(self) -> "StagingProfileShadowUpdateRequest":
        if not self.model_fields_set:
            raise ValueError("At least one profile field must be provided.")
        return self


class StagingProfileShadowResponse(BaseModel):
    user_id: str
    profile: Optional[StagingProfileShadowFields] = None


class UserPublicProfile(BaseModel):
    id: str
    username: str
    display_name: str
    bio: Optional[str] = None
    avatar_url: Optional[str] = None
    cover_url: Optional[str] = None
    accent_color: Optional[str] = None
    mood_emoji: str = "😂"
    location: Optional[str] = "Cairo • Dubai"
    website_url: Optional[str] = "que.fm"
    hashtags: Optional[str] = "#design #music #late_night #quefm"
    is_online: bool = True
    last_active_at: Optional[datetime] = None
    allow_anonymous: bool
    vibe_filter_level: VibeFilterLevel
    active_prompt_deck: str
    theme_preference: str
    answered_count: int = 0
    total_likes_count: int = 0
    voice_answers_count: int = 0
    coins_balance: int = 150
    streak_days: int = 3
    ama_topic: Optional[str] = None
    is_boosted: bool = False
    profile_views: int = 42
    daily_claim_available: bool = True
    muted_words: Optional[str] = None
    is_admin: bool = False
    is_suspended: bool = False
    is_verified: bool = False
    badges: list[str] = []
    followers_count: int = 0
    following_count: int = 0
    pending_inbox_count: int = 0
    is_followed_by_me: bool = False
    notification_prefs: dict[str, bool] = {}
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublicProfile


class FirebaseCustomTokenResponse(BaseModel):
    custom_token: str
    token_type: str = "firebase-custom-token"


class QuestionCreateRequest(BaseModel):
    recipient_username: str = Field(..., min_length=1, max_length=30)
    body: str = Field(..., min_length=2, max_length=500)
    is_anonymous: bool = True
    question_mode: QuestionMode = "friend"
    poll_option_a: Optional[str] = Field(default=None, max_length=120)
    poll_option_b: Optional[str] = Field(default=None, max_length=120)
    is_super_ask: bool = False
    prompt_tag: Optional[str] = Field(default="general", max_length=50)
    sender_hint: Optional[str] = Field(default=None, max_length=120)
    client_device_id: Optional[str] = Field(default="", max_length=64)

    @field_validator("body")
    @classmethod
    def strip_body(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Question must be at least 2 characters long.")
        return cleaned


class SenderPreview(BaseModel):
    id: str
    username: str
    display_name: str
    avatar_url: Optional[str] = None


class QuestionSubmittedResponse(BaseModel):
    id: str
    recipient_username: str
    status: QuestionStatus
    vibe_shield_passed: bool
    vibe_label: str
    toxicity_score: float
    is_super_ask: bool = False
    shoutout_recipients_count: int = 1
    message: str
    created_at: datetime


class QuestionInboxItem(BaseModel):
    id: str
    recipient_id: str
    is_anonymous: bool
    question_mode: QuestionMode = "friend"
    is_super_ask: bool = False
    poll_option_a: Optional[str] = None
    poll_option_b: Optional[str] = None
    sender: Optional[SenderPreview] = None
    sender_fingerprint_short: Optional[str] = None
    sender_hint: Optional[str] = None
    safe_clues: list[str] = []
    prompt_tag: Optional[str] = None
    body: str
    toxicity_score: float
    vibe_label: str
    vibe_reason: Optional[str] = None
    status: QuestionStatus
    created_at: datetime


class AnswerCommentItem(BaseModel):
    id: str
    answer_id: str
    is_anonymous: bool
    author_label: str
    body: str
    is_approved: bool = True
    created_at: datetime


class AnswerCommentCreateRequest(BaseModel):
    body: str = Field(..., min_length=1, max_length=400)
    is_anonymous: bool = True


class AnswerCreateRequest(BaseModel):
    question_id: str
    answer_type: AnswerType = "text"
    text_body: Optional[str] = Field(default=None, max_length=2000)
    photo_url: Optional[str] = None
    audio_url: Optional[str] = None
    audio_duration_sec: Optional[int] = Field(default=None, ge=1, le=15)
    waveform_peaks: Optional[list[float]] = None
    track_title: Optional[str] = Field(default=None, max_length=120)
    track_artist: Optional[str] = Field(default=None, max_length=120)
    card_theme: CardTheme = "midnight"
    is_secret: bool = False


class DirectPromptAnswerRequest(BaseModel):
    prompt_body: str = Field(..., min_length=2, max_length=500)
    prompt_tag: str = "general"
    text_body: Optional[str] = Field(default=None, max_length=2000)
    photo_url: Optional[str] = None
    audio_url: Optional[str] = None
    audio_duration_sec: Optional[int] = Field(default=None, ge=1, le=15)
    waveform_peaks: Optional[list[float]] = None


class TopQuestionCard(BaseModel):
    id: str
    prompt_body: str
    category: str
    author_name: str
    author_avatar: str
    bg_image: str
    answers_count: int


class QACardItem(BaseModel):
    answer_id: str
    question_id: str
    question_body: str
    question_mode: QuestionMode = "friend"
    is_super_ask: bool = False
    poll_option_a: Optional[str] = None
    poll_option_b: Optional[str] = None
    poll_votes_a: int = 0
    poll_votes_b: int = 0
    question_prompt_tag: Optional[str] = None
    question_is_anonymous: bool
    question_sender: Optional[SenderPreview] = None
    question_sender_hint: Optional[str] = None
    question_created_at: datetime
    author: UserPublicProfile
    answer_type: AnswerType
    text_body: Optional[str] = None
    photo_url: Optional[str] = None
    audio_url: Optional[str] = None
    audio_duration_sec: Optional[int] = None
    waveform_peaks: list[float] = []
    track_title: Optional[str] = None
    track_artist: Optional[str] = None
    card_theme: CardTheme
    likes_count: int
    is_pinned: bool = False
    is_secret: bool = False
    is_bookmarked: bool = False
    reactions: dict[str, int] = {"heart": 0, "laugh": 0, "fire": 0, "wow": 0}
    user_reaction: Optional[str] = None
    comments: list[AnswerCommentItem] = []
    answered_at: datetime


class VibeCheckRequest(BaseModel):
    body: str = Field(..., min_length=1, max_length=500)
    vibe_filter_level: VibeFilterLevel = "balanced"


class VibeCheckResponse(BaseModel):
    toxicity_score: float
    vibe_label: str
    allowed: bool
    reason: str


class NotificationActivityItem(BaseModel):
    id: str
    kind: Literal["question", "like", "comment", "reward", "follow"]
    title: str
    subtitle: str
    link: str
    created_at: datetime


class DailyClaimResponse(BaseModel):
    claimed: bool
    reward_coins: int
    coins_balance: int
    streak_days: int
    message: str


class CreatorAnalyticsResponse(BaseModel):
    profile_views: int
    total_questions_received: int
    answered_count: int
    pending_count: int
    blocked_spam_count: int
    response_rate_percent: int
    total_likes_count: int
    voice_answers_count: int
    secret_answers_count: int
    super_asks_received: int
    coins_balance: int
    streak_days: int
    reactions_breakdown: dict[str, int]
    top_answer_question: Optional[str] = None
    top_answer_likes: int = 0


class AdminUserUpdateRequest(BaseModel):
    coins_balance: Optional[int] = Field(default=None, ge=0, le=1000000)
    is_boosted: Optional[bool] = None
    is_admin: Optional[bool] = None
    is_suspended: Optional[bool] = None
    is_verified: Optional[bool] = None


class AdminOverviewResponse(BaseModel):
    total_users: int
    suspended_users: int
    total_questions: int
    pending_questions: int
    blocked_questions: int
    total_answers: int
    voice_answers: int
    super_asks: int
    boosted_creators: int


class AdminModerationQuestionItem(BaseModel):
    id: str
    recipient_username: str
    body: str
    vibe_label: str
    vibe_reason: Optional[str] = None
    sender_fingerprint: Optional[str] = None
    sender_fingerprint_short: Optional[str] = None
    status: str
    is_super_ask: bool = False
    created_at: datetime
