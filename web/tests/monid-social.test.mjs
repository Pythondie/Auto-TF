// Tien ich TikTok + Instagram (lib/monid/social-core.ts): chuan hoa dau vao (tai khoan / link / tu khoa -> khoa on dinh,
// chan dau vao la), khoa tac vu chi nhan dang chuan hoa, chuan hoa ket qua Monid (khong doan so lieu, link an toan).
import test from "node:test";
import assert from "node:assert/strict";

const s = await import("../lib/monid/social-core.ts");
const core = await import("../lib/monid/core.ts");
const { parseHandle, parsePost, parseQuery, toJob, parseJob, jobId, socialProfile, socialPosts, socialPost, socialComments } = s;

const NOW = Date.UTC(2026, 11, 15, 12);

test("parseHandle: @ten, ten, link trang ca nhan -> chu thuong; dau vao la -> null", () => {
  assert.equal(parseHandle("tiktok", "@NASA"), "nasa");
  assert.equal(parseHandle("tiktok", " nasa "), "nasa");
  assert.equal(parseHandle("tiktok", "https://www.tiktok.com/@nasa?lang=vi"), "nasa");
  assert.equal(parseHandle("tiktok", "tiktok.com/@nasa"), "nasa");
  assert.equal(parseHandle("instagram", "https://www.instagram.com/netflix/"), "netflix");
  assert.equal(parseHandle("instagram", "instagram.com/cafef.vn"), "cafef.vn");
  assert.equal(parseHandle("instagram", "@nat_geo"), "nat_geo");
  // sai nen tang / duong dan khong phai tai khoan / ky tu la
  assert.equal(parseHandle("tiktok", "https://www.instagram.com/netflix/"), null);
  assert.equal(parseHandle("instagram", "https://www.instagram.com/p/DAjfqrnOZ7a/"), null);
  assert.equal(parseHandle("instagram", "explore"), null);
  assert.equal(parseHandle("tiktok", "https://www.tiktok.com/discover"), null);
  assert.equal(parseHandle("tiktok", "a"), null, "TikTok toi thieu 2 ky tu");
  assert.equal(parseHandle("instagram", "a..b"), null);
  assert.equal(parseHandle("instagram", ".abc"), null);
  assert.equal(parseHandle("tiktok", "nasa<script>"), null);
  assert.equal(parseHandle("tiktok", "https://evil.com/@nasa"), null);
  assert.equal(parseHandle("tiktok", "x".repeat(30)), null);
  assert.equal(parseHandle("tiktok", 42), null);
});

test("parsePost: link TikTok / Instagram -> link chuan hoa; con lai null", () => {
  assert.deepEqual(parsePost("https://www.tiktok.com/@nasa/video/7719178386123312398?is_from_webapp=1"), { platform: "tiktok", url: "https://www.tiktok.com/@nasa/video/7719178386123312398" });
  assert.deepEqual(parsePost("https://vm.tiktok.com/ZMabc123/"), { platform: "tiktok", url: "https://vm.tiktok.com/ZMabc123/" });
  assert.deepEqual(parsePost("https://www.instagram.com/reel/Dg8DVEgiXGC/?igsh=abc"), { platform: "instagram", url: "https://www.instagram.com/reel/Dg8DVEgiXGC/" });
  assert.deepEqual(parsePost("instagram.com/p/DAjfqrnOZ7a"), { platform: "instagram", url: "https://www.instagram.com/p/DAjfqrnOZ7a/" });
  assert.deepEqual(parsePost("https://www.instagram.com/netflix/p/DAjfqrnOZ7a/"), { platform: "instagram", url: "https://www.instagram.com/p/DAjfqrnOZ7a/" });
  assert.deepEqual(parsePost("https://www.instagram.com/reels/Dg8DVEgiXGC/"), { platform: "instagram", url: "https://www.instagram.com/reel/Dg8DVEgiXGC/" });
  assert.equal(parsePost("https://www.instagram.com/netflix/"), null);
  assert.equal(parsePost("https://evil.com/reel/Dg8DVEgiXGC/"), null);
  assert.equal(parsePost("javascript:alert(1)"), null);
  assert.equal(parsePost("https://www.tiktok.com/@nasa"), null);
});

test("parseQuery: 2-100 ky tu, bo ky tu dieu khien", () => {
  assert.equal(parseQuery("  review   dien thoai "), "review dien thoai");
  assert.equal(parseQuery("a"), null);
  assert.equal(parseQuery("x".repeat(101)), null);
  assert.equal(parseQuery("ab\u200b"), "ab");
  assert.equal(parseQuery(null), null);
});

