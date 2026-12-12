// LinkMatch の表示の決まり（画面を使わない部分）。tests/linkmatch.test.ts で確かめる。
// node:test が型だけ取り除いて読めるよう、ここでは値を import しない。
import type { AgentSettings, ComposedWant, ConnectionState, FeedPost, Pitch } from "./lmApi";

export type Service = "garden" | "linkmatch";
export const SERVICE_KEY = "service";

// 保存された値から、開くサービスを決める（知らない値・無いときは箱庭フリマ）
export function serviceFrom(saved: string | null | undefined, hash = ""): Service {
  if (hash === "#linkmatch") return "linkmatch";
  if (hash === "#garden") return "garden";
  return saved === "linkmatch" ? "linkmatch" : "garden";
}

// ¥1,500
export function yen(n: number): string {
  return `¥${Math.round(n).toLocaleString("ja-JP")}`;
}

// 予算の入力欄の文字数。上限 9,999,999 円をいちばん長く書いた「¥9,999,999円」が入る長さ
export const BUDGET_INPUT_MAX = 12;
// タグの入力欄の文字数。「#」＋20文字（サーバーの TagMax）＋区切りの空白 を5つ（TagsMax）入る長さ
export const TAGS_INPUT_MAX = 5 * (20 + 2);

// タグの入力（「#モニター 27インチ、駒場」のような1行）→ 配列。先頭の # を外し、空白・読点・カンマで区切り、重複を除いて max 個・各 maxLen 文字まで
export function parseTags(input: string, max = 5, maxLen = 20): string[] {
  const out: string[] = [];
  for (const raw of input.split(/[\s,、，]+/)) {
    const t = raw.replace(/^[#＃]+/, "").trim();
    if (!t || Array.from(t).length > maxLen || out.includes(t)) continue;
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}

// 予算の入力（「10000」「1万」「¥9,800」）→ 円。読めない・0以下は 0（指定なし）
export function parseBudget(input: string): number {
  const s = input.replace(/[¥￥,，\s円]/g, "").normalize("NFKC");
  const man = /^(\d+(?:\.\d+)?)万$/.exec(s);
  const n = man ? Math.round(Number(man[1]) * 10000) : /^\d+$/.test(s) ? Number(s) : 0;
  return Number.isFinite(n) && n > 0 && n <= 9_999_999 ? n : 0;
}

// 「AI で整える」に渡せる長さか。長すぎるときは黙って切らず、ボタンを止める（max は COMPOSE_TEXT_MAX）
export function canPolish(body: string, max: number): boolean {
  const n = Array.from(body.trim()).length;
  return n > 0 && n <= max;
}

export type ComposeFields = { body: string; budget: string; tags: string; place: string };

// AI の結果を入力欄へ反映する。AI が値を返した欄だけ上書きし、自分で入れた予算・タグ・場所は消さない（タグは足し合わせる）
export function applyComposed(cur: ComposeFields, r: ComposedWant, maxTags = 5): ComposeFields {
  const aiTags = (r.tags ?? []).map((t) => t.replace(/^[#＃]+/, "").trim()).filter(Boolean);
  const merged = parseTags([...parseTags(cur.tags, maxTags), ...aiTags].map((t) => `#${t}`).join(" "), maxTags);
  return {
    body: r.body ? r.body : cur.body,
    budget: r.budget > 0 ? String(r.budget) : cur.budget,
    tags: aiTags.length ? merged.map((t) => `#${t}`).join(" ") : cur.tags,
    place: r.place ? r.place : cur.place,
  };
}

export type PitchSort = "recommended" | "price" | "new";

// 営業の並べ替え。おすすめ＝予算内を先に・その中で安い順、予算外は後ろ（予算なしなら安い順）。価格の安い順。新しい順。
export function sortPitches(pitches: Pitch[], sort: PitchSort, budget = 0): Pitch[] {
  const list = [...pitches];
  const byPrice = (a: Pitch, b: Pitch) => a.item.price - b.item.price || a.id.localeCompare(b.id);
  if (sort === "price") return list.sort(byPrice);
  if (sort === "new") return list.sort((a, b) => b.id.localeCompare(a.id));
  return list.sort((a, b) => {
    const sold = Number(a.item.status === "sold") - Number(b.item.status === "sold");
    if (sold) return sold;
    if (budget > 0) {
      const over = Number(a.item.price > budget) - Number(b.item.price > budget);
      if (over) return over;
    }
    return byPrice(a, b);
  });
}

// 営業できる投稿か（ほかの人の欲しいもので、まだ営業していない）
export function canPitch(post: Pick<FeedPost, "kind" | "author">, myId: string): boolean {
  return post.kind === "want" && myId !== "" && post.author.id !== myId;
}

// 「この商品に決める（購入へ）」を出すか：投稿者本人が見ていて、商品が出品中
export function canDecide(post: Pick<FeedPost, "author">, pitch: Pick<Pitch, "item">, myId: string): boolean {
  return myId !== "" && post.author.id === myId && pitch.item.status === "on_sale";
}

// 68%（営業0件などで null なら「—」）
export function percent(rate: number | null | undefined): string {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return "—";
  return `${Math.round(rate * 100)}%`;
}

// ★4.9（12件）／ まだ評価なし
export function ratingLabel(avg: number | null | undefined, count: number | undefined): string {
  if (avg === null || avg === undefined || !count) return "まだ評価なし";
  return `★${avg.toFixed(1)}（${count}件）`;
}

// つながりのボタンの文言と、押したときに何をするか
export function connectButton(state: ConnectionState | undefined): { label: string; action: "connect" | "disconnect" | "none"; primary: boolean } {
  switch (state) {
    case "connected":
      return { label: "つながり済み", action: "disconnect", primary: false };
    case "pending_out":
      return { label: "申請中（取り消す）", action: "disconnect", primary: false };
    case "pending_in":
      return { label: "承認する", action: "connect", primary: true };
    case "self":
      return { label: "", action: "none", primary: false };
    default:
      return { label: "つながる", action: "connect", primary: true };
  }
}

// 「AI 営業担当」「Muse が代理で投稿」か「本人による投稿」
export function viaLabel(via: string, kind: "post" | "pitch"): string {
  if (via === "ai") return kind === "pitch" ? "AI 営業担当が営業" : "AI 営業担当";
  if (via === "muse") return "Muse が代理で投稿";
  return kind === "pitch" ? "本人による営業" : "本人による投稿";
}

// トークンを伏せて見せる（先頭の muse_ と末尾4文字だけ）
export function maskToken(token: string): string {
  if (token.length <= 9) return "•".repeat(token.length);
  return `${token.slice(0, 5)}${"•".repeat(24)}${token.slice(-4)}`;
}

// AI 営業担当の営業を投稿に足す。同じ営業（id）・同じ商品は二重にしない。古い順（id 順）に並べ、件数も足した分だけ増やす
export function mergePitches<P extends Pick<FeedPost, "pitch_count" | "pitches">>(post: P, add: Pitch[]): P {
  const ids = new Set(post.pitches.map((p) => p.id));
  const items = new Set(post.pitches.map((p) => p.item.id));
  const fresh: Pitch[] = [];
  for (const p of add) {
    if (ids.has(p.id) || items.has(p.item.id)) continue;
    ids.add(p.id);
    items.add(p.item.id);
    fresh.push(p);
  }
  if (!fresh.length) return post;
  const pitches = [...post.pitches, ...fresh].sort((a, b) => a.id.localeCompare(b.id));
  return { ...post, pitches, pitch_count: post.pitch_count + fresh.length };
}

// 投稿直後の AI 営業担当の結果の1行
export function aiMatchLine(n: number): string {
  return n > 0 ? `AI 営業担当から ${n} 件の営業が届きました` : "いまは合う出品が見つかりませんでした";
}

// 「今すぐ AI に営業させる」の結果の1行
export function aiRunLine(n: number): string {
  return n > 0 ? `AI 営業担当が ${n} 件営業しました` : "いまは営業できる欲しいものが見つかりませんでした";
}

// フィードの「AI 営業担当をオンにすると…」を出すか：まだ設定を保存したことがなく、オフで、「あとで」を押していない
export function showAiBanner(s: Pick<AgentSettings, "ai_auto_pitch" | "updated_at"> | null | undefined, dismissed: boolean): boolean {
  return !!s && !dismissed && s.updated_at === null && !s.ai_auto_pitch;
}
export const aiBannerKey = (userId: string) => `lm-ai-banner-later:${userId}`;

// 行動ログの「誰が」（actor が無い古い行は Muse）
export function actorLabel(actor: string | undefined): string {
  return actor === "ai" ? "AI 営業担当" : "Muse";
}

// 「自分の営業」の予算の札：相手の予算が無ければ出さない
export function budgetLabel(price: number, budget: number): { text: string; over: boolean } | null {
  if (!budget || budget <= 0) return null;
  return price <= budget ? { text: `予算 ${yen(budget)} 以内`, over: false } : { text: `予算 ${yen(budget)} を超え`, over: true };
}

// 不適切な内容で投稿・営業が止められたとき（422 prohibited）に画面に出す文。サーバーの理由があればそれを、無ければ決まった文。
// prohibited でなければ null
export function prohibitedReason(body: unknown): string | null {
  if (!body || typeof body !== "object" || (body as { error?: unknown }).error !== "prohibited") return null;
  const reason = (body as { reason?: unknown }).reason;
  return typeof reason === "string" && reason.trim() ? reason.trim() : "不適切な内容が含まれている可能性があるため、投稿できません";
}
