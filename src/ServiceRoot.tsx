import { lazy, Suspense, useEffect, useState } from "react";
import App from "./App.tsx";
import { SERVICE_KEY, serviceFrom, type Service } from "./linkmatch/lmView";

// 箱庭フリマ（App）と LinkMatch（LinkMatchApp）を、ヘッダーのボタン1つで切り替える。
// 選んだほうは localStorage に覚え、URL の #linkmatch / #garden でも直接開ける。
const LinkMatchApp = lazy(() => import("./linkmatch/LinkMatchApp"));

function saved(): string | null {
  try {
    return localStorage.getItem(SERVICE_KEY);
  } catch {
    return null;
  }
}

export default function ServiceRoot() {
  const [service, setService] = useState<Service>(() => serviceFrom(saved(), location.hash));
  useEffect(() => {
    try {
      localStorage.setItem(SERVICE_KEY, service);
    } catch {
      /* 保存できない環境では毎回箱庭フリマから */
    }
    document.title = service === "linkmatch" ? "LinkMatch" : "フリマ";
  }, [service]);
  const toggle = () => {
    if (location.hash === "#linkmatch" || location.hash === "#garden") history.replaceState(null, "", location.pathname + location.search);
    setService((s) => (s === "linkmatch" ? "garden" : "linkmatch"));
    window.scrollTo(0, 0);
  };
  if (service === "linkmatch") {
    return (
      <Suspense fallback={<p style={{ padding: 24 }}>LinkMatch を読み込み中…</p>}>
        <LinkMatchApp onSwitch={toggle} />
      </Suspense>
    );
  }
  return <App onSwitchService={toggle} />;
}
