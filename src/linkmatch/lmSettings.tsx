import { Bot, Copy, KeyRound, ShieldCheck, Sparkles, Unplug } from "lucide-react";
import { useEffect, useState } from "react";
import { useLm } from "./LinkMatchApp";
import { Icon } from "../Icon";
import {
  API_BASE,
  aiPitchRun,
  getPost,
  type Pitch,
  getAgentLog,
  getAgentSettings,
  getToken,
  issueToken,
  revokeToken,
  saveAgentSettings,
  type AgentLog,
  type AgentSettings,
  type TokenStatus,
} from "./lmApi";
import { MyAvatarEditor } from "../MemberAvatar";
import { Card, ErrorLine, errText, MuseOn, When } from "./lmParts";
import { actorLabel, aiRunLine, maskToken, yen } from "./lmView";

const ACTION_LABEL: Record<AgentLog["action"], string> = { post: "投稿", pitch: "営業", draft: "返信の下書き" };

// 保存の確認を出すカード（上の AI 営業担当／下の Muse にまかせること）
type SaveSection = "ai" | "muse";

export function SettingsPage() {
  const { go } = useLm();
  const [status, setStatus] = useState<TokenStatus | null>(null);
  const [fresh, setFresh] = useState("");
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const [settings, setSettings] = useState<AgentSettings | null>(null);
  // どのカードの変更を保存したか（確認の表示をそのカードに出す）
  const [saved, setSaved] = useState<{ where: SaveSection; text: string } | null>(null);
  const [log, setLog] = useState<AgentLog[]>([]);
  const [err, setErr] = useState("");
  const [running, setRunning] = useState(false);
  const [ran, setRan] = useState<{ line: string; pitches: Pitch[]; wants: Record<string, string> } | null>(null);
  const [runErr, setRunErr] = useState("");

  useEffect(() => {
    getToken()
      .then(setStatus)
      .catch((e) => setErr(errText(e)));
    getAgentSettings()
      .then(setSettings)
      .catch(() => setSettings(null));
    getAgentLog()
      .then(setLog)
      .catch(() => setLog([]));
  }, []);

  const issue = async () => {
    if (status?.connected && !window.confirm("今のトークンは使えなくなります。Muse に新しいトークンを渡し直してください。再発行しますか？")) return;
    try {
      const t = await issueToken();
      setFresh(t.token);
      setShown(false);
      setStatus({ connected: true, created_at: t.created_at, last_used_at: null });
    } catch (e) {
      setErr(errText(e));
    }
  };
  const revoke = async () => {
    if (!window.confirm("Muse との連携を解除します。Muse はもう投稿・営業できなくなります。")) return;
    try {
      setStatus(await revokeToken());
      setFresh("");
    } catch (e) {
      setErr(errText(e));
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(fresh);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setShown(true);
    }
  };
  // 今すぐ AI 営業担当に、自分の出品を合う欲しいものへ営業させる
  const runAi = async () => {
    setRunning(true);
    setRunErr("");
    try {
      const pitches = await aiPitchRun();
      const wants: Record<string, string> = {};
      await Promise.all(
        [...new Set(pitches.map((p) => p.post_id))].map((id) =>
          getPost(id)
            .then((post) => {
              wants[id] = post.body;
            })
            .catch(() => undefined),
        ),
      );
      setRan({ line: aiRunLine(pitches.length), pitches, wants });
      getAgentLog()
        .then(setLog)
        .catch(() => undefined);
    } catch (e) {
      setRunErr(errText(e));
    } finally {
      setRunning(false);
    }
  };
  const update = async (patch: Partial<AgentSettings>, where: SaveSection = "muse") => {
    if (!settings) return;
    const next = { ...settings, ...patch };
    setSettings(next);
    try {
      setSettings(await saveAgentSettings(next));
      setSaved({ where, text: "保存しました" });
      window.setTimeout(() => setSaved((cur) => (cur?.where === where ? null : cur)), 1500);
    } catch (e) {
      setSettings(settings);
      setErr(errText(e));
    }
  };

  return (
    <div className="lm-grid lm-grid-detail">
      <div className="lm-center">
        <Card>
          <div className="lm-sort">
            <h1 className="lm-h2">
              <Icon as={Sparkles} size={20} /> AI 営業担当（LinkMatch に組み込み）
            </h1>
            <span className="lm-muted lm-small" aria-live="polite">
              {saved?.where === "ai" ? saved.text : ""}
            </span>
          </div>
          <p className="lm-muted">AI が合う欲しいものを見つけて、あなたの出品を営業します。購入とメッセージの送信はいつも本人です。</p>
          {settings && <Toggle label="AI 営業担当に自動で営業させる" checked={settings.ai_auto_pitch} onChange={(v) => update({ ai_auto_pitch: v }, "ai")} />}
          <p className="lm-muted lm-small">1日の上限・受け渡し場所・予算を超えてよい幅は、下の「Muse にまかせること」と同じ設定を使います。</p>
          <div className="lm-row-actions">
            <button className="lm-btn lm-btn-primary" onClick={runAi} disabled={running || !settings?.ai_auto_pitch} title={settings?.ai_auto_pitch ? undefined : "オンにすると使えます"}>
              <Icon as={Sparkles} size={16} />
              {running ? "営業先を探しています…" : "今すぐ AI に営業させる"}
            </button>
          </div>
          {/* 読み上げ用の領域は常に置き、中身だけ変える（領域と同時に出た文は読まれないため） */}
          <div aria-live="polite">
            {ran && (
              <>
                <p className="lm-ai-status">{ran.line}</p>
                {ran.pitches.length > 0 && (
                  <ul className="lm-ai-results">
                    {ran.pitches.map((pt) => (
                      <li key={pt.id}>
                        {pt.item.title}（{yen(pt.item.price)}）→{" "}
                        <button className="lm-link" onClick={() => go({ kind: "post", id: pt.post_id })}>
                          {ran.wants[pt.post_id] ? `「${ran.wants[pt.post_id].slice(0, 40)}${ran.wants[pt.post_id].length > 40 ? "…" : ""}」` : "欲しいもの"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
          <ErrorLine msg={runErr} />
        </Card>

        <Card>
          <h2 className="lm-h2">アバター</h2>
          <MyAvatarEditor className="lm-avatar lm-avatar-lg" />
        </Card>

        <Card>
          <h2 className="lm-h2">
            <Icon as={Bot} size={20} /> 外部エージェント（Muse）連携
          </h2>
          <p className="lm-muted">Muse（あなたのパーソナル AI）に下のトークンを渡すと、Muse があなたの代わりに欲しいものを投稿したり、出品を営業したりします。</p>
          <div className="lm-token">
            <div className="lm-token-status">
              {status?.connected ? <MuseOn /> : <span className="lm-badge">未連携</span>}
              {status?.created_at && (
                <span className="lm-muted lm-small">
                  発行 <When iso={status.created_at} />
                </span>
              )}
              <span className="lm-muted lm-small">最後の利用 {status?.last_used_at ? <When iso={status.last_used_at} /> : "まだ使われていません"}</span>
            </div>
            {fresh && (
              <div className="lm-token-box">
                <code>{shown ? fresh : maskToken(fresh)}</code>
                <button className="lm-btn lm-btn-ghost lm-btn-sm" onClick={() => setShown((v) => !v)}>
                  {shown ? "隠す" : "表示"}
                </button>
                <button className="lm-btn lm-btn-outline lm-btn-sm" onClick={copy}>
                  <Icon as={Copy} size={14} />
                  {copied ? "コピーしました" : "コピー"}
                </button>
                <p className="lm-muted lm-small lm-wide">このトークンはこの画面でしか表示されません。Muse に渡したら閉じてください。</p>
              </div>
            )}
            <div className="lm-row-actions">
              <button className="lm-btn lm-btn-primary" onClick={issue}>
                <Icon as={KeyRound} size={16} />
                {status?.connected ? "トークンを再発行" : "トークンを発行して連携"}
              </button>
              {status?.connected && (
                <button className="lm-btn lm-btn-danger" onClick={revoke}>
                  <Icon as={Unplug} size={16} />
                  連携を解除
                </button>
              )}
            </div>
            <details className="lm-details">
              <summary>Muse に伝えること</summary>
              <p className="lm-small">
                API：<code>{API_BASE}</code>　ヘッダー：<code>Authorization: Bearer &lt;トークン&gt;</code>
                <br />
                まず <code>GET /agent/context</code> で自分の出品・欲しいもの・ほかの人の欲しいもの・設定・ルールを読み、<code>POST /agent/posts</code>（欲しいもの）、
                <code>POST /agent/posts/&#123;id&#125;/pitches</code>（営業）、<code>POST /agent/conversations/&#123;id&#125;/drafts</code>（返信の下書き）を使います。
              </p>
            </details>
          </div>
          <ErrorLine msg={err} />
        </Card>

        {settings && (
          <Card>
            <div className="lm-sort">
              <h2 className="lm-h2">Muse にまかせること</h2>
              <span className="lm-muted lm-small" aria-live="polite">
                {saved?.where === "muse" ? saved.text : ""}
              </span>
            </div>
            <Toggle label="欲しいものを代わりに投稿する" checked={settings.allow_post} onChange={(v) => update({ allow_post: v })} />
            <Toggle label="自分の出品を、合いそうな人に営業する" checked={settings.allow_pitch} onChange={(v) => update({ allow_pitch: v })} />
            <Toggle label="メッセージの返信の下書きを作る（送るのは本人）" checked={settings.allow_draft} onChange={(v) => update({ allow_draft: v })} />
            <label className="lm-field">
              1日に営業する上限：{settings.daily_pitch_max}件
              <input type="range" min={1} max={15} value={settings.daily_pitch_max} onChange={(e) => setSettings({ ...settings, daily_pitch_max: Number(e.target.value) })} onPointerUp={() => update({})} onKeyUp={() => update({})} />
            </label>
            <label className="lm-field">
              受け渡しできる場所（Muse はこの中から選びます）
              <input value={settings.places} maxLength={200} onChange={(e) => setSettings({ ...settings, places: e.target.value })} onBlur={() => update({})} placeholder="例：駒場キャンパス、本郷キャンパス" />
            </label>
            <label className="lm-field">
              相手の予算を超えてよい幅：{settings.price_margin_pct}%
              <input type="range" min={0} max={50} step={5} value={settings.price_margin_pct} onChange={(e) => setSettings({ ...settings, price_margin_pct: Number(e.target.value) })} onPointerUp={() => update({})} onKeyUp={() => update({})} />
            </label>
            <label className="lm-field">
              営業する商品の状態
              <select value={settings.min_condition} onChange={(e) => update({ min_condition: e.target.value as AgentSettings["min_condition"] })}>
                <option value="any">指定しない</option>
                <option value="good">目立った傷や汚れなし以上</option>
                <option value="like_new">新品・未使用に近いものだけ</option>
              </select>
            </label>
            <p className="lm-note">
              <Icon as={ShieldCheck} size={16} />
              購入・支払いの確定と、メッセージの送信は必ず本人が行います。Muse にはできません。
            </p>
          </Card>
        )}
      </div>
      <aside className="lm-right">
        <Card>
          <h3 className="lm-h3">行動ログ（AI 営業担当・Muse）</h3>
          {log.length === 0 && <p className="lm-muted lm-small">まだ AI 営業担当・Muse の行動はありません。</p>}
          <ol className="lm-log">
            {log.map((l) => (
              <li key={l.id}>
                <span className="lm-log-who">
                  <span className={`lm-log-kind lm-log-${l.action}`}>{ACTION_LABEL[l.action] ?? l.action}</span>
                  <span className={l.actor === "ai" ? "lm-log-actor lm-log-actor-ai" : "lm-log-actor"}>{actorLabel(l.actor)}</span>
                </span>
                <span>{l.summary}</span>
                <span className="lm-muted lm-small">
                  <When iso={l.created_at} />
                </span>
              </li>
            ))}
          </ol>
        </Card>
      </aside>
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="lm-toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="lm-toggle-track" aria-hidden />
    </label>
  );
}
