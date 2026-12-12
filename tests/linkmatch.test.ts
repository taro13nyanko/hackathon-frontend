// LinkMatch の表示の決まり（src/linkmatch/lmView.ts）の単体テスト。実行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { canDecide, canPitch, connectButton, maskToken, parseBudget, parseTags, percent, ratingLabel, serviceFrom, sortPitches, viaLabel, yen } from "../src/linkmatch/lmView.ts";
import type { Pitch } from "../src/linkmatch/lmApi.ts";

const pitch = (id: string, price: number, status: "on_sale" | "sold" = "on_sale"): Pitch => ({
  id,
  post_id: "p",
  body: "",
  author: { id: "a", display_name: "A" },
  item: { id: "i" + id, title: "t", price, status, photo_image_id: "", figure_image_id: "", has_figure: false },
  via: "human",
  created_at: "",
});

test("serviceFrom：URL の印が先、次に保存値、知らない値は箱庭フリマ", () => {
  assert.equal(serviceFrom(null), "garden");
  assert.equal(serviceFrom("linkmatch"), "linkmatch");
  assert.equal(serviceFrom("pitch"), "garden");
  assert.equal(serviceFrom("garden", "#linkmatch"), "linkmatch");
  assert.equal(serviceFrom("linkmatch", "#garden"), "garden");
});

test("parseTags：# を外し、区切りは空白・読点・カンマ、重複と長すぎは捨てて5個まで", () => {
  assert.deepEqual(parseTags("#モニター 家電、#モニター,駒場"), ["モニター", "家電", "駒場"]);
  assert.deepEqual(parseTags("a b c d e f g"), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(parseTags("＃全角 " + "x".repeat(21)), ["全角"]);
  assert.deepEqual(parseTags("  "), []);
});

test("parseBudget：数字・¥・カンマ・万・全角を読む。読めない・0 は 0", () => {
  assert.equal(parseBudget("10000"), 10000);
  assert.equal(parseBudget("¥9,800"), 9800);
  assert.equal(parseBudget("1万"), 10000);
  assert.equal(parseBudget("1.5万円"), 15000);
  assert.equal(parseBudget("１２０００"), 12000);
  assert.equal(parseBudget("安く"), 0);
  assert.equal(parseBudget("0"), 0);
  assert.equal(parseBudget("99999999"), 0);
});

test("sortPitches：おすすめは売り切れを後ろ、予算内を先、その中で安い順", () => {
  const list = [pitch("1", 12000), pitch("2", 3000, "sold"), pitch("3", 9000), pitch("4", 5000)];
  assert.deepEqual(sortPitches(list, "recommended", 10000).map((p) => p.id), ["4", "3", "1", "2"]);
  assert.deepEqual(sortPitches(list, "recommended", 0).map((p) => p.id), ["4", "3", "1", "2"]);
  assert.deepEqual(sortPitches(list, "price").map((p) => p.id), ["2", "4", "3", "1"]);
  assert.deepEqual(sortPitches(list, "new").map((p) => p.id), ["4", "3", "2", "1"]);
  assert.equal(list[0].id, "1", "元の配列は変えない");
});

test("canPitch / canDecide", () => {
  const want = { kind: "want" as const, author: { id: "u1", display_name: "" } };
  assert.equal(canPitch(want, "u2"), true);
  assert.equal(canPitch(want, "u1"), false);
  assert.equal(canPitch(want, ""), false);
  assert.equal(canPitch({ ...want, kind: "offer" }, "u2"), false);
  assert.equal(canDecide(want, pitch("1", 1), "u1"), true);
  assert.equal(canDecide(want, pitch("1", 1, "sold"), "u1"), false);
  assert.equal(canDecide(want, pitch("1", 1), "u2"), false);
});

test("表示の文言", () => {
  assert.equal(yen(9800), "¥9,800");
  assert.equal(percent(0.684), "68%");
  assert.equal(percent(null), "—");
  assert.equal(ratingLabel(4.85, 12), "★4.8（12件）".replace("4.8", (4.85).toFixed(1)));
  assert.equal(ratingLabel(null, 0), "まだ評価なし");
  assert.equal(viaLabel("muse", "post"), "Muse が代理で投稿");
  assert.equal(viaLabel("human", "pitch"), "本人による営業");
  assert.deepEqual(connectButton("pending_in"), { label: "承認する", action: "connect", primary: true });
  assert.equal(connectButton("self").action, "none");
  assert.equal(connectButton(undefined).label, "つながる");
  const t = "muse_" + "x".repeat(40) + "abcd";
  assert.ok(maskToken(t).startsWith("muse_") && maskToken(t).endsWith("abcd") && !maskToken(t).includes("xxxx"));
});
