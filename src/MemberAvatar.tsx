// 人のアバター（箱庭フリマと LinkMatch で共通）。
// 本人が選んだ画像があれば GET /members/{id}/avatar を出し、無ければ（404）頭文字の丸のまま。
// 画像は頭文字の上に重ねるので、読み込み中・失敗しても頭文字が見える。
import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { avatarUrl } from "./api";
import { useAuth } from "./auth";
import { initialOf } from "./pages";

export function AvatarFace({ id, name, fallback }: { id?: string; name: string; fallback?: ReactNode }) {
  const { state, avatarVer } = useAuth();
  // 自分のアバターだけは、変えた直後に読み直す（ほかの人は 60 秒のキャッシュ）
  const v = id && state.status === "ready" && state.me.id === id ? avatarVer : "";
  const src = id ? avatarUrl(id, v) : "";
  const [failed, setFailed] = useState(""); // 読めなかった URL（URL が変われば、また試す）
  return (
    <>
      {fallback ?? initialOf(name)}
      {src && failed !== src && <img className="avatar-img" src={src} alt="" loading="lazy" onError={() => setFailed(src)} />}
    </>
  );
}

// アバター画像の選択（プロフィール登録・設定で使う）。選んだ画像はその場でプレビューする。
// 画像はまだ送らない（親が「登録」「保存」のときに useAuth().changeAvatar / register に渡す）。
export function AvatarPicker({
  name,
  file,
  onFile,
  className = "avatar big",
  current,
}: {
  name: string;
  file: File | null;
  onFile: (f: File | null) => void;
  className?: string;
  current?: string; // 今のアバター（自分の ID）。新しい画像を選んでいなければこれを出す
}) {
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ""), [file]);
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    e.target.value = ""; // 同じ画像を選び直しても反応するように
    if (f) onFile(f);
  };
  return (
    <span className="avatar-picker">
      <span className={className} aria-hidden>
        {preview ? (
          <>
            {initialOf(name)}
            <img className="avatar-img" src={preview} alt="" />
          </>
        ) : (
          <AvatarFace id={current} name={name} />
        )}
      </span>
      <span className="avatar-picker-actions">
        <label className="avatar-picker-btn">
          {file || current ? "画像を変える" : "画像を選ぶ"}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} hidden />
        </label>
        {file && (
          <button type="button" className="avatar-picker-clear" onClick={() => onFile(null)}>
            選び直す
          </button>
        )}
        <small className="muted">好きな画像をアバターにできます（任意。JPEG・PNG・WebP）</small>
      </span>
    </span>
  );
}

// 自分のアバターをその場で変える（箱庭フリマのマイページ・LinkMatch の設定）。選んだらすぐ上げて保存する。
export function MyAvatarEditor({ className = "avatar huge" }: { className?: string }) {
  const { state, changeAvatar } = useAuth();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (state.status !== "ready") return null;
  const me = state.me;
  const run = async (file: File | null) => {
    setBusy(true);
    setMsg("");
    try {
      await changeAvatar(file);
      setMsg(file ? "アバターを変えました" : "頭文字のアバターに戻しました");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0] ?? null;
    e.target.value = "";
    if (f) void run(f);
  };
  return (
    <span className="avatar-picker">
      <span className={className} aria-hidden>
        <AvatarFace id={me.id} name={me.display_name} />
      </span>
      <span className="avatar-picker-actions">
        <label className={`avatar-picker-btn${busy ? " is-busy" : ""}`}>
          {busy ? "保存中…" : "アバター画像を変える"}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} disabled={busy} hidden />
        </label>
        <button type="button" className="avatar-picker-clear" onClick={() => void run(null)} disabled={busy}>
          頭文字に戻す
        </button>
        {msg && (
          <small className="muted" role="status">
            {msg}
          </small>
        )}
      </span>
    </span>
  );
}
