import { ArrowLeft, Bot, RefreshCw, Send, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { listConversations, listMessages, markRead, MESSAGE_MAX, sendMessage, type Conversation, type Message } from "../api";
import { Icon } from "../Icon";
import { previewText } from "../pages";
import { useLm } from "./LinkMatchApp";
import { discardDraft, generateDraft, getDrafts, getPitchPicks, sendDraft, type Draft, type PitchPicks } from "./lmApi";
import { Avatar, Card, ErrorLine, errText, Thumb, When } from "./lmParts";
import { yen } from "./lmView";

const POLL_MS = 5000;

export function MessagesPage({ convId }: { convId?: string }) {
  const { myId, go, setUnread } = useLm();
  const [convs, setConvs] = useState<Conversation[] | null>(null);
  const [err, setErr] = useState("");
  const loadConvs = useCallback(() => {
    listConversations()
      .then((c) => {
        setConvs(c);
        setUnread(c.reduce((n, x) => n + (x.unread_count ?? 0), 0));
      })
      .catch((e) => setErr(errText(e)));
    // setUnread は描画ごとに作り直されるので依存に入れない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(loadConvs, [loadConvs]);
  const current = convs?.find((c) => c.id === convId) ?? null;

  return (
    <div className={convId ? "lm-dm lm-dm-open" : "lm-dm"}>
      <Card className="lm-dm-list">
        <h1 className="lm-h3">メッセージ</h1>
        <ErrorLine msg={err} />
        {!convId && <PitchPicksBox />}
        {convs?.length === 0 && <p className="lm-muted lm-small">まだやりとりはありません。営業や出品の「メッセージ」から始められます。</p>}
        <ul>
          {convs?.map((c) => (
            <li key={c.id}>
              <button className={c.id === convId ? "active" : ""} onClick={() => go({ kind: "messages", convId: c.id })}>
                <Avatar id={c.partner.id} name={c.partner.display_name} size="sm" />
                <span className="lm-dm-who">
                  <span className="lm-name">{c.partner.display_name}</span>
                  <span className="lm-muted lm-small">{c.item.title}</span>
                  <span className="lm-muted lm-small lm-ellipsis">{previewText(c.last_message, myId)}</span>
                </span>
                {!!c.unread_count && <span className="lm-count">{c.unread_count}</span>}
              </button>
            </li>
          ))}
        </ul>
      </Card>
      {current ? <Chat key={current.id} conv={current} onRead={loadConvs} /> : convId && convs ? <Card>このやりとりは見つかりませんでした。</Card> : <Card className="lm-dm-empty lm-muted">左からやりとりを選んでください。</Card>}
    </div>
  );
}

// AI のおすすめ営業：届いた営業をAIが読み比べ、質が高そうなものを上に出す（押すとそのやりとりを開く）
function PitchPicksBox() {
  const { go } = useLm();
  const [res, setRes] = useState<PitchPicks | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    getPitchPicks()
      .then(setRes)
      .catch((e) => setErr(errText(e)));
  }, []);
  if (err) return <ErrorLine msg={err} />;
  if (!res) return <p className="lm-muted lm-small">AI が届いた営業を読み比べています…</p>;
  if (res.picks.length === 0) return null;
  return (
    <section className="lm-pitch-picks" aria-label="AI のおすすめ営業">
      <h2 className="lm-pitch-picks-title">
        <Icon as={Sparkles} size={16} /> {res.by_ai ? "AI のおすすめ営業" : "おすすめの営業"}
      </h2>
      <ol>
        {res.picks.map((p) => (
          <li key={p.pitch.id}>
            <button disabled={!p.conversation_id} onClick={() => go({ kind: "messages", convId: p.conversation_id })}>
              <span className="lm-name">
                {p.pitch.item.title} <span className="lm-muted">{yen(p.pitch.item.price)}</span>
              </span>
              <span className="lm-small">{p.reason}</span>
              <span className="lm-muted lm-small lm-ellipsis">
                {p.pitch.author.display_name}さん →「{p.want}」
              </span>
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Chat({ conv, onRead }: { conv: Conversation; onRead: () => void }) {
  const { myId, go } = useLm();
  const [msgs, setMsgs] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [gen, setGen] = useState(false);
  const [err, setErr] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const lastId = msgs.length ? msgs[msgs.length - 1].id : "";

  const loadDrafts = useCallback(() => {
    getDrafts(conv.id)
      .then(setDrafts)
      .catch(() => setDrafts([]));
  }, [conv.id]);

  useEffect(() => {
    let alive = true;
    listMessages(conv.id)
      .then((m) => {
        if (!alive) return;
        setMsgs(m);
        if (m.length) markRead(conv.id, m[m.length - 1].id).then(onRead, () => undefined);
      })
      .catch((e) => setErr(errText(e)));
    loadDrafts();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv.id]);

  useEffect(() => {
    const t = window.setInterval(() => {
      listMessages(conv.id, lastId)
        .then((m) => {
          if (!m.length) return;
          setMsgs((prev) => [...prev, ...m.filter((x) => !prev.some((p) => p.id === x.id))]);
          markRead(conv.id, m[m.length - 1].id).then(onRead, () => undefined);
          loadDrafts();
        })
        .catch(() => undefined);
    }, POLL_MS);
    return () => window.clearInterval(t);
  }, [conv.id, lastId, loadDrafts, onRead]);

  // 波かっこ必須：新しい Chrome の scrollIntoView は Promise を返すので、矢印関数でそのまま返すと
  // React が後片付けの関数として呼んで「destroy is not a function」で画面ごと落ちる（2026-12-12 Muse の報告）
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [msgs.length]);

  const push = (m: Message) => setMsgs((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      push(await sendMessage(conv.id, text.trim()));
      setText("");
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const sendThis = async (d: Draft, body?: string) => {
    setErr("");
    try {
      push(await sendDraft(conv.id, d.id, body));
      setDrafts((list) => list.filter((x) => x.id !== d.id));
    } catch (e) {
      setErr(errText(e));
    }
  };
  const drop = async (d: Draft) => {
    setDrafts((list) => list.filter((x) => x.id !== d.id));
    await discardDraft(conv.id, d.id).catch(() => loadDrafts());
  };
  const another = async () => {
    setGen(true);
    setErr("");
    try {
      const d = await generateDraft(conv.id);
      setDrafts((list) => [d, ...list.filter((x) => x.id !== d.id)]);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setGen(false);
    }
  };

  return (
    <section className="lm-card lm-chat">
      <header className="lm-chat-head">
        <button className="lm-link lm-chat-back" onClick={() => go({ kind: "messages" })} aria-label="一覧へ戻る">
          <Icon as={ArrowLeft} />
        </button>
        <Avatar id={conv.partner.id} name={conv.partner.display_name} onClick={() => go({ kind: "profile", id: conv.partner.id })} />
        <div>
          <div className="lm-name">{conv.partner.display_name}</div>
          <div className="lm-muted lm-small">{conv.item.seller?.id === myId ? "あなたの出品について" : "相手の出品について"}</div>
        </div>
      </header>
      <div className="lm-chat-item">
        <Thumb item={conv.item} size={56} />
        <div>
          <div className="lm-item-title">{conv.item.title}</div>
          <div className="lm-price">{yen(conv.item.price)}</div>
        </div>
        <span className={conv.item.status === "sold" ? "lm-chip lm-chip-sold" : "lm-chip"}>{conv.item.status === "sold" ? "売り切れ" : "出品中"}</span>
      </div>
      <div className="lm-chat-body">
        {msgs.length === 0 && <p className="lm-muted lm-small lm-center-text">メッセージはまだありません。</p>}
        {msgs.map((m) => (
          <div key={m.id} className={m.sender_id === myId ? "lm-bubble mine" : "lm-bubble"}>
            <p>{m.body}</p>
            <span className="lm-muted lm-small">
              <When iso={m.created_at} />
            </span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <div className="lm-drafts">
        <div className="lm-drafts-head">
          <span>
            <Icon as={Bot} size={16} /> Muse の返信案
          </span>
          <button className="lm-btn lm-btn-ghost lm-btn-sm" onClick={another} disabled={gen}>
            <Icon as={gen ? RefreshCw : Sparkles} size={14} />
            {gen ? "作成中…" : "別案を生成"}
          </button>
        </div>
        {drafts.length === 0 && <p className="lm-muted lm-small">返信案はまだありません。「別案を生成」で作れます。</p>}
        {drafts.map((d) => (
          <div key={d.id} className="lm-draft">
            <p>{d.body}</p>
            <div className="lm-row-actions">
              <span className="lm-muted lm-small">{d.via === "muse" ? "Muse が作成" : "AI が作成"}</span>
              <button className="lm-btn lm-btn-ghost lm-btn-sm" onClick={() => setText(d.body)}>
                編集して使う
              </button>
              <button className="lm-btn lm-btn-primary lm-btn-sm" onClick={() => sendThis(d)}>
                この内容で送信
              </button>
              <button className="lm-icon-btn" onClick={() => drop(d)} aria-label="この返信案を消す">
                <Icon as={X} size={16} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <form className="lm-chat-form" onSubmit={submit}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={MESSAGE_MAX} rows={2} placeholder="メッセージを入力" aria-label="メッセージ" />
        <button className="lm-btn lm-btn-primary" disabled={busy || !text.trim()} aria-label="送信">
          <Icon as={Send} size={16} />
        </button>
      </form>
      <ErrorLine msg={err} />
    </section>
  );
}
