import { ArrowLeft, Eye, Heart, MapPin, MessageCircle, Send, Share2, ShoppingBag, Sparkles, Tag, Wallet } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { buyItem, listMyPurchases, startConversation, type Purchase } from "../api";
import { Icon } from "../Icon";
import { useLm } from "./LinkMatchApp";
import {
  aiMatch,
  aiPitchRun,
  composeWant,
  getAgentSettings,
  saveAgentSettings,
  COMPOSE_TEXT_MAX,
  type AgentSettings,
  createPitch,
  createPost,
  getFeed,
  getMatches,
  getMyPitches,
  getMyRating,
  getPost,
  getProfile,
  getSuggestions,
  connect,
  rateItem,
  setPostLike,
  PITCH_BODY_MAX,
  PLACE_MAX,
  POST_BODY_MAX,
  type ConnMember,
  type FeedPost,
  type ItemCard,
  type Match,
  type Pitch,
  type Profile,
  type SentPitch,
} from "./lmApi";
import { Avatar, Card, ErrorLine, errText, ItemCardView, MuseOn, Stars, ViaBadge, When } from "./lmParts";
import { BUDGET_INPUT_MAX, TAGS_INPUT_MAX, aiBannerKey, aiMatchLine, budgetLabel, aiRunLine, applyComposed, canDecide, canPolish, canPitch, mergePitches, parseBudget, parseTags, percent, showAiBanner, sortPitches, yen, type PitchSort } from "./lmView";

// 投稿カードに出す AI 営業担当の状況（探している／結果／エラー）
type AiNote = { text: string; error?: boolean };

// ================= ホーム（3列のフィード） =================
export function FeedPage({ q }: { q: string }) {
  const { me, myId } = useLm();
  const [kind, setKind] = useState<"" | "want" | "offer">("");
  const [posts, setPosts] = useState<FeedPost[] | null>(null);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState("");

  const load = useCallback(
    (before = "") => {
      getFeed({ kind, q, before })
        .then((got) => {
          setPosts((prev) => (before && prev ? [...prev, ...got] : got));
          setMore(got.length >= 20);
          setErr("");
        })
        .catch((e) => setErr(errText(e)));
    },
    [kind, q],
  );
  useEffect(() => load(), [load, myId]);

  const replace = (p: FeedPost) => setPosts((prev) => prev?.map((x) => (x.id === p.id ? p : x)) ?? prev);
  const [aiNotes, setAiNotes] = useState<Record<string, AiNote>>({});
  const [statsKey, setStatsKey] = useState(0);
  const note = (id: string, n: AiNote) => setAiNotes((prev) => ({ ...prev, [id]: n }));

  // 欲しいものを投稿したら、すぐ AI 営業担当に合う出品を探させる（失敗しても投稿はそのまま）
  const posted = (p: FeedPost) => {
    setPosts((prev) => [p, ...(prev ?? [])]);
    if (p.kind !== "want") return;
    note(p.id, { text: "AI 営業担当が合う出品を探しています…" });
    aiMatch(p.id)
      .then((got) => {
        setPosts((prev) => prev?.map((x) => (x.id === p.id ? mergePitches(x, got) : x)) ?? prev);
        note(p.id, { text: aiMatchLine(got.length) });
      })
      .catch((e) => note(p.id, { text: errText(e), error: true }));
  };

  return (
    <div className="lm-grid">
      <aside className="lm-left">
        {me ? <MeCard refreshKey={statsKey} /> : <GuestCard />}
      </aside>
      <div className="lm-center">
        {me && <AiBanner key={me.id} onRan={() => setStatsKey((k) => k + 1)} />}
        {me && <Composer onPosted={posted} />}
        <div className="lm-filter" role="tablist" aria-label="投稿の種類">
          {(
            [
              ["", "すべて"],
              ["want", "欲しいもの"],
              ["offer", "出品の紹介"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? "active" : ""} onClick={() => setKind(k)}>
              {label}
            </button>
          ))}
          {q && <span className="lm-muted">「{q}」の検索結果</span>}
        </div>
        <ErrorLine msg={err} />
        {posts === null && !err && <p className="lm-muted lm-pad">読み込み中…</p>}
        {posts?.length === 0 && (
          <Card>
            <p className="lm-muted">まだ投稿がありません。欲しいものを書いてみましょう。</p>
          </Card>
        )}
        {posts?.map((p) => <PostCard key={p.id} post={p} onChange={replace} aiNote={aiNotes[p.id]} />)}
        {more && posts && (
          <button className="lm-btn lm-btn-ghost lm-more" onClick={() => load(posts[posts.length - 1].id)}>
            もっと見る
          </button>
        )}
      </div>
      <aside className="lm-right">
        {me && <MatchesCard />}
        {me && <SuggestCard />}
        <HowCard />
      </aside>
    </div>
  );
}

