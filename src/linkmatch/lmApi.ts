// LinkMatch（LinkedIn 風の営業フィード）の通信。仕様は backend の controller/feed.go と
// 「新サービス_営業フィード/API追加仕様_2026-12-12.md」。
import { API_URL, ApiError, authFetch, optionalHeaders } from "../api";
import { codeOf } from "../apiErrors";
import { prohibitedReason } from "./lmView";
import type { Message } from "../api";

export type Seller = { id: string; display_name: string };
export type Via = "human" | "muse" | "ai";

export type ItemCard = {
  id: string;
  title: string;
  price: number;
  status: "on_sale" | "sold";
  photo_image_id: string;
  figure_image_id: string;
  has_figure: boolean;
  photo_ai?: boolean; // 写真を AI が描いたか
};

export type Pitch = {
  id: string;
  post_id: string;
  body: string;
  author: Seller;
  item: ItemCard;
  via: Via;
  created_at: string;
  place?: string;
};

export type FeedPost = {
  id: string;
  kind: "want" | "offer";
  body: string;
  author: Seller;
  item: ItemCard | null;
  via: Via;
  created_at: string;
  pitch_count: number;
  pitches: Pitch[];
  pitched_by_me: boolean;
  place?: string;
  budget?: number;
  tags?: string[];
  view_count?: number;
  like_count?: number;
  liked?: boolean;
};

export type ConnectionState = "self" | "none" | "pending_out" | "pending_in" | "connected";

export type AgentSummary = {
  allow_post: boolean;
  allow_pitch: boolean;
  daily_pitch_max: number;
  places: string;
  last_used_at: string | null;
};

export type Profile = {
  member: Seller;
  muse_connected: boolean;
  items: ItemCard[];
  wants: FeedPost[];
  sold_count: number;
  bought_count: number;
  headline?: string;
  bio?: string;
  profile_views_week?: number;
  pitch_count?: number;
  matched_count?: number;
  match_rate?: number | null;
  rating_avg?: number | null;
  rating_count?: number;
  connection_count?: number;
  connection_state?: ConnectionState;
  recent_sold?: string[];
  recent_bought?: string[];
  agent?: AgentSummary | null;
  ai_pitch_today?: number;
};

export type ConnMember = { id: string; display_name: string; headline: string; since?: string; reason?: string };
export type Connections = { connected: ConnMember[]; incoming: ConnMember[]; outgoing: ConnMember[] };

export type TokenStatus = { connected: boolean; created_at: string | null; last_used_at: string | null };
export type TokenIssued = { token: string; created_at: string };

export type AgentSettings = {
  allow_post: boolean;
  allow_pitch: boolean;
  allow_draft: boolean;
  daily_pitch_max: number;
  places: string;
  price_margin_pct: number;
  min_condition: "any" | "good" | "like_new";
  ai_auto_pitch: boolean;
  updated_at: string | null; // 本人が一度も保存していなければ null
};
export type AgentLog = { id: string; action: "post" | "pitch" | "draft"; summary: string; target_id: string; created_at: string; actor?: "muse" | "ai" };
export type ComposedWant = { body: string; budget: number; tags: string[]; place: string };
export type Draft = { id: string; conversation_id: string; body: string; via: "muse" | "gemini"; created_at: string };
export type Match = ItemCard & { reason?: string };

export const POST_BODY_MAX = 500;
export const PITCH_BODY_MAX = 300;
export const PLACE_MAX = 50;
export const TAGS_MAX = 5;
export const HEADLINE_MAX = 100;
export const BIO_MAX = 300;

