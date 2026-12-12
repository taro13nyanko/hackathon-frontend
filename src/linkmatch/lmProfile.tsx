import { Bot, Eye, MapPin, Pencil, Star, Users } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Icon } from "../Icon";
import { useLm } from "./LinkMatchApp";
import { PostCard } from "./lmFeed";
import {
  BIO_MAX,
  connect,
  disconnect,
  getConnections,
  getProfile,
  getSuggestions,
  HEADLINE_MAX,
  saveProfile,
  type ConnMember,
  type Connections,
  type FeedPost,
  type Profile,
} from "./lmApi";
import { Avatar, Card, ErrorLine, errText, ItemCardView, MuseOn, When } from "./lmParts";
import { connectButton, percent, ratingLabel } from "./lmView";

export function ProfilePage({ id }: { id: string }) {
  const { myId, go, needLogin } = useLm();
  const [p, setP] = useState<Profile | null>(null);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState(false);
  const mine = id === myId;

  useEffect(() => {
    getProfile(id)
      .then(setP)
      .catch((e) => setErr(errText(e)));
  }, [id, myId]);

  if (!p) return <div className="lm-pad">{err ? <ErrorLine msg={err} /> : <p className="lm-muted">読み込み中…</p>}</div>;

  const btn = connectButton(mine ? "self" : p.connection_state);
  const onConnect = async () => {
    if (needLogin()) return;
    try {
      const r = btn.action === "connect" ? await connect(id) : await disconnect(id);
      setP({ ...p, connection_state: r.state, connection_count: (p.connection_count ?? 0) + (r.state === "connected" ? 1 : p.connection_state === "connected" ? -1 : 0) });
    } catch (e) {
      setErr(errText(e));
    }
  };
  const replaceWant = (w: FeedPost) => setP({ ...p, wants: p.wants.map((x) => (x.id === w.id ? w : x)) });

  return (
    <div className="lm-grid lm-grid-detail">
      <div className="lm-center">
        <Card className="lm-profile">
          <div className="lm-cover lm-cover-big" aria-hidden />
          <div className="lm-profile-top">
            <Avatar id={p.member.id} name={p.member.display_name} size="xl" />
            <div className="lm-profile-actions">
              {mine ? (
                <button className="lm-btn lm-btn-outline" onClick={() => setEditing((v) => !v)}>
                  <Icon as={Pencil} size={16} />
                  プロフィールを編集
                </button>
              ) : (
                btn.label && (
                  <button className={btn.primary ? "lm-btn lm-btn-primary" : "lm-btn lm-btn-outline"} onClick={onConnect}>
                    {btn.label}
                  </button>
                )
              )}
            </div>
          </div>
          <h1 className="lm-h1">{p.member.display_name}</h1>
          {p.headline && <p className="lm-headline">{p.headline}</p>}
          <div className="lm-profile-sub">
            {p.muse_connected && <MuseOn />}
            <span className="lm-muted lm-small">
              <Icon as={Users} size={14} /> つながり {p.connection_count ?? 0}人
            </span>
            {mine && (
              <span className="lm-muted lm-small">
                <Icon as={Eye} size={14} /> 今週のプロフィール閲覧 {p.profile_views_week ?? 0}
              </span>
            )}
          </div>
          {p.bio && <p className="lm-bio">{p.bio}</p>}
          {mine && editing && (
            <EditProfile
              p={p}
              onSaved={(h, b) => {
                setP({ ...p, headline: h, bio: b });
                setEditing(false);
              }}
            />
          )}
          <dl className="lm-stats lm-stats-wide">
            <div>
              <dt>出品中</dt>
              <dd>{p.items.length}</dd>
            </div>
            <div>
              <dt>営業した数</dt>
              <dd>{p.pitch_count ?? 0}</dd>
            </div>
            <div>
              <dt>マッチング率</dt>
              <dd>{percent(p.match_rate)}</dd>
            </div>
            <div>
              <dt>評価</dt>
              <dd className="lm-rating">
                <Icon as={Star} size={16} />
                {ratingLabel(p.rating_avg, p.rating_count).replace("★", "")}
              </dd>
            </div>
          </dl>
          <ErrorLine msg={err} />
        </Card>

        <Card>
          <h2 className="lm-h2">出品中</h2>
          {p.items.length === 0 && <p className="lm-muted">出品中の商品はありません。</p>}
          {p.items.map((it) => (
            <ItemCardView key={it.id} item={it} />
          ))}
        </Card>

        <h2 className="lm-h2 lm-pad">欲しいもの</h2>
        {p.wants.length === 0 && <p className="lm-muted lm-pad">欲しいものの投稿はありません。</p>}
        {p.wants.map((w) => (
          <PostCard key={w.id} post={w} onChange={replaceWant} />
        ))}
      </div>

      <aside className="lm-right">
        {p.agent ? (
          <Card className="lm-muse">
            <h3 className="lm-h3">
              <Icon as={Bot} size={18} /> Muse の状態
            </h3>
            <MuseOn label="Muse 連携中" />
            <ul className="lm-checks">
              <li className={p.agent.allow_post ? "on" : ""}>欲しいものの代理投稿 {p.agent.allow_post ? "オン" : "オフ"}</li>
              <li className={p.agent.allow_pitch ? "on" : ""}>自動営業 {p.agent.allow_pitch ? `オン（1日${p.agent.daily_pitch_max}件まで）` : "オフ"}</li>
              {p.agent.places && (
                <li className="on">
                  <Icon as={MapPin} size={14} /> {p.agent.places}
                </li>
              )}
            </ul>
            {p.agent.last_used_at && (
              <p className="lm-muted lm-small">
                最後の活動 <When iso={p.agent.last_used_at} />
              </p>
            )}
            {mine && (
              <button className="lm-btn lm-btn-ghost lm-wide" onClick={() => go({ kind: "settings" })}>
                Muse の設定
              </button>
            )}
          </Card>
        ) : (
          mine && (
            <Card>
              <h3 className="lm-h3">Muse と連携していません</h3>
              <p className="lm-muted lm-small">連携すると、Muse があなたの代わりに欲しいものを投稿したり、出品を営業したりします。</p>
              <button className="lm-btn lm-btn-primary lm-wide" onClick={() => go({ kind: "settings" })}>
                Muse と連携する
              </button>
            </Card>
          )
        )}
        <Card>
          <h3 className="lm-h3">取引実績</h3>
          <dl className="lm-kv">
            <dt>売った</dt>
            <dd>{p.sold_count}件</dd>
            <dt>買った</dt>
            <dd>{p.bought_count}件</dd>
            <dt>成約した営業</dt>
            <dd>
              {p.matched_count ?? 0} / {p.pitch_count ?? 0}
            </dd>
            <dt>評価</dt>
            <dd>{ratingLabel(p.rating_avg, p.rating_count)}</dd>
          </dl>
          {!!p.recent_sold?.length && (
            <>
              <h4 className="lm-h4">最近売ったもの</h4>
              <ul className="lm-plain">
                {p.recent_sold.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </>
          )}
          {!!p.recent_bought?.length && (
            <>
              <h4 className="lm-h4">最近買ったもの</h4>
              <ul className="lm-plain">
                {p.recent_bought.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </aside>
    </div>
  );
}

function EditProfile({ p, onSaved }: { p: Profile; onSaved: (headline: string, bio: string) => void }) {
  const [headline, setHeadline] = useState(p.headline ?? "");
  const [bio, setBio] = useState(p.bio ?? "");
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const r = await saveProfile(headline.trim(), bio.trim());
      onSaved(r.headline, r.bio);
    } catch (e) {
      setErr(errText(e));
    }
  };
  return (
    <form className="lm-edit" onSubmit={submit}>
      <label className="lm-field">
        ひと言（{headline.length}/{HEADLINE_MAX}）
        <input value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={HEADLINE_MAX} placeholder="例：家電と本を出品しています" />
      </label>
      <label className="lm-field">
        自己紹介（{bio.length}/{BIO_MAX}）
        <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={BIO_MAX} rows={3} />
      </label>
      <button className="lm-btn lm-btn-primary">保存</button>
      <ErrorLine msg={err} />
    </form>
  );
}

// ================= つながり =================
export function NetworkPage() {
  const { go } = useLm();
  const [c, setC] = useState<Connections | null>(null);
  const [sugg, setSugg] = useState<ConnMember[]>([]);
  const [err, setErr] = useState("");
  const load = () => {
    getConnections()
      .then(setC)
      .catch((e) => setErr(errText(e)));
    getSuggestions()
      .then(setSugg)
      .catch(() => setSugg([]));
  };
  useEffect(load, []);

  const act = async (id: string, kind: "connect" | "disconnect") => {
    try {
      await (kind === "connect" ? connect(id) : disconnect(id));
      load();
    } catch (e) {
      setErr(errText(e));
    }
  };

  const row = (m: ConnMember, buttons: React.ReactNode) => (
    <li key={m.id}>
      <Avatar id={m.id} name={m.display_name} onClick={() => go({ kind: "profile", id: m.id })} />
      <div>
        <button className="lm-name lm-link" onClick={() => go({ kind: "profile", id: m.id })}>
          {m.display_name}
        </button>
        <div className="lm-muted lm-small">{m.reason || m.headline}</div>
        {m.since && (
          <div className="lm-muted lm-small">
            <When iso={m.since} />
          </div>
        )}
      </div>
      <div className="lm-row-actions">{buttons}</div>
    </li>
  );

  return (
    <div className="lm-grid lm-grid-detail">
      <div className="lm-center">
        <ErrorLine msg={err} />
        {!!c?.incoming.length && (
          <Card>
            <h2 className="lm-h2">届いた申請（{c.incoming.length}）</h2>
            <ul className="lm-people lm-people-big">
              {c.incoming.map((m) =>
                row(
                  m,
                  <>
                    <button className="lm-btn lm-btn-primary lm-btn-sm" onClick={() => act(m.id, "connect")}>
                      承認
                    </button>
                    <button className="lm-btn lm-btn-ghost lm-btn-sm" onClick={() => act(m.id, "disconnect")}>
                      断る
                    </button>
                  </>,
                ),
              )}
            </ul>
          </Card>
        )}
        <Card>
          <h2 className="lm-h2">つながり（{c?.connected.length ?? 0}）</h2>
          {c?.connected.length === 0 && <p className="lm-muted">まだつながりはありません。営業してくれた人や、欲しいものが近い人とつながってみましょう。</p>}
          <ul className="lm-people lm-people-big">
            {c?.connected.map((m) =>
              row(
                m,
                <button className="lm-btn lm-btn-ghost lm-btn-sm" onClick={() => window.confirm(`${m.display_name}さんとのつながりを外しますか？`) && act(m.id, "disconnect")}>
                  外す
                </button>,
              ),
            )}
          </ul>
        </Card>
        {!!c?.outgoing.length && (
          <Card>
            <h2 className="lm-h2">申請中（{c.outgoing.length}）</h2>
            <ul className="lm-people lm-people-big">
              {c.outgoing.map((m) =>
                row(
                  m,
                  <button className="lm-btn lm-btn-ghost lm-btn-sm" onClick={() => act(m.id, "disconnect")}>
                    取り消す
                  </button>,
                ),
              )}
            </ul>
          </Card>
        )}
      </div>
      <aside className="lm-right">
        <Card>
          <h3 className="lm-h3">おすすめ</h3>
          {sugg.length === 0 && <p className="lm-muted lm-small">いまはおすすめがありません。</p>}
          <ul className="lm-people">
            {sugg.map((m) =>
              row(
                m,
                <button className="lm-btn lm-btn-outline lm-btn-sm" onClick={() => act(m.id, "connect")}>
                  つながる
                </button>,
              ),
            )}
          </ul>
        </Card>
      </aside>
    </div>
  );
}