function GuestCard() {
  const { needLogin } = useLm();
  return (
    <Card className="lm-guest">
      <h2>LinkMatch</h2>
      <p>欲しいものを書くと、ほかの人（とその人の Muse）が自分の出品を営業してくれるフリマです。</p>
      <button className="lm-btn lm-btn-primary" onClick={() => needLogin()}>
        Google でログイン
      </button>
    </Card>
  );
}

// 左の列：自分のプロフィールの小さいカード
function MeCard({ refreshKey = 0 }: { refreshKey?: number }) {
  const { me, go } = useLm();
  const [p, setP] = useState<Profile | null>(null);
  useEffect(() => {
    if (me) getProfile(me.id).then(setP).catch(() => setP(null));
  }, [me, refreshKey]);
  if (!me) return null;
  return (
    <Card className="lm-mecard">
      <div className="lm-cover" aria-hidden />
      <Avatar id={me.id} name={me.display_name} size="lg" onClick={() => go({ kind: "profile", id: me.id })} />
      <button className="lm-name lm-link" onClick={() => go({ kind: "profile", id: me.id })}>
        {me.display_name}
      </button>
      {p?.headline && <p className="lm-muted lm-small">{p.headline}</p>}
      {p?.muse_connected && <MuseOn />}
      <dl className="lm-stats">
        <div>
          <dt>出品中</dt>
          <dd>{p?.items.length ?? "—"}</dd>
        </div>
        <div>
          <dt>欲しいもの</dt>
          <dd>{p?.wants.length ?? "—"}</dd>
        </div>
        <div>
          <dt>マッチ率</dt>
          <dd>{percent(p?.match_rate)}</dd>
        </div>
        <div>
          <dt>今週の閲覧</dt>
          <dd>{p?.profile_views_week ?? "—"}</dd>
        </div>
        <div>
          <dt>今日 AI が営業</dt>
          <dd>{p ? (p.ai_pitch_today ?? 0) : "—"}</dd>
        </div>
      </dl>
      <button className="lm-btn lm-btn-ghost lm-wide" onClick={() => go({ kind: "settings" })}>
        AI 営業担当・Muse の設定
      </button>
    </Card>
  );
}