// コード → 日本語（ここに無いコードは fallback）
const MESSAGES: Record<string, string> = {
  invalid_input: "入力を確かめてください",
  unauthorized: "ログインし直してください",
  profile_required: "表示名を登録してください",
  forbidden: "この操作はできません",
  not_found: "見つかりませんでした",
  too_many: "少し時間をおいてから、もう一度お試しください",
  pitch_exists: "この商品はもうこの投稿に営業済みです",
  own_post: "自分の投稿には営業できません",
  not_want: "営業できるのは「欲しいもの」の投稿だけです",
  over_budget: "相手の予算（＋設定の超過の幅）を超える商品は営業できません",
  already_sold: "売り切れた商品は使えません",
  already_rated: "もう評価しました",
  not_sold: "まだ売れていない商品です",
  agent_not_allowed: "Muse にこの操作を許可していません",
  ai_off: "AI 営業担当がオフです。設定でオンにしてください",
  ai_unavailable: "AI が混み合っています。少し待ってからもう一度お試しください",
};

async function fail(res: Response, fallback: string): Promise<never> {
  const body: unknown = await res.json().catch(() => null);
  const code = codeOf(body);
  // 不適切な内容で止められたときは、サーバーが返した理由をそのまま出す
  throw new ApiError(prohibitedReason(body) ?? MESSAGES[code] ?? `${fallback} (HTTP ${res.status})`, res.status, code);
}

async function getPublic<T>(path: string, fallback: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { headers: await optionalHeaders() });
  if (!res.ok) return fail(res, fallback);
  return res.json();
}

async function send<T>(method: string, path: string, body: unknown, fallback: string): Promise<T> {
  const res = await authFetch(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!res.ok) return fail(res, fallback);
  const text = await res.text(); // DELETE などで本文が空のこともある
  return (text ? JSON.parse(text) : undefined) as T;
}

const enc = encodeURIComponent;

// ---- フィード ----
export function getFeed(opts: { before?: string; kind?: "want" | "offer" | ""; author?: string; q?: string; limit?: number } = {}): Promise<FeedPost[]> {
  const p = new URLSearchParams();
  if (opts.before) p.set("before", opts.before);
  if (opts.kind) p.set("kind", opts.kind);
  if (opts.author) p.set("author", opts.author);
  if (opts.q) p.set("q", opts.q);
  if (opts.limit) p.set("limit", String(opts.limit));
  const qs = p.toString();
  return getPublic(`/feed${qs ? `?${qs}` : ""}`, "フィードを読めませんでした");
}

export const getPost = (id: string) => getPublic<FeedPost>(`/feed/posts/${enc(id)}`, "投稿を読めませんでした");

export type PostInput = { kind: "want" | "offer"; body: string; item_id?: string; place?: string; budget?: number; tags?: string[] };
export const createPost = (input: PostInput) => send<FeedPost>("POST", "/feed/posts", input, "投稿できませんでした");

export const createPitch = (postId: string, input: { item_id: string; body: string; place?: string }) =>
  send<Pitch>("POST", `/feed/posts/${enc(postId)}/pitches`, input, "営業できませんでした");

export const setPostLike = (postId: string, liked: boolean) =>
  send<{ liked: boolean; like_count: number }>(liked ? "PUT" : "DELETE", `/feed/posts/${enc(postId)}/like`, undefined, "いいねできませんでした");

// ---- AI 営業担当（LinkMatch に組み込み） ----
// 欲しいものを投稿した直後に1回呼ぶ。2回目以降はすでに作られた営業が返る
export const aiMatch = (postId: string) =>
  send<{ pitches: Pitch[] }>("POST", `/feed/posts/${enc(postId)}/ai-match`, undefined, "AI 営業担当が出品を探せませんでした").then((r) => r.pitches ?? []);
// 自分の出品を、合う欲しいものに AI が営業しに行く
export const aiPitchRun = () => send<{ pitches: Pitch[] }>("POST", "/me/ai-pitch/run", undefined, "AI に営業させられませんでした").then((r) => r.pitches ?? []);
// 走り書き → 本文・予算・タグ・場所
export const composeWant = (text: string) => send<ComposedWant>("POST", "/feed/compose", { text }, "AI で整えられませんでした");
export const COMPOSE_TEXT_MAX = 200;