test("toJob / parseJob: khu hoi duoc, chi nhan dang chuan hoa", () => {
  const jobs = [
    toJob({ action: "account", platform: "tiktok", value: "@NASA" }),
    toJob({ action: "account", platform: "instagram", value: "https://www.instagram.com/netflix/" }),
    toJob({ action: "reels", platform: "instagram", value: "netflix" }),
    toJob({ action: "post", value: "https://www.tiktok.com/@nasa/video/7719178386123312398" }),
    toJob({ action: "post", value: "https://www.instagram.com/reel/Dg8DVEgiXGC/" }),
    toJob({ action: "transcript", value: "https://www.tiktok.com/@nasa/video/7719178386123312398" }),
    toJob({ action: "search", value: "nasa | artemis", sort: "most-liked" }),
    toJob({ action: "search", value: "nasa" }),
  ];
  for (const j of jobs) {
    assert.ok(j, "tac vu hop le");
    assert.deepEqual(parseJob(jobId(j)), j);
  }
  assert.equal(jobId(jobs[0]), "account|tiktok|nasa");
  assert.equal(jobs[7].sort, "relevance", "mac dinh sap xep theo lien quan");
  // khong hop le
  assert.equal(toJob({ action: "reels", platform: "tiktok", value: "nasa" }), null, "Reels chi Instagram");
  assert.equal(toJob({ action: "transcript", value: "https://www.instagram.com/reel/Dg8DVEgiXGC/" }), null, "loi thoai chi TikTok");
  assert.equal(toJob({ action: "search", value: "nasa", sort: "views" }), null);
  assert.equal(toJob({ action: "account", platform: "facebook", value: "nasa" }), null);
  assert.equal(toJob({ action: "delete", value: "x" }), null);
  // khoa khong chuan hoa (chu hoa, link tho, thua phan) -> null (GET ?job= khong the dung de goi tuy y)
  assert.equal(parseJob("account|tiktok|NASA"), null);
  assert.equal(parseJob("account|tiktok|nasa|x"), null);
  assert.equal(parseJob("post|https://www.tiktok.com/@nasa/video/7719178386123312398?x=1"), null);
  assert.equal(parseJob("search|relevance| nasa"), null);
  assert.equal(parseJob("x".repeat(800)), null);
  assert.equal(parseJob(null), null);
});

test("socialProfile: ho so TikTok / Instagram (that tu Monid), thieu so lieu -> null", () => {
  const tt = socialProfile("tiktok", { handle: "nasa", displayName: "NASA", bio: "Making the seemingly impossible, possible.✨", followers: 2700000, following: 23, posts: 74, verified: true, private: false, avatarUrl: "https://p19-common-sign.tiktokcdn-us.com/x.jpeg", url: "https://www.tiktok.com/@nasa", likes: 13300000 }, "nasa");
  assert.deepEqual(tt, { platform: "tiktok", handle: "nasa", name: "NASA", bio: "Making the seemingly impossible, possible.✨", followers: 2700000, following: 23, posts: 74, likes: 13300000, verified: true, private: false, url: "https://www.tiktok.com/@nasa", website: null });
  const ig = socialProfile("instagram", { handle: "netflix", displayName: "Netflix US", followers: 42746167, following: 1448, posts: 15612, verified: true, private: false, url: "https://www.instagram.com/netflix/", externalUrl: "http://netflix.com/furyvsjoshua", likes: 5 }, "netflix");
  assert.equal(ig.website, "http://netflix.com/furyvsjoshua");
  assert.equal(ig.likes, null, "Instagram khong co tong luot thich");
  assert.equal(ig.bio, "");
  const bad = socialProfile("instagram", { handle: "x", followers: "nhieu", url: "https://evil.com/", externalUrl: "javascript:alert(1)" }, "x");
  assert.equal(bad.followers, null, "khong doan so");
  assert.equal(bad.url, "https://www.instagram.com/x/", "link la -> link trang ca nhan chuan");
  assert.equal(bad.website, null);
  assert.equal(socialProfile("tiktok", null, "nasa"), null);
  assert.equal(socialProfile("tiktok", { handle: "!!" }, "??"), null);
});

const TT_VIDEOS = {
  handle: "nasa",
  videos: [
    { id: "7719197971010620703", url: "https://www.tiktok.com/@google/video/7719197971010620703", author: { handle: "google", displayName: "Google" }, text: "This year, we went farther into space", likes: 1582, comments: 158, shares: 132, views: 25450, durationSeconds: 46, postedAt: "2026-12-14T16:31:00.000Z", thumbnailUrl: "https://p16-common-sign.tiktokcdn-eu.com/x.heic" },
    { id: "7719178386123312398", url: "https://www.tiktok.com/@nasa/video/7719178386123312398", author: { handle: "nasa", displayName: "NASA" }, text: "2026 is one for the history books", likes: 5030, comments: 200, shares: 270, views: 108403, durationSeconds: 73, postedAt: "2026-12-14T15:15:10.000Z" },
    { id: "dup", url: "https://www.tiktok.com/@nasa/video/7719178386123312398", text: "trung" },
    { id: "bad", url: "javascript:alert(1)", text: "link xau" },
  ],
};

