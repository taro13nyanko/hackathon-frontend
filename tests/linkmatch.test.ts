// LinkMatch の表示の決まり（src/linkmatch/lmView.ts）の単体テスト。実行：npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { BUDGET_INPUT_MAX, TAGS_INPUT_MAX, prohibitedReason, actorLabel, aiBannerKey, budgetLabel, aiMatchLine, aiRunLine, applyComposed, canDecide, canPolish, canPitch, connectButton, maskToken, mergePitches, parseBudget, parseTags, percent, ratingLabel, serviceFrom, showAiBanner, sortPitches, viaLabel, yen } from "../src/linkmatch/lmView.ts";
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

test("viaLabel：AI 営業担当", () => {
  assert.equal(viaLabel("ai", "pitch"), "AI 営業担当が営業");
  assert.equal(viaLabel("ai", "post"), "AI 営業担当");
  assert.equal(viaLabel("human", "post"), "本人による投稿");
});

test("mergePitches：重複（同じ id・同じ商品）を足さず、id 順に並べ、件数を足した分だけ増やす", () => {
  const post = { pitch_count: 5, pitches: [pitch("3", 100), pitch("1", 100)] };
  const ai = { ...pitch("2", 200), via: "ai" as const };
  const sameItem = { ...pitch("9", 300), item: { ...pitch("3", 1).item } };
  const got = mergePitches(post, [ai, pitch("1", 100), sameItem, ai]);
  assert.deepEqual(got.pitches.map((p) => p.id), ["1", "2", "3"]);
  assert.equal(got.pitch_count, 6);
  assert.equal(post.pitches.length, 2, "元の投稿は変えない");
  assert.equal(mergePitches(post, []), post, "足すものが無ければ同じもの");
});

test("AI の結果の1行・バナー・ログの誰が", () => {
  assert.equal(aiMatchLine(2), "AI 営業担当から 2 件の営業が届きました");
  assert.equal(aiMatchLine(0), "いまは合う出品が見つかりませんでした");
  assert.ok(aiRunLine(3).includes("3"));
  assert.equal(showAiBanner({ ai_auto_pitch: false, updated_at: null }, false), true);
  assert.equal(showAiBanner({ ai_auto_pitch: false, updated_at: null }, true), false);
  assert.equal(showAiBanner({ ai_auto_pitch: true, updated_at: null }, false), false);
  assert.equal(showAiBanner({ ai_auto_pitch: false, updated_at: "2026-12-12T00:00:00Z" }, false), false);
  assert.equal(showAiBanner(null, false), false);
  assert.notEqual(aiBannerKey("u1"), aiBannerKey("u2"));
  assert.equal(actorLabel("ai"), "AI 営業担当");
  assert.equal(actorLabel("muse"), "Muse");
  assert.equal(actorLabel(undefined), "Muse");
});

test("canPolish：空と上限超えは整えない（黙って切らない）", () => {
  assert.equal(canPolish("", 200), false);
  assert.equal(canPolish("   ", 200), false);
  assert.equal(canPolish("モニター", 200), true);
  assert.equal(canPolish("あ".repeat(200), 200), true);
  assert.equal(canPolish("あ".repeat(201), 200), false);
  assert.equal(canPolish("😀".repeat(200), 200), true);
});

test("applyComposed：AI が返さなかった予算・タグ・場所は自分の入力を残す", () => {
  const cur = { body: "モニター欲しい", budget: "10000", tags: "#モニター", place: "駒場" };
  const none = applyComposed(cur, { body: "", budget: 0, tags: [], place: "" });
  assert.deepEqual(none, cur);
  const got = applyComposed(cur, { body: "27インチのモニターを探しています。", budget: 15000, tags: ["家電", "モニター"], place: "本郷" });
  assert.deepEqual(got, { body: "27インチのモニターを探しています。", budget: "15000", tags: "#モニター #家電", place: "本郷" });
  const capped = applyComposed({ ...cur, tags: "#a #b #c #d" }, { body: "x", budget: 0, tags: ["e", "f"], place: "" });
  assert.equal(capped.tags, "#a #b #c #d #e");
});

test("自分の営業の予算の札：予算なしは出さない・以内・超え", () => {
  assert.equal(budgetLabel(500, 0), null);
  assert.deepEqual(budgetLabel(797, 1000), { text: "予算 ¥1,000 以内", over: false });
  assert.deepEqual(budgetLabel(1000, 1000), { text: "予算 ¥1,000 以内", over: false });
  assert.deepEqual(budgetLabel(1500, 1000), { text: "予算 ¥1,000 を超え", over: true });
});

test("予算の欄に、上限の金額をいちばん長く書いた形が入る", () => {
  const longest = "¥9,999,999円";
  assert.ok(longest.length <= BUDGET_INPUT_MAX);
  assert.equal(parseBudget(longest), 9_999_999);
});

test("タグの欄に、20文字のタグ5つが # と空白付きで入る", () => {
  const five = Array.from({ length: 5 }, (_, i) => "#" + String(i).repeat(20)).join(" ");
  assert.ok(five.length <= TAGS_INPUT_MAX);
  assert.equal(parseTags(five).length, 5);
});

test("不適切な内容で止められたときは、サーバーの理由を出す", () => {
  assert.equal(prohibitedReason({ error: "prohibited", reason: " 薬物の売り買いはできません ", categories: ["drug"] }), "薬物の売り買いはできません");
  assert.equal(prohibitedReason({ error: "prohibited", reason: "" }), "不適切な内容が含まれている可能性があるため、投稿できません");
  assert.equal(prohibitedReason({ error: "over_budget" }), null);
  assert.equal(prohibitedReason(null), null);
});