// ---- プロフィール・つながり ----
export const getProfile = (id: string) => getPublic<Profile>(`/members/${enc(id)}/profile`, "プロフィールを読めませんでした");
export const saveProfile = (headline: string, bio: string) =>
  send<{ headline: string; bio: string }>("PUT", "/me/profile", { headline, bio }, "保存できませんでした");
export const connect = (id: string) => send<{ state: ConnectionState }>("POST", `/members/${enc(id)}/connect`, undefined, "つながれませんでした");
export const disconnect = (id: string) => send<{ state: ConnectionState }>("DELETE", `/members/${enc(id)}/connect`, undefined, "取り消せませんでした");
export const getConnections = () => send<Connections>("GET", "/me/connections", undefined, "つながりを読めませんでした");
export const getSuggestions = () => send<ConnMember[]>("GET", "/me/connection-suggestions", undefined, "おすすめを読めませんでした");
// AI のおすすめ営業：自分の欲しいものに届いた営業から、質が高そうなものを最大3件（理由つき）
export type PitchPick = { pitch: Pitch; reason: string; want: string; conversation_id: string };
export type PitchPicks = { picks: PitchPick[]; by_ai: boolean };
export const getPitchPicks = () => send<PitchPicks>("GET", "/me/pitch-picks", undefined, "おすすめの営業を読めませんでした");
// 自分が送った営業（誰に・どの欲しいものに・どの商品で。本人・AI 営業担当・Muse の全部、新しい順）
export type SentPitch = { pitch: Pitch; to: Seller; want: string; budget: number; conversation_id: string };
export const getMyPitches = () =>
  send<{ pitches: SentPitch[] }>("GET", "/me/pitches", undefined, "自分の営業を読めませんでした").then((r) => r.pitches ?? []);
export const getMatches = () => send<Match[]>("GET", "/me/matches", undefined, "おすすめを読めませんでした");

// ---- 評価 ----
export const rateItem = (itemId: string, stars: number, comment: string) =>
  send<{ rated: boolean; stars: number; comment: string }>("POST", `/items/${enc(itemId)}/rating`, { stars, comment }, "評価できませんでした");
export const getMyRating = (itemId: string) =>
  send<{ rated: boolean; stars: number; comment: string }>("GET", `/items/${enc(itemId)}/rating`, undefined, "評価を読めませんでした");

// ---- Muse 連携 ----
export const getToken = () => send<TokenStatus>("GET", "/me/agent-token", undefined, "連携の状態を読めませんでした");
export const issueToken = () => send<TokenIssued>("POST", "/me/agent-token", undefined, "トークンを発行できませんでした");
export const revokeToken = () => send<TokenStatus>("DELETE", "/me/agent-token", undefined, "連携を解除できませんでした");
export const getAgentSettings = () => send<AgentSettings>("GET", "/me/agent-settings", undefined, "設定を読めませんでした");
export const saveAgentSettings = (s: AgentSettings) => send<AgentSettings>("PUT", "/me/agent-settings", s, "設定を保存できませんでした");
export const getAgentLog = (limit = 20) => send<AgentLog[]>("GET", `/me/agent-log?limit=${limit}`, undefined, "行動ログを読めませんでした");

// ---- 返信の下書き ----
export const getDrafts = (convId: string) => send<Draft[]>("GET", `/conversations/${enc(convId)}/drafts`, undefined, "下書きを読めませんでした");
export const sendDraft = (convId: string, draftId: string, body?: string) =>
  send<Message>("POST", `/conversations/${enc(convId)}/drafts/${enc(draftId)}/send`, body === undefined ? {} : { body }, "送信できませんでした");
export const discardDraft = (convId: string, draftId: string) =>
  send<unknown>("DELETE", `/conversations/${enc(convId)}/drafts/${enc(draftId)}`, undefined, "下書きを消せませんでした");
export const generateDraft = (convId: string) =>
  send<Draft>("POST", `/conversations/${enc(convId)}/drafts/generate`, undefined, "下書きを作れませんでした");

// ---- 表示の小物（テストする部分は lmView.ts） ----
export const API_BASE = API_URL;