test("socialPosts: giu thu tu nguon, loc trung / link xau, khong giu anh", () => {
  const list = socialPosts("tiktok", TT_VIDEOS, 10, NOW);
  assert.equal(list.length, 2);
  assert.equal(list[0].author, "google", "bai cong tac / dang lai giu dung tac gia");
  assert.equal(list[1].views, 108403);
  assert.equal(list[1].media, "video");
  assert.ok(!("thumbnailUrl" in list[0]) && !JSON.stringify(list).includes("tiktokcdn"), "khong luu link anh co chu ky");
  assert.equal(socialPosts("tiktok", TT_VIDEOS, 1, NOW).length, 1);
  const reels = socialPosts("instagram", { handle: "netflix", nextCursor: "abc", reels: [{ id: "1", url: "https://www.instagram.com/reel/Dg8SsnLzFUJ/", author: { handle: "netflix", displayName: "Netflix US" }, text: "Hypothetically", likes: 7826, comments: 98, views: 434679, durationSeconds: 53, postedAt: "2026-12-14T22:00:02.000Z" }] }, 12, NOW);
  assert.equal(reels.length, 1);
  assert.equal(reels[0].media, "video");
  assert.equal(reels[0].shares, null, "Instagram khong co luot chia se -> null, khong dien 0");
  const img = socialPost("instagram", { url: "https://www.instagram.com/p/AAAAA1/", mediaType: "Image", likes: 3 }, NOW);
  assert.equal(img.media, "image");
  assert.equal(img.views, null);
  assert.deepEqual(socialPosts("tiktok", null, 5), []);
});

test("socialPost: so lieu 1 video TikTok + hashtag (loc trung, bo #)", () => {
  const p = socialPost("tiktok", { id: "7719178386123312398", url: "https://www.tiktok.com/@nasa/video/7719178386123312398", author: { handle: "nasa", displayName: "NASA" }, text: "2026", likes: 5036, comments: 200, shares: 270, views: 108572, durationSeconds: 73, postedAt: "2026-12-14T15:15:10.000Z", hashtags: ["nasa", "#2026recap", "nasa", ""] }, NOW);
  assert.deepEqual(p.hashtags, ["nasa", "2026recap"]);
  assert.equal(p.shares, 270);
  assert.equal(p.postedAt, "2026-12-14T15:15:10.000Z");
});

test("socialComments: binh luan TikTok / Instagram kem so tra loi", () => {
  const c = socialComments({ comments: [
    { id: "7719400925516989198", author: "zenzatuu", text: "And yet icarus soared", likes: 0, replies: 0, postedAt: "2026-12-15T05:38:43.000Z" },
    { id: "2", author: "@rashalhoub", text: "I love her 💚", likes: 143, replies: 3, postedAt: "2026-12-14T19:33:55.000Z" },
    { id: "3", author: "x", text: "" },
  ], videoId: "1" }, 20, NOW);
  assert.equal(c.length, 2);
  assert.equal(c[0].likes, 0, "0 that tu nguon duoc giu");
  assert.equal(c[1].author, "rashalhoub");
  assert.equal(c[1].replies, 3);
});

test("allowlist + han muc: endpoint moi deu mien phi trong danh sach, bucket social nam trong han ngay", async () => {
  for (const ep of ["/free/tiktok/profile", "/free/tiktok/videos", "/free/tiktok/comments", "/free/tiktok/search", "/free/tiktok/video", "/free/tiktok/transcript", "/free/instagram/profile", "/free/instagram/posts", "/free/instagram/reels", "/free/instagram/comments"]) {
    assert.ok(core.isFreeEndpoint(ep), ep);
  }
  assert.ok(!core.isFreeEndpoint("/tiktok/profile"), "chi /free/*");
  assert.ok(core.MONID_LIMITS.feature.social > 0 && core.MONID_LIMITS.feature.social <= core.MONID_LIMITS.day);
  assert.equal(core.platformCooldownKey("/free/instagram/reels"), `${core.COOLDOWN_KEY}:instagram`, "429 Instagram chi nghi Instagram");
  const u = await core.usage(core.memoryStore(), NOW);
  assert.equal(u.byFeature.social, 0);
});
