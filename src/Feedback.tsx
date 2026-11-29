import { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { splitHttpStatus } from "./apiErrors";
import { Icon } from "./Icon";

// ---- エラー・完了の文（読み上げソフトにも伝わるように role を付ける） ----
// 画面には「(HTTP 500)」の番号を出さず、番号は console.error にだけ出す（apiErrors.ts の splitHttpStatus）。

function useUserText(message: string): string {
  const { text, status } = splitHttpStatus(message);
  useEffect(() => {
    if (status !== null) console.error(`[API] ${text} (HTTP ${status})`);
  }, [text, status]);
  return text;
}

// エラーの1行（入力の誤り・送信の失敗など、やり直しのボタンが要らないもの）
export function ErrText({ msg }: { msg: string }) {
  const text = useUserText(msg);
  return (
    <p className="err" role="alert">
      {text}
    </p>
  );
}

// 完了の1行
export function OkText({ msg }: { msg: string }) {
  return (
    <p className="ok" role="status">
      {msg}
    </p>
  );
}

// 読み込みの失敗：文＋「もう一度読み込む」。onRetry はそれぞれの画面の読み込み関数。
// 同じ失敗を1画面で何度も読み上げないよう、2つ目からは alert={false} にする（マイページの各区分など）
export function LoadError({ msg, onRetry, alert = true }: { msg: string; onRetry: () => void; alert?: boolean }) {
  const text = useUserText(msg);
  return (
    <div className="load-error">
      <p className="err" role={alert ? "alert" : undefined}>
        {text}
      </p>
      <button type="button" className="ghost small" onClick={onRetry}>
        <Icon as={RefreshCw} />
        もう一度読み込む
      </button>
    </div>
  );
}
