import { ArrowLeftRight, Home, MessageCircle, PlusSquare, Search, Settings, User, Users } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, type FormEvent } from "react";
import { DISPLAY_NAME_MAX, getUnread, listMyItems, type Item, type Member } from "../api";
import { useAuth } from "../auth";
import ErrorBoundary from "../ErrorBoundary";
import { AvatarPicker } from "../MemberAvatar";
import { Icon } from "../Icon";
import { FeedPage, MinePage, PostPage } from "./lmFeed";
import { MessagesPage } from "./lmMessages";
import { Avatar, ErrorLine, errText } from "./lmParts";
import { NetworkPage, ProfilePage } from "./lmProfile";
import { SettingsPage } from "./lmSettings";
import "./linkmatch.css";

// LinkMatch：LinkedIn 風の「営業し合う」フリマ。箱庭フリマと同じログイン・同じ商品・同じメッセージを使い、
// ヘッダーのボタン1つで行き来する（src/main.tsx の ServiceRoot）。

export type LmView =
  | { kind: "feed"; q?: string }
  | { kind: "post"; id: string }
  | { kind: "profile"; id: string }
  | { kind: "network" }
  | { kind: "mine" }
  | { kind: "messages"; convId?: string }
  | { kind: "settings" };

type Lm = {
  me: Member | null;
  myId: string;
  go: (v: LmView) => void;
  // ログインしていなければログインを始めて false（呼んだ側は何もしない）
  needLogin: () => boolean;
  // 営業・出品の紹介に使える自分の商品（出品中・公開中）
  myItems: Item[];
  reloadMyItems: () => void;
  switchService: () => void;
  unread: number;
  setUnread: (n: number) => void;
};

const LmContext = createContext<Lm | null>(null);
export function useLm(): Lm {
  const v = useContext(LmContext);
  if (!v) throw new Error("LinkMatchApp の中で使うこと");
  return v;
}

const UNREAD_POLL_MS = 30_000;

