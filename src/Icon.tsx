import type { LucideIcon } from "lucide-react";

// アイコンは lucide-react の線のアイコン1セットだけを使う（絵文字は端末で色・形が変わるので使わない）。
// 線の太さは全部 2、大きさは文字の横に置くもの 18px・下部タブ 22px にそろえる。
// 飾りなので読み上げない（aria-hidden）。アイコンだけのボタンは、ボタンの側に aria-label を付ける。
// ♥／♡（いいね）とロゴの ✦ は本人の決定（A-1）で文字のまま残す。
export const ICON_SIZE = 18;
export const TAB_ICON_SIZE = 22;
export const ICON_STROKE = 2;

export function Icon({ as: Glyph, size = ICON_SIZE, solo = false }: { as: LucideIcon; size?: number; solo?: boolean }) {
  return <Glyph size={size} strokeWidth={ICON_STROKE} aria-hidden="true" focusable="false" className={solo ? "icon solo" : "icon"} />;
}
