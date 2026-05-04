// ── Settings ─────────────────────────────────────────────────────────────────

export interface KeyStatus {
  is_set: boolean;
  preview: string;
}

export interface SettingsStatus {
  youtube_api_key: KeyStatus;
  anthropic_api_key: KeyStatus;
  openai_api_key: KeyStatus;
  notion_token: KeyStatus;
  notion_parent_page_id: KeyStatus;
  youtube_channel_url: KeyStatus;
  linkedin_url: KeyStatus;
  notion_dbs_initialized: boolean;
}

export interface KeysUpdateRequest {
  youtube_api_key?: string;
  anthropic_api_key?: string;
  openai_api_key?: string;
  notion_token?: string;
  notion_parent_page_id?: string;
  youtube_channel_url?: string;
  linkedin_url?: string;
}

export interface SocialLinks {
  youtube_channel_url: string;
  linkedin_url: string;
}

export interface RepurposePrefs {
  linkedin_count: number;
  linkedin_length_variants: string[];
  shorts_count_default: number;
  shorts_min_sec: number;
  shorts_max_sec: number;
  project_fps: number;
  whisper_daily_budget_usd: number;
}

// ── Pillars ───────────────────────────────────────────────────────────────────

export interface Pillar {
  id: number;
  name: string;
  description: string | null;
  is_archived: boolean;
  created_at: string;
}

export interface PillarCreate {
  name: string;
  description?: string;
}

export interface PillarUpdate {
  name?: string;
  description?: string;
}

// ── Brand voice ───────────────────────────────────────────────────────────────

export interface BrandVoiceSample {
  id: number;
  title: string | null;
  body: string;
  source: string;
  source_video_id: string | null;
  created_at: string;
}

export interface BrandVoiceData {
  rules: string;
  samples: BrandVoiceSample[];
  extracted_rules: string | null;
  last_extracted_at: string | null;
}

export interface SampleInput {
  title?: string;
  body: string;
  source?: string;
}

// ── Jobs ──────────────────────────────────────────────────────────────────────

export interface Job {
  id: string;
  type: string;
  status: "queued" | "running" | "done" | "error";
  progress_pct: number;
  progress_msg: string | null;
  result_json: string | null;
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

// ── Research ──────────────────────────────────────────────────────────────────

export interface VideoSearchResult {
  video_id: string;
  title: string;
  channel_id: string;
  channel_title: string | null;
  thumbnail_url: string | null;
  published_at: string | null;
  view_count: number | null;
  like_count: number | null;
  comment_count: number | null;
  subscriber_count: number | null;
}

export interface VideoHistoryItem {
  video_id: string;
  title: string;
  channel_id: string;
  channel_title: string | null;
  thumbnail_url: string | null;
  view_count: number | null;
  published_at: string | null;
  deep_research_status: string | null;
  deep_research_error: string | null;
  deep_research_started_at: string | null;
  deep_research_completed_at: string | null;
  fetched_at: string;
}

export interface SearchResponse {
  videos: VideoSearchResult[];
  from_cache: boolean;
  quota_cost: number;
  quota_remaining: number;
}

export interface TranscriptStructure {
  hook: string | null;
  hook_end_time: number | null;
  pivots: Record<string, unknown>[];
  payoff: string | null;
  cta: string | null;
}

export interface HotMoment {
  timestamp: string;
  description: string;
  comment_count: number;
}

export interface EngagementStats {
  avg_views: number;
  like_ratio: number;
  comment_ratio: number;
  video_vs_avg_multiplier: number;
}

export interface DeepResearchResponse {
  video_id: string;
  title: string;
  transcript_available: boolean;
  transcript_quality: string | null;
  structure: TranscriptStructure | null;
  hot_moments: HotMoment[];
  engagement_stats: EngagementStats | null;
  top_comments: Record<string, unknown>[];
  job_id: string;
}

export interface QuotaStatus {
  used: number;
  remaining: number;
  limit: number;
  reset_at: string;
}

// ── Ideas ─────────────────────────────────────────────────────────────────────

export interface GeneratedIdea {
  temp_id: string;
  title: string;
  hooks: string[];
  angle: string;
}

export interface GenerateIdeasResponse {
  ideas: GeneratedIdea[];
  pillar_names: string[];
}

export interface IdeaDecisionItem {
  temp_id: string;
  status: "approved" | "rejected" | "edited";
  title: string;
  hooks: string[];
  angle: string;
  pillar_id?: number;
  reference_video_ids: string[];
}

export interface DecideIdeasRequest {
  ideas: IdeaDecisionItem[];
}

export interface IdeaResponse {
  id: number;
  pillar_id: number | null;
  title: string;
  hook_variants: string[];
  angle: string | null;
  reference_video_ids: string[];
  status: string;
  notion_page_id: string | null;
  generated_with_model: string | null;
  created_at: string;
  updated_at: string;
}

export interface IdeaPatch {
  title?: string;
  hook_variants?: string[];
  angle?: string;
  status?: string;
  pillar_id?: number;
}

// ── Scripts ───────────────────────────────────────────────────────────────────

export type ScriptMode = "hook" | "outline" | "full";

export interface IdeaOption {
  id: number;
  title: string;
  pillar_id: number | null;
  hooks: string[];
  angle: string | null;
  status: string;
}

export interface GenerateScriptRequest {
  idea_id: number;
  mode: ScriptMode;
  reference_video_ids: string[];
}

export interface ScriptResponse {
  id: number;
  idea_id: number | null;
  idea_title: string | null;
  mode: string;
  body_md: string;
  notion_page_id: string | null;
  generated_with_model: string | null;
  reference_video_ids: string[];
  created_at: string;
  updated_at: string;
}