export default function LinkMatchApp({ onSwitch }: { onSwitch: () => void }) {
  const { state, error: authError, login, logout } = useAuth();
  const me = state.status === "ready" ? state.me : null;
  const myId = me?.id ?? "";
  const [view, setView] = useState<LmView>({ kind: "feed" });
  const [query, setQuery] = useState("");
  const [myItems, setMyItems] = useState<Item[]>([]);
  const [unreadFor, setUnreadFor] = useState({ user: "", n: 0 });
  const unread = myId && unreadFor.user === myId ? unreadFor.n : 0;

  const go = useCallback((v: LmView) => {
    setView(v);
    window.scrollTo(0, 0);
  }, []);

  const reloadMyItems = useCallback(() => {
    if (!myId) {
      setMyItems([]);
      return;
    }
    listMyItems()
      .then((items) => setMyItems(items.filter((it) => it.status === "on_sale" && it.moderation_status !== "hidden")))
      .catch(() => setMyItems([]));
  }, [myId]);
  useEffect(reloadMyItems, [reloadMyItems]);

  useEffect(() => {
    if (!myId || view.kind === "messages") return;
    let alive = true;
    const load = () =>
      getUnread()
        .then((n) => alive && setUnreadFor({ user: myId, n }))
        .catch(() => undefined);
    load();
    const t = window.setInterval(load, UNREAD_POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [myId, view.kind]);

  const needLogin = () => {
    if (me) return false;
    void login();
    return true;
  };

  const ctx: Lm = {
    me,
    myId,
    go,
    needLogin,
    myItems,
    reloadMyItems,
    switchService: onSwitch,
    unread,
    setUnread: (n) => setUnreadFor({ user: myId, n }),
  };

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    go({ kind: "feed", q: query.trim() });
  };

  const nav: { kind: LmView["kind"]; label: string; icon: typeof Home; to: () => LmView; login?: boolean }[] = [
    { kind: "feed", label: "ホーム", icon: Home, to: () => ({ kind: "feed" }) },
    { kind: "network", label: "つながり", icon: Users, to: () => ({ kind: "network" }), login: true },
    { kind: "mine", label: "出品・欲しいもの", icon: PlusSquare, to: () => ({ kind: "mine" }), login: true },
    { kind: "messages", label: "メッセージ", icon: MessageCircle, to: () => ({ kind: "messages" }), login: true },
    { kind: "settings", label: "設定", icon: Settings, to: () => ({ kind: "settings" }), login: true },
  ];
  const navTo = (n: (typeof nav)[number]) => {
    if (n.login && needLogin()) return;
    go(n.to());
  };

  return (
    <LmContext.Provider value={ctx}>
      <div className="lm">
        <header className="lm-header">
          <div className="lm-header-inner">
            <button className="lm-logo" onClick={() => go({ kind: "feed" })} aria-label="LinkMatch ホーム">
              <span className="lm-logo-mark" aria-hidden>
                <Icon as={ArrowLeftRight} size={18} />
              </span>
              <span className="lm-logo-text">LinkMatch</span>
            </button>
            <form className="lm-search" role="search" onSubmit={onSearch}>
              <Icon as={Search} size={16} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="欲しいもの、出品、タグを検索…" aria-label="フィードを検索" />
            </form>
            <nav className="lm-nav" aria-label="LinkMatch のメニュー">
              {nav.map((n) => (
                <button key={n.kind} className={view.kind === n.kind ? "lm-nav-item active" : "lm-nav-item"} onClick={() => navTo(n)} aria-current={view.kind === n.kind ? "page" : undefined}>
                  <span className="lm-nav-icon">
                    <Icon as={n.icon} size={22} />
                    {n.kind === "messages" && unread > 0 && <span className="lm-count">{unread > 99 ? "99+" : unread}</span>}
                  </span>
                  <span className="lm-nav-label">{n.label}</span>
                </button>
              ))}
            </nav>
            <button className="lm-switch" onClick={onSwitch} title="箱庭フリマへ切り替え">
              <Icon as={ArrowLeftRight} size={16} />
              <span className="lm-switch-label">箱庭フリマへ切り替え</span>
              <span className="lm-switch-short">箱庭フリマ</span>
            </button>
            {me ? (
              <div className="lm-me">
                <Avatar id={me.id} name={me.display_name} size="sm" onClick={() => go({ kind: "profile", id: me.id })} />
                <button className="lm-link lm-logout" onClick={() => void logout()}>
                  ログアウト
                </button>
              </div>
            ) : (
              state.status !== "loading" && (
                <button className="lm-btn lm-btn-primary" onClick={() => void login()}>
                  ログイン
                </button>
              )
            )}
          </div>
        </header>

        <main className="lm-main">
          <ErrorLine msg={authError} />
          {state.status === "needsProfile" ? (
            <RegisterCard />
          ) : (
            // 1つの画面で表示に失敗しても、メニューは残して他の画面へ移れるようにする（画面を移ると作り直す）
            <ErrorBoundary key={JSON.stringify(view)} fallback={<PageFailed />}>
              <Page view={view} />
            </ErrorBoundary>
          )}
        </main>

        <nav className="lm-tabbar" aria-label="LinkMatch のメニュー（スマホ）">
          {[nav[0], { ...nav[2], label: "投稿" }, nav[3], nav[1]].map((n) => (
            <button key={n.kind} className={view.kind === n.kind ? "active" : ""} onClick={() => navTo(n)}>
              <span className="lm-nav-icon">
                <Icon as={n.icon} size={22} />
                {n.kind === "messages" && unread > 0 && <span className="lm-count">{unread > 99 ? "99+" : unread}</span>}
              </span>
              {n.label}
            </button>
          ))}
          <button
            className={view.kind === "profile" && view.id === myId ? "active" : ""}
            onClick={() => {
              if (needLogin() || !me) return;
              go({ kind: "profile", id: me.id });
            }}
          >
            <span className="lm-nav-icon">
              <Icon as={User} size={22} />
            </span>
            プロフィール
          </button>
        </nav>
      </div>
    </LmContext.Provider>
  );
}

function PageFailed() {
  return (
    <section className="lm-card" role="alert">
      <p>この画面を表示できませんでした。上のメニューからほかの画面へ移るか、ページを再読み込みしてください。</p>
    </section>
  );
}

function Page({ view }: { view: LmView }) {
  switch (view.kind) {
    case "feed":
      return <FeedPage q={view.q ?? ""} />;
    case "post":
      return <PostPage id={view.id} />;
    case "profile":
      return <ProfilePage id={view.id} />;
    case "network":
      return <NetworkPage />;
    case "mine":
      return <MinePage />;
    case "messages":
      return <MessagesPage convId={view.convId} />;
    case "settings":
      return <SettingsPage />;
  }
}

// Google でログインしたが表示名がまだのとき（箱庭フリマと同じ登録）
function RegisterCard() {
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await register(name.trim(), avatarFile);
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="lm-card lm-register">
      <h1>LinkMatch へようこそ</h1>
      <p className="lm-muted">表示名を決めてください（箱庭フリマと共通です）。</p>
      <form onSubmit={submit}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={DISPLAY_NAME_MAX} placeholder="表示名" aria-label="表示名" required />
        <AvatarPicker name={name} file={avatarFile} onFile={setAvatarFile} className="lm-avatar lm-avatar-lg" />
        <button className="lm-btn lm-btn-primary" disabled={busy || !name.trim()}>
          はじめる
        </button>
      </form>
      <ErrorLine msg={err} />
    </section>
  );
}
