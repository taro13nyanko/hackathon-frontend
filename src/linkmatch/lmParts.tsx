import { Bot, Box, ImageOff, Sparkles, Star } from "lucide-react";
import type { ReactNode } from "react";
import { imageUrl } from "../api";
import { Icon } from "../Icon";
import { AvatarFace } from "../MemberAvatar";
import { relativeTime } from "../pages";
import type { ItemCard, Via } from "./lmApi";
import { viaLabel, yen } from "./lmView";

// 丸いアバター。本人が選んだ画像があればそれ、無ければ頭文字（MemberAvatar.tsx）
export function Avatar({
  id,
  name,
  size = "md",
  onClick,
}: {
  id?: string;
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  onClick?: () => void;
}) {
  const cls = `lm-avatar lm-avatar-${size}`;
  if (onClick) {
    return (
      <button className={cls} onClick={onClick} aria-label={`${name}のプロフィール`}>
        <AvatarFace id={id} name={name} />
      </button>
    );
  }
  return (
    <span className={cls} aria-hidden>
      <AvatarFace id={id} name={name} />
    </span>
  );
}

// 「AI 営業担当」（紫）／「Muse が代理で投稿」（緑）／「本人による〜」（灰）
export function ViaBadge({ via, kind }: { via: Via; kind: "post" | "pitch" }) {
  const cls = via === "ai" ? "lm-badge lm-badge-ai" : via === "muse" ? "lm-badge lm-badge-muse" : "lm-badge";
  return (
    <span className={cls}>
      {via === "ai" && <Icon as={Sparkles} size={14} />}
      {via === "muse" && <Icon as={Bot} size={14} />}
      {viaLabel(via, kind)}
    </span>
  );
}

export function MuseOn({ label = "Muse 連携中" }: { label?: string }) {
  return (
    <span className="lm-badge lm-badge-muse">
      <span className="lm-dot" aria-hidden />
      {label}
    </span>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`lm-card ${className}`}>{children}</section>;
}

export function When({ iso }: { iso: string }) {
  return <time dateTime={iso}>{relativeTime(iso, Date.now())}</time>;
}

// 商品の写真（無ければ印）
export function Thumb({ item, size = 96 }: { item: Pick<ItemCard, "photo_image_id" | "title" | "photo_ai">; size?: number }) {
  return item.photo_image_id ? (
    <span className="lm-thumb-wrap" style={{ width: size, height: size }}>
      <img className="lm-thumb" src={imageUrl(item.photo_image_id)} alt="" width={size} height={size} loading="lazy" />
      {item.photo_ai && <span className="ai-photo-badge">AI 生成</span>}
    </span>
  ) : (
    <span className="lm-thumb lm-thumb-empty" style={{ width: size, height: size }} aria-hidden>
      <Icon as={ImageOff} />
    </span>
  );
}

// 投稿・営業に付く商品カード（写真・名前・価格・状態）と、右側の操作ボタン
export function ItemCardView({ item, actions, note }: { item: ItemCard; actions?: ReactNode; note?: ReactNode }) {
  return (
    <div className="lm-item">
      <Thumb item={item} />
      <div className="lm-item-body">
        <div className="lm-item-title">{item.title}</div>
        <div className="lm-price">{yen(item.price)}</div>
        <div className="lm-item-meta">
          {item.status === "sold" ? <span className="lm-chip lm-chip-sold">売り切れ</span> : <span className="lm-chip">出品中</span>}
          {item.has_figure && (
            <span className="lm-chip">
              <Icon as={Box} size={14} />
              3D 模型あり
            </span>
          )}
          {note}
        </div>
      </div>
      {actions && <div className="lm-item-actions">{actions}</div>}
    </div>
  );
}

export function Stars({ value, onPick, size = 20 }: { value: number; onPick?: (n: number) => void; size?: number }) {
  return (
    <span className="lm-stars" role={onPick ? "radiogroup" : undefined} aria-label={onPick ? "評価" : `★${value}`}>
      {[1, 2, 3, 4, 5].map((n) =>
        onPick ? (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n}`} className={n <= value ? "on" : ""} onClick={() => onPick(n)}>
            <Star size={size} strokeWidth={2} aria-hidden fill={n <= value ? "currentColor" : "none"} />
          </button>
        ) : (
          <Star key={n} size={size} strokeWidth={2} aria-hidden className={n <= Math.round(value) ? "on" : ""} fill={n <= Math.round(value) ? "currentColor" : "none"} />
        ),
      )}
    </span>
  );
}

export function ErrorLine({ msg }: { msg: string }) {
  if (!msg) return null;
  return (
    <p className="lm-error" role="alert">
      {msg}
    </p>
  );
}

export const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