// フィードの上：AI 営業担当をまだ設定していない人へのお知らせ（「あとで」は端末に覚える）
function AiBanner({ onRan }: { onRan: () => void }) {
  const { myId, go } = useLm();
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  const [later, setLater] = useState(() => {
    try {
      return localStorage.getItem(aiBannerKey(myId)) === "1";
    } catch {
      return false;
    }
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => {
    getAgentSettings()
      .then(setSettings)
      .catch(() => setSettings(null));
  }, []);
  if (!done && !err && !showAiBanner(settings, later)) return null;

  const turnOn = async () => {
    if (!settings) return;
    setBusy(true);
    setErr("");
    try {
      setSettings(await saveAgentSettings({ ...settings, ai_auto_pitch: true }));
      setDone("AI 営業担当をオンにしました。合う欲しいものを探しています…");
      const got = await aiPitchRun();
      setDone(aiRunLine(got.length));
      onRan();
    } catch (e) {
      setDone((d) => (d ? "AI 営業担当をオンにしました" : d));
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const dismiss = () => {
    try {
      localStorage.setItem(aiBannerKey(myId), "1");
    } catch {
      /* 保存できなくても、この画面では閉じる */
    }
    setLater(true);
    setDone("");
    setErr("");
  };

  return (
    <Card className="lm-ai-banner">
      <p>
        <Icon as={Sparkles} size={16} /> AI 営業担当をオンにすると、あなたの出品を合う人に自動で営業します
      </p>
      <div className="lm-ai-row">
        {/* 読み上げ用の領域は先に置いておき、中身だけ変える（領域と同時に出た文は読まれないため） */}
        <span className="lm-muted" aria-live="polite">
          {done}
        </span>
        {done ? (
          <>
            <button className="lm-btn lm-btn-ghost lm-btn-sm" onClick={() => go({ kind: "settings" })}>
              設定を見る
            </button>
            <button className="lm-btn lm-btn-ghost lm-btn-sm" onClick={dismiss} disabled={busy}>
              閉じる
            </button>
          </>
        ) : (
          <>
            <button className="lm-btn lm-btn-primary" onClick={turnOn} disabled={busy || !settings}>
              オンにする
            </button>
            <button className="lm-btn lm-btn-ghost" onClick={dismiss} disabled={busy}>
              あとで
            </button>
          </>
        )}
      </div>
      <ErrorLine msg={err} />
    </Card>
  );
}

// 投稿の入力（欲しいものを書く／出品を紹介する）
function Composer({ onPosted }: { onPosted: (p: FeedPost) => void }) {
  const { me, myItems, go } = useLm();
  const [mode, setMode] = useState<"want" | "offer">("want");
  const [body, setBody] = useState("");
  const [itemId, setItemId] = useState("");
  const [place, setPlace] = useState("");
  const [budget, setBudget] = useState("");
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);
  const [polishing, setPolishing] = useState(false);
  const [err, setErr] = useState("");
  const tagList = parseTags(tags);

  // 走り書きを AI に本文・予算・タグ・場所へ分けてもらう（投稿前に直せる）
  const polishOk = canPolish(body, COMPOSE_TEXT_MAX);
  const polish = async () => {
    if (!canPolish(body, COMPOSE_TEXT_MAX)) return;
    const sent = body;
    setPolishing(true);
    setErr("");
    try {
      const r = await composeWant(sent.trim());
      // 整えている間は入力欄を読み取り専用にしているので、ここで上書きしても書きかけは消えない
      const next = applyComposed({ body: sent, budget, tags, place }, r);
      setBody(next.body);
      setBudget(next.budget);
      setTags(next.tags);
      setPlace(next.place);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setPolishing(false);
    }
  };
  const chosen = itemId || myItems[0]?.id || "";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const p = await createPost({
        kind: mode,
        body: body.trim(),
        item_id: mode === "offer" ? chosen : undefined,
        place: place.trim(),
        budget: mode === "want" ? parseBudget(budget) : 0,
        tags: tagList,
      });
      onPosted(p);
      setBody("");
      setPlace("");
      setBudget("");
      setTags("");
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="lm-composer">
      <div className="lm-composer-tabs" role="tablist">
        <button role="tab" aria-selected={mode === "want"} className={mode === "want" ? "active" : ""} onClick={() => setMode("want")}>
          <Icon as={Sparkles} size={16} />
          欲しいものを書く
        </button>
        <button role="tab" aria-selected={mode === "offer"} className={mode === "offer" ? "active" : ""} onClick={() => setMode("offer")}>
          <Icon as={ShoppingBag} size={16} />
          出品を紹介する
        </button>
      </div>
      <form onSubmit={submit}>
        <div className="lm-composer-row">
          {me && <Avatar id={me.id} name={me.display_name} />}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={POST_BODY_MAX}
            readOnly={polishing}
            rows={3}
            placeholder={mode === "want" ? "例：27インチくらいのモニターを探しています。駒場で受け取れると嬉しいです。" : "この商品のおすすめポイントを書いてください"}
            aria-label={mode === "want" ? "欲しいもの" : "紹介文"}
          />
        </div>
        {mode === "offer" &&
          (myItems.length ? (
            <label className="lm-field">
              紹介する商品
              <select value={chosen} onChange={(e) => setItemId(e.target.value)}>
                {myItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.title}（{yen(it.price)}）
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="lm-muted lm-small">
              出品中の商品がありません。
              <button type="button" className="lm-link" onClick={() => go({ kind: "mine" })}>
                出品・欲しいもの
              </button>
              から箱庭フリマの出品を使えます。
            </p>
          ))}
        <div className="lm-composer-extra">
          <label className="lm-mini">
            <Icon as={MapPin} size={14} />
            <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={PLACE_MAX} readOnly={polishing} placeholder="受け渡し場所（例：駒場キャンパス）" aria-label="受け渡し場所" />
          </label>
          {mode === "want" && (
            <label className="lm-mini">
              <Icon as={Wallet} size={14} />
              <input value={budget} onChange={(e) => setBudget(e.target.value)} maxLength={BUDGET_INPUT_MAX} inputMode="numeric" readOnly={polishing} placeholder="予算（例：10000）" aria-label="予算" />
            </label>
          )}
          <label className="lm-mini lm-mini-wide">
            <Icon as={Tag} size={14} />
            <input value={tags} onChange={(e) => setTags(e.target.value)} maxLength={TAGS_INPUT_MAX} readOnly={polishing} placeholder="タグ（例：#モニター #家電）" aria-label="タグ" />
          </label>
        </div>
        {tagList.length > 0 && (
          <div className="lm-tags">
            {tagList.map((t) => (
              <span key={t} className="lm-tag">
                #{t}
              </span>
            ))}
          </div>
        )}
        <div className="lm-composer-foot">
          <span className="lm-muted lm-small">
            {body.length}/{POST_BODY_MAX}
          </span>
          <span className="lm-ai-row">
            {mode === "want" && (
              <button type="button" className="lm-btn lm-btn-outline" onClick={polish} disabled={polishing || busy || !polishOk} title={body.trim() && !polishOk ? `${COMPOSE_TEXT_MAX}文字までの走り書きを整えます` : "走り書きを本文・予算・タグ・場所に分けます"}>
                <Icon as={Sparkles} size={16} />
                {polishing ? "整えています…" : "AI で整える"}
              </button>
            )}
            <button className="lm-btn lm-btn-primary" disabled={busy || polishing || !body.trim() || (mode === "offer" && !chosen)}>
              投稿する
            </button>
          </span>
        </div>
        <ErrorLine msg={err} />
      </form>
    </Card>
  );
}

// ================= 投稿カード =================
export function PostCard({ post, onChange, detail = false, aiNote }: { post: FeedPost; onChange: (p: FeedPost) => void; detail?: boolean; aiNote?: AiNote }) {
  const { myId, go, needLogin } = useLm();
  const [pitching, setPitching] = useState(false);
  const [shared, setShared] = useState(false);
  const mine = post.author.id === myId;

  const like = async () => {
    if (needLogin()) return;
    const want = !post.liked;
    onChange({ ...post, liked: want, like_count: Math.max(0, (post.like_count ?? 0) + (want ? 1 : -1)) });
    try {
      const got = await setPostLike(post.id, want);
      onChange({ ...post, liked: got.liked, like_count: got.like_count });
    } catch {
      onChange(post);
    }
  };
  const share = async () => {
    const url = `${location.origin}${location.pathname}#linkmatch`;
    try {
      await navigator.clipboard.writeText(`${post.body}\n${url}`);
      setShared(true);
      window.setTimeout(() => setShared(false), 2000);
    } catch {
      /* クリップボードが使えない環境では何もしない */
    }
  };

  return (
    <article className="lm-card lm-post">
      <header className="lm-post-head">
        <Avatar id={post.author.id} name={post.author.display_name} onClick={() => go({ kind: "profile", id: post.author.id })} />
        <div className="lm-post-who">
          <button className="lm-name lm-link" onClick={() => go({ kind: "profile", id: post.author.id })}>
            {post.author.display_name}
          </button>
          <div className="lm-muted lm-small">
            <When iso={post.created_at} /> · {post.kind === "want" ? "欲しいもの" : "出品の紹介"}
          </div>
        </div>
        <ViaBadge via={post.via} kind="post" />
      </header>
      <p className="lm-post-body">{post.body}</p>
      <PostMeta post={post} />
      {post.item && <ItemCardView item={post.item} actions={<ItemActions item={post.item} sellerId={post.author.id} />} />}
      <div className="lm-post-counts lm-muted lm-small">
        <span>
          <Icon as={Heart} size={14} /> {post.like_count ?? 0}
        </span>
        {post.kind === "want" && <span>営業 {post.pitch_count}件</span>}
        <span>
          <Icon as={Eye} size={14} /> {post.view_count ?? 0}
        </span>
      </div>
      <div className="lm-post-actions">
        <button className={post.liked ? "on" : ""} onClick={like} aria-pressed={!!post.liked}>
          <Icon as={Heart} size={18} />
          いいね
        </button>
        {post.kind === "want" && !mine && (
          <button
            onClick={() => {
              if (needLogin()) return;
              setPitching((v) => !v);
            }}
            disabled={post.pitched_by_me && !pitching}
          >
            <Icon as={Send} size={18} />
            {post.pitched_by_me ? "営業済み" : "営業する"}
          </button>
        )}
        {post.kind === "want" && !detail && (
          <button onClick={() => go({ kind: "post", id: post.id })}>
            <Icon as={MessageCircle} size={18} />
            営業を比べる
          </button>
        )}
        <button onClick={share}>
          <Icon as={Share2} size={18} />
          {shared ? "コピーしました" : "共有"}
        </button>
      </div>
      {aiNote && (
        <p className={aiNote.error ? "lm-error" : "lm-ai-status"} aria-live="polite">
          {aiNote.text}
        </p>
      )}
      {pitching && canPitch(post, myId) && (
        <PitchForm
          post={post}
          onDone={(pt) => {
            setPitching(false);
            onChange({ ...post, pitch_count: post.pitch_count + 1, pitched_by_me: true, pitches: [...post.pitches, pt] });
          }}
        />
      )}
      {/* 営業はメッセージで届く（全員が見えるスレッドにはしない）。投稿した本人と営業した本人にだけ一言 */}
      {!detail && post.kind === "want" && post.pitch_count > 0 && post.author.id === myId && (
        <p className="lm-pitch-note">
          <Icon as={MessageCircle} size={16} /> 営業 {post.pitch_count}件はメッセージに届いています
          <button className="lm-link" onClick={() => go({ kind: "messages" })}>
            メッセージを見る
          </button>
        </p>
      )}
      {!detail && post.kind === "want" && post.author.id !== myId && post.pitched_by_me && (
        <p className="lm-pitch-note">
          <Icon as={MessageCircle} size={16} /> あなたの営業はメッセージで届けました
        </p>
      )}
    </article>
  );
}

function PostMeta({ post }: { post: FeedPost }) {
  const tags = post.tags ?? [];
  if (!post.place && !post.budget && !tags.length) return null;
  return (
    <div className="lm-post-meta">
      {!!post.budget && (
        <span className="lm-chip">
          <Icon as={Wallet} size={14} />
          予算 {yen(post.budget)}まで
        </span>
      )}
      {post.place && (
        <span className="lm-chip">
          <Icon as={MapPin} size={14} />
          {post.place}
        </span>
      )}
      {tags.map((t) => (
        <span key={t} className="lm-tag">
          #{t}
        </span>
      ))}
    </div>
  );
}

// 商品カードの右のボタン（出品者にメッセージ）
function ItemActions({ item, sellerId }: { item: ItemCard; sellerId: string }) {
  const { myId, go, needLogin } = useLm();
  const [err, setErr] = useState("");
  if (sellerId === myId) return null;
  const message = async () => {
    if (needLogin()) return;
    try {
      const c = await startConversation(item.id);
      go({ kind: "messages", convId: c.id });
    } catch (e) {
      setErr(errText(e));
    }
  };
  return (
    <>
      <button className="lm-btn lm-btn-outline" onClick={message}>
        メッセージ
      </button>
      <ErrorLine msg={err} />
    </>
  );
}

function PitchRow({ post, pitch }: { post: FeedPost; pitch: Pitch }) {
  const { go } = useLm();
  return (
    <div className="lm-pitch">
      <div className="lm-pitch-head">
        <Avatar id={pitch.author.id} name={pitch.author.display_name} size="sm" onClick={() => go({ kind: "profile", id: pitch.author.id })} />
        <button className="lm-name lm-link" onClick={() => go({ kind: "profile", id: pitch.author.id })}>
          {pitch.author.display_name}
        </button>
        <ViaBadge via={pitch.via} kind="pitch" />
        <span className="lm-muted lm-small">
          <When iso={pitch.created_at} />
        </span>
      </div>
      <p className="lm-pitch-body">{pitch.body}</p>
      <ItemCardView
        item={pitch.item}
        note={
          <>
            {pitch.place && (
              <span className="lm-chip">
                <Icon as={MapPin} size={14} />
                {pitch.place}
              </span>
            )}
            {!!post.budget && pitch.item.price <= post.budget && <span className="lm-chip lm-chip-ok">予算内</span>}
          </>
        }
        actions={<ItemActions item={pitch.item} sellerId={pitch.author.id} />}
      />
    </div>
  );
}

// 営業の入力（自分の出品中の商品から1つ選んで、ひと言）
function PitchForm({ post, onDone }: { post: FeedPost; onDone: (p: Pitch) => void }) {
  const { myItems, go } = useLm();
  const [itemId, setItemId] = useState(myItems[0]?.id ?? "");
  const [body, setBody] = useState("");
  const [place, setPlace] = useState(post.place ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  if (!myItems.length) {
    return (
      <div className="lm-pitchform lm-muted lm-small">
        営業に使える出品中の商品がありません。
        <button className="lm-link" onClick={() => go({ kind: "mine" })}>
          出品・欲しいもの
        </button>
      </div>
    );
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      onDone(await createPitch(post.id, { item_id: itemId, body: body.trim(), place: place.trim() }));
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="lm-pitchform" onSubmit={submit}>
      <label className="lm-field">
        営業する商品
        <select value={itemId} onChange={(e) => setItemId(e.target.value)}>
          {myItems.map((it) => (
            <option key={it.id} value={it.id}>
              {it.title}（{yen(it.price)}）{post.budget && it.price > post.budget ? " ※予算超え" : ""}
            </option>
          ))}
        </select>
      </label>
      <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={PITCH_BODY_MAX} rows={2} placeholder="この商品をおすすめする理由" aria-label="営業のひと言" />
      <label className="lm-mini">
        <Icon as={MapPin} size={14} />
        <input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={PLACE_MAX} placeholder="受け渡し場所" aria-label="受け渡し場所" />
      </label>
      <div className="lm-composer-foot">
        <span className="lm-muted lm-small">
          {body.length}/{PITCH_BODY_MAX}
        </span>
        <button className="lm-btn lm-btn-primary" disabled={busy || !body.trim() || !itemId}>
          営業する
        </button>
      </div>
      <ErrorLine msg={err} />
    </form>
  );
}

// 右の列：あなたの欲しいものに合う出品
function MatchesCard() {
  const { go } = useLm();
  const [list, setList] = useState<Match[] | null>(null);
  useEffect(() => {
    getMatches().then(setList).catch(() => setList([]));
  }, []);
  return (
    <Card>
      <h3 className="lm-h3">あなたの欲しいものに合う出品</h3>
      {list === null && <p className="lm-muted lm-small">読み込み中…</p>}
      {list?.length === 0 && <p className="lm-muted lm-small">欲しいものを投稿すると、ここに合う出品が出ます。</p>}
      <ul className="lm-mini-list">
        {list?.map((m) => (
          <li key={m.id}>
            <button className="lm-mini-item" onClick={() => go({ kind: "feed", q: m.title })}>
              <span className="lm-mini-title">{m.title}</span>
              <span className="lm-price">{yen(m.price)}</span>
              {m.reason && <span className="lm-muted lm-small">{m.reason}</span>}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// 右の列：つながりのおすすめ
function SuggestCard() {
  const { go } = useLm();
  const [list, setList] = useState<ConnMember[] | null>(null);
  const [sent, setSent] = useState<Record<string, string>>({});
  useEffect(() => {
    getSuggestions().then(setList).catch(() => setList([]));
  }, []);
  if (list?.length === 0) return null;
  return (
    <Card>
      <h3 className="lm-h3">つながりのおすすめ</h3>
      <ul className="lm-people">
        {list?.map((m) => (
          <li key={m.id}>
            <Avatar id={m.id} name={m.display_name} size="sm" onClick={() => go({ kind: "profile", id: m.id })} />
            <div>
              <button className="lm-name lm-link" onClick={() => go({ kind: "profile", id: m.id })}>
                {m.display_name}
              </button>
              <div className="lm-muted lm-small">{m.reason || m.headline}</div>
            </div>
            <button
              className="lm-btn lm-btn-outline lm-btn-sm"
              disabled={!!sent[m.id]}
              onClick={() =>
                connect(m.id)
                  .then((r) => setSent((s) => ({ ...s, [m.id]: r.state })))
                  .catch(() => undefined)
              }
            >
              {sent[m.id] === "connected" ? "つながりました" : sent[m.id] ? "申請済み" : "つながる"}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function HowCard() {
  return (
    <Card className="lm-how">
      <h3 className="lm-h3">LinkMatch のしくみ</h3>
      <ol>
        <li>欲しいものを書く（Muse が代わりに書くことも）</li>
        <li>ほかの人とその Muse が、自分の出品を営業する</li>
        <li>営業を比べて「この商品に決める」。購入の確定はいつも本人</li>
      </ol>
    </Card>
  );
}

// ================= 欲しいもの詳細（営業を比べる） =================
export function PostPage({ id }: { id: string }) {
  const { myId, go, needLogin } = useLm();
  const [post, setPost] = useState<FeedPost | null>(null);
  const [all, setAll] = useState<Pitch[]>([]);
  const [sort, setSort] = useState<PitchSort>("recommended");
  const [err, setErr] = useState("");
  const [bought, setBought] = useState<ItemCard | null>(null);

  useEffect(() => {
    getPost(id)
      .then((p) => {
        setPost(p);
        setAll(p.pitches);
      })
      .catch((e) => setErr(errText(e)));
  }, [id, myId]);

  // 確認はブラウザのダイアログ（window.confirm）ではなく画面の中で出す。自動操作のブラウザや一部の環境では
  // ダイアログが出ずに「キャンセル」扱いになり、押しても何も起きなかった（2026-12-12 Muse の報告）
  const [confirming, setConfirming] = useState("");
  const [buying, setBuying] = useState(false);
  const decide = async (pt: Pitch) => {
    if (needLogin()) return;
    setBuying(true);
    setErr("");
    try {
      await buyItem(pt.item.id);
      setBought(pt.item);
      setAll((list) => list.map((x) => (x.item.id === pt.item.id ? { ...x, item: { ...x.item, status: "sold" } } : x)));
      setConfirming("");
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBuying(false);
    }
  };

  const sorted = post ? sortPitches(all, sort, post.budget ?? 0) : [];
  const prices = all.map((p) => p.item.price);

  return (
    <div className="lm-grid lm-grid-detail">
      <div className="lm-center">
        <button className="lm-back lm-link" onClick={() => go({ kind: "feed" })}>
          <Icon as={ArrowLeft} size={16} />
          フィードへ戻る
        </button>
        <ErrorLine msg={err} />
        {post && <PostCard post={{ ...post, pitches: [] }} detail onChange={(p) => setPost({ ...p, pitches: post.pitches })} />}
        {bought && <RateCard item={bought} />}
        {post && (
          <Card>
            <div className="lm-sort">
              <h2 className="lm-h3">営業コメント（{all.length}件）</h2>
              <label>
                並べ替え
                <select value={sort} onChange={(e) => setSort(e.target.value as PitchSort)}>
                  <option value="recommended">おすすめ</option>
                  <option value="price">価格の安い順</option>
                  <option value="new">新しい順</option>
                </select>
              </label>
            </div>
            {all.length === 0 && <p className="lm-muted">まだ営業はありません。</p>}
            {sorted.map((pt) => (
              <div key={pt.id} className="lm-pitch lm-pitch-big">
                <PitchRow post={post} pitch={pt} />
                {canDecide(post, pt, myId) && (
                  <div className="lm-decide">
                    {confirming === pt.id ? (
                      <div className="lm-decide-confirm" role="group" aria-label="購入の確認">
                        <p>
                          「{pt.item.title}」を {yen(pt.item.price)} で購入します。よろしいですか？
                        </p>
                        <button className="lm-btn lm-btn-primary" disabled={buying} onClick={() => decide(pt)}>
                          {buying ? "購入しています…" : "購入を確定する"}
                        </button>
                        <button className="lm-btn lm-btn-ghost" disabled={buying} onClick={() => setConfirming("")}>
                          やめる
                        </button>
                      </div>
                    ) : (
                      <button
                        className="lm-btn lm-btn-primary"
                        onClick={() => {
                          if (needLogin()) return;
                          setConfirming(pt.id);
                        }}
                      >
                        この商品に決める（購入へ）
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </Card>
        )}
      </div>
      <aside className="lm-right">
        {post && (
          <Card>
            <h3 className="lm-h3">この投稿について</h3>
            <dl className="lm-kv">
              <dt>営業</dt>
              <dd>{all.length}件</dd>
              <dt>価格帯</dt>
              <dd>{prices.length ? `${yen(Math.min(...prices))} 〜 ${yen(Math.max(...prices))}` : "—"}</dd>
              <dt>予算</dt>
              <dd>{post.budget ? `${yen(post.budget)}まで` : "指定なし"}</dd>
              <dt>受け渡し</dt>
              <dd>{post.place || "指定なし"}</dd>
              <dt>閲覧</dt>
              <dd>{post.view_count ?? 0}</dd>
            </dl>
            <p className="lm-muted lm-small">購入・支払いの確定は、いつも本人が行います。Muse は購入できません。</p>
          </Card>
        )}
      </aside>
    </div>
  );
}

// 買ったあとの評価（★1〜5 とひと言）
export function RateCard({ item }: { item: Pick<ItemCard, "id" | "title"> }) {
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [done, setDone] = useState<{ stars: number; comment: string } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    getMyRating(item.id)
      .then((r) => r.rated && setDone({ stars: r.stars, comment: r.comment }))
      .catch(() => undefined);
  }, [item.id]);
  if (done) {
    return (
      <div className="lm-rate lm-rate-done">
        <span>{item.title}</span>
        <Stars value={done.stars} size={16} />
        {done.comment && <span className="lm-muted lm-small">「{done.comment}」</span>}
      </div>
    );
  }
  return (
    <form
      className="lm-rate"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          setDone(await rateItem(item.id, stars, comment.trim()));
        } catch (e) {
          setErr(errText(e));
        }
      }}
    >
      <span>「{item.title}」の取引を評価</span>
      <Stars value={stars} onPick={setStars} />
      <input value={comment} onChange={(e) => setComment(e.target.value)} maxLength={200} placeholder="ひと言（任意）" aria-label="評価のひと言" />
      <button className="lm-btn lm-btn-primary lm-btn-sm" disabled={!stars}>
        評価する
      </button>
      <ErrorLine msg={err} />
    </form>
  );
}

// ================= 出品・欲しいもの（自分の分） =================
export function MinePage() {
  const { me, myItems, switchService } = useLm();
  const [wants, setWants] = useState<FeedPost[] | null>(null);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  useEffect(() => {
    if (!me) return;
    getFeed({ author: me.id, kind: "want", limit: 50 })
      .then(setWants)
      .catch(() => setWants([]));
    listMyPurchases()
      .then(setPurchases)
      .catch(() => setPurchases([]));
  }, [me]);
  const replace = (p: FeedPost) => setWants((prev) => prev?.map((x) => (x.id === p.id ? p : x)) ?? prev);
  return (
    <div className="lm-grid lm-grid-detail">
      <div className="lm-center">
        <Card>
          <h2 className="lm-h2">出品中（{myItems.length}）</h2>
          <p className="lm-muted lm-small">出品は箱庭フリマと共通です。新しく出品するときは箱庭フリマで。</p>
          {myItems.map((it) => (
            <ItemCardView key={it.id} item={{ id: it.id, title: it.title, price: it.price, status: it.status, photo_image_id: it.photo_image_id, figure_image_id: it.figure_image_id, has_figure: !!it.figure }} />
          ))}
          <button className="lm-btn lm-btn-outline" onClick={switchService}>
            箱庭フリマで出品する
          </button>
        </Card>
        <SentPitches />
        <h2 className="lm-h2 lm-pad">自分の欲しいもの</h2>
        {wants?.length === 0 && <p className="lm-muted lm-pad">まだありません。ホームで欲しいものを書けます。</p>}
        {wants?.map((p) => <PostCard key={p.id} post={p} onChange={replace} />)}
      </div>
      <aside className="lm-right">
        <Card>
          <h3 className="lm-h3">買った商品の評価</h3>
          {purchases.length === 0 && <p className="lm-muted lm-small">まだ購入はありません。</p>}
          {purchases.map((p) => (
            <RateCard key={p.id} item={p.item} />
          ))}
        </Card>
      </aside>
    </div>
  );
}

// 自分が送った営業：誰の・どの欲しいものに・どの商品で。押すとそのやりとり（メッセージ）を開く
function SentPitches() {
  const { me, go } = useLm();
  const [list, setList] = useState<SentPitch[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!me) return;
    getMyPitches()
      .then(setList)
      .catch((e) => {
        setErr(errText(e));
        setList([]);
      });
  }, [me]);
  return (
    <Card className="lm-sent">
      <h2 className="lm-h2">自分の営業{list ? `（${list.length}）` : ""}</h2>
      <p className="lm-muted lm-small">自分・AI 営業担当・Muse が送った営業です。相手の名前でプロフィール、「メッセージ」でそのやりとりを開きます。</p>
      {err && <ErrorLine msg={err} />}
      {!list && !err && <p className="lm-muted lm-small">読み込み中…</p>}
      {list?.length === 0 && !err && <p className="lm-muted lm-small">まだ営業していません。ホームの欲しいものに「営業する」から始められます。</p>}
      <ul className="lm-sent-list">
        {list?.map((s) => {
          const b = budgetLabel(s.pitch.item.price, s.budget);
          return (
            <li key={s.pitch.id} className="lm-sent-row">
              <div className="lm-sent-to">
                <Avatar id={s.to.id} name={s.to.display_name} size="sm" onClick={() => go({ kind: "profile", id: s.to.id })} />
                <div>
                  <button className="lm-link" onClick={() => go({ kind: "profile", id: s.to.id })}>
                    {s.to.display_name}
                  </button>
                  さんの欲しいもの
                  <div className="lm-sent-want">「{s.want}」</div>
                </div>
              </div>
              <ItemCardView
                item={s.pitch.item}
                note={
                  <>
                    <ViaBadge via={s.pitch.via} kind="pitch" />
                    {b && <span className={b.over ? "lm-chip lm-chip-sold" : "lm-chip"}>{b.text}</span>}
                    <span className="lm-muted lm-small">
                      <When iso={s.pitch.created_at} />
                    </span>
                  </>
                }
                actions={
                  <>
                    <button className="lm-btn lm-btn-outline" onClick={() => go({ kind: "post", id: s.pitch.post_id })}>
                      投稿を見る
                    </button>
                    {s.conversation_id && (
                      <button className="lm-btn" onClick={() => go({ kind: "messages", convId: s.conversation_id })}>
                        <Icon as={MessageCircle} size={16} /> メッセージ
                      </button>
                    )}
                  </>
                }
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
