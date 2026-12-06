// Bo bai Tarot Rider–Waite 78 la, nghia tieng Viet (xuoi / nguoc) + cac kieu trai bai.
// Xao bai bang crypto.getRandomValues (Fisher–Yates, khong lech) khi co; test truyen rng rieng.
import { MAJOR_DETAIL, MINOR_DETAIL, POSITION_HINT, RANK_MEANING } from "./tarot-detail";

const MAJOR = [
  ["The Fool", "Kẻ Khờ", "🃏", "Khởi đầu mới, tự do, dám bước ra khỏi vùng an toàn.", "Liều lĩnh thiếu suy nghĩ, chần chừ không dám bắt đầu."],
  ["The Magician", "Nhà Ảo Thuật", "🪄", "Đủ công cụ và năng lực để biến ý tưởng thành hiện thực.", "Tài năng bị lãng phí, thao túng hoặc thiếu tập trung."],
  ["The High Priestess", "Nữ Tư Tế", "🌙", "Trực giác, bí ẩn, lắng nghe tiếng nói bên trong.", "Phớt lờ trực giác, bí mật bị che giấu, rối ren nội tâm."],
  ["The Empress", "Hoàng Hậu", "🌾", "Sung túc, nuôi dưỡng, sáng tạo và yêu thương.", "Phụ thuộc, bỏ bê bản thân, sáng tạo bị bế tắc."],
  ["The Emperor", "Hoàng Đế", "👑", "Kỷ luật, cấu trúc, quyền lực và sự ổn định.", "Độc đoán, cứng nhắc hoặc mất kiểm soát."],
  ["The Hierophant", "Giáo Hoàng", "⛪", "Truyền thống, người thầy, học hỏi từ khuôn khổ.", "Phá vỡ lề lối, nghi ngờ quy tắc cũ."],
  ["The Lovers", "Tình Nhân", "💞", "Tình yêu, sự hòa hợp, một lựa chọn quan trọng từ trái tim.", "Mất cân bằng, lựa chọn sai, giá trị không đồng điệu."],
  ["The Chariot", "Cỗ Xe", "🏇", "Ý chí, quyết tâm, chiến thắng nhờ kiểm soát bản thân.", "Mất phương hướng, nóng vội, bị cản trở."],
  ["Strength", "Sức Mạnh", "🦁", "Can đảm, kiên nhẫn, sức mạnh mềm mỏng từ bên trong.", "Tự ti, mất bình tĩnh, nghi ngờ chính mình."],
  ["The Hermit", "Ẩn Sĩ", "🏮", "Chiêm nghiệm, tìm câu trả lời bên trong, tạm lùi lại.", "Cô lập quá mức, trốn tránh, cô đơn."],
  ["Wheel of Fortune", "Vòng Quay Định Mệnh", "🎡", "Bước ngoặt, vận may, chu kỳ mới đang đến.", "Vận xui tạm thời, kháng cự thay đổi."],
  ["Justice", "Công Lý", "⚖️", "Công bằng, sự thật, nhân nào quả nấy.", "Bất công, thiếu trách nhiệm, né tránh sự thật."],
  ["The Hanged Man", "Người Treo Ngược", "🙃", "Tạm dừng, nhìn vấn đề từ góc độ khác, buông bỏ.", "Trì hoãn, hy sinh vô ích, bế tắc."],
  ["Death", "Thần Chết", "🦋", "Kết thúc để tái sinh, khép lại một chương cũ.", "Sợ thay đổi, níu kéo điều đã hết."],
  ["Temperance", "Tiết Chế", "🏺", "Cân bằng, kiên nhẫn, điều độ và chữa lành.", "Thái quá, mất cân bằng, thiếu kiên nhẫn."],
  ["The Devil", "Ác Quỷ", "⛓️", "Ràng buộc, cám dỗ, thói quen khó bỏ.", "Thoát khỏi xiềng xích, nhận ra điều trói buộc mình."],
  ["The Tower", "Tòa Tháp", "⚡", "Biến động bất ngờ, sụp đổ để xây lại vững hơn.", "Né tránh khủng hoảng, thay đổi bị trì hoãn."],
  ["The Star", "Ngôi Sao", "⭐", "Hy vọng, chữa lành, niềm tin vào tương lai.", "Mất niềm tin, chán nản, thiếu cảm hứng."],
  ["The Moon", "Mặt Trăng", "🌕", "Mơ hồ, ảo tưởng, nỗi sợ vô hình; hãy tin trực giác.", "Sự thật lộ diện, vượt qua nỗi sợ."],
  ["The Sun", "Mặt Trời", "☀️", "Thành công, niềm vui, năng lượng tích cực rạng rỡ.", "Niềm vui bị trì hoãn, lạc quan quá đà."],
  ["Judgement", "Phán Xét", "📯", "Thức tỉnh, đánh giá lại bản thân, tiếng gọi mới.", "Tự trách, nghi ngờ, bỏ lỡ bài học."],
  ["The World", "Thế Giới", "🌍", "Hoàn thành, viên mãn, kết thúc một hành trình trọn vẹn.", "Dang dở, thiếu một bước để khép lại."],
];

const SUITS = {
  wands: { vi: "Gậy", en: "Wands", icon: "🔥", element: "Lửa", domain: "đam mê, sự nghiệp, hành động" },
  cups: { vi: "Cốc", en: "Cups", icon: "🍷", element: "Nước", domain: "cảm xúc, tình yêu, các mối quan hệ" },
  swords: { vi: "Kiếm", en: "Swords", icon: "⚔️", element: "Khí", domain: "suy nghĩ, lời nói, xung đột" },
  pentacles: { vi: "Tiền", en: "Pentacles", icon: "🪙", element: "Đất", domain: "tiền bạc, công việc, vật chất" },
};
const RANKS = [
  ["Ace", "Át"], ["Two", "2"], ["Three", "3"], ["Four", "4"], ["Five", "5"], ["Six", "6"], ["Seven", "7"],
  ["Eight", "8"], ["Nine", "9"], ["Ten", "10"], ["Page", "Tiểu Đồng"], ["Knight", "Hiệp Sĩ"], ["Queen", "Nữ Hoàng"], ["King", "Vua"],
];
// [xuoi, nguoc] theo thu tu RANKS
const MINOR = {
  wands: [
    ["Cảm hứng mới, cơ hội bùng nổ, khởi đầu đầy nhiệt huyết.", "Trì hoãn, thiếu động lực, khởi đầu hụt hơi."],
    ["Lập kế hoạch, nhìn xa, cân nhắc hướng đi.", "Sợ rủi ro, kế hoạch thiếu rõ ràng."],
    ["Mở rộng, chờ đợi kết quả, tầm nhìn xa.", "Chậm trễ, kỳ vọng chưa thành."],
    ["Ăn mừng, ổn định, mái ấm hạnh phúc.", "Bất ổn trong gia đình hoặc nhóm."],
    ["Cạnh tranh, bất đồng, va chạm ý kiến.", "Tránh xung đột, tìm được tiếng nói chung."],
    ["Chiến thắng, được công nhận, tự tin.", "Kiêu ngạo, thiếu sự ghi nhận."],
    ["Giữ vững lập trường, bảo vệ thành quả.", "Kiệt sức, muốn bỏ cuộc."],
    ["Tiến triển nhanh, tin tức đến dồn dập.", "Vội vàng, lỡ nhịp, chậm trễ."],
    ["Kiên cường, sắp tới đích, đừng bỏ cuộc.", "Phòng thủ quá mức, mệt mỏi."],
    ["Gánh nặng, ôm đồm quá nhiều việc.", "Biết buông bớt, ủy thác việc."],
    ["Tò mò, tin tốt, tinh thần khám phá.", "Thiếu định hướng, tin xấu nhỏ."],
    ["Hành động táo bạo, phiêu lưu, nhiệt huyết.", "Bốc đồng, nóng nảy, thiếu kiên trì."],
    ["Tự tin, quyết đoán, cuốn hút.", "Đố kỵ, thiếu tự tin."],
    ["Lãnh đạo, tầm nhìn, truyền cảm hứng.", "Độc đoán, kỳ vọng quá cao."],
  ],
  cups: [
    ["Tình cảm mới, cảm xúc dạt dào, trái tim rộng mở.", "Kìm nén cảm xúc, trống rỗng."],
    ["Kết nối, đồng điệu, một mối quan hệ đẹp.", "Mất cân bằng, rạn nứt trong quan hệ."],
    ["Bạn bè, ăn mừng, niềm vui sum họp.", "Tiệc tùng quá đà, kẻ thứ ba."],
    ["Thờ ơ, chán nản, bỏ lỡ cơ hội trước mắt.", "Nhận ra cơ hội, thức tỉnh."],
    ["Mất mát, tiếc nuối điều đã qua.", "Chấp nhận, bắt đầu chữa lành."],
    ["Hoài niệm, ký ức đẹp, sự ngây thơ.", "Sống mãi trong quá khứ."],
    ["Nhiều lựa chọn, mơ mộng, ảo tưởng.", "Tỉnh táo, chọn được hướng đi."],
    ["Rời bỏ điều không còn phù hợp để tìm ý nghĩa.", "Sợ rời đi, níu kéo."],
    ["Mãn nguyện, điều ước thành sự thật.", "Tham lam, hài lòng bề ngoài."],
    ["Hạnh phúc gia đình, viên mãn, hòa thuận.", "Bất hòa trong nhà, kỳ vọng lệch nhau."],
    ["Tin vui về tình cảm, sáng tạo, nhạy cảm.", "Non nớt cảm xúc, thất vọng nhỏ."],
    ["Lãng mạn, lời mời, theo đuổi trái tim.", "Hứa suông, cảm xúc thất thường."],
    ["Thấu cảm, dịu dàng, trực giác tốt.", "Quá nhạy cảm, phụ thuộc cảm xúc."],
    ["Bình tĩnh, bao dung, làm chủ cảm xúc.", "Thao túng cảm xúc, lạnh lùng."],
  ],
  swords: [
    ["Sáng suốt, sự thật, ý tưởng đột phá.", "Rối trí, hiểu lầm, nói lời làm tổn thương."],
    ["Do dự, bế tắc, né tránh lựa chọn.", "Quyết định được đưa ra, thông tin lộ diện."],
    ["Đau lòng, tổn thương, chia ly.", "Chữa lành, tha thứ."],
    ["Nghỉ ngơi, hồi phục, tĩnh tâm.", "Kiệt sức, bồn chồn không yên."],
    ["Tranh cãi, thắng nhưng mất lòng.", "Hòa giải, bỏ qua hiềm khích."],
    ["Chuyển tiếp, rời xa sóng gió.", "Mắc kẹt, chuyện cũ chưa xong."],
    ["Mưu mẹo, lén lút, chiến lược riêng.", "Bị phát hiện, thú nhận."],
    ["Tự giới hạn, cảm thấy bị mắc kẹt.", "Tự giải thoát, góc nhìn mới."],
    ["Lo âu, mất ngủ, suy nghĩ tiêu cực.", "Hy vọng trở lại, nỗi sợ dịu đi."],
    ["Chạm đáy, kết thúc đau đớn.", "Hồi phục, điều tệ nhất đã qua."],
    ["Tò mò, ham học, quan sát sắc bén.", "Nói không suy nghĩ, buôn chuyện."],
    ["Quyết liệt, lao về phía trước.", "Hấp tấp, thiếu kế hoạch."],
    ["Độc lập, rõ ràng, thẳng thắn.", "Cay nghiệt, lạnh lùng."],
    ["Lý trí, công bằng, quyền uy trí tuệ.", "Lạm quyền, cứng nhắc."],
  ],
  pentacles: [
    ["Cơ hội tài chính mới, khởi đầu thịnh vượng.", "Mất cơ hội, chi tiêu thiếu kế hoạch."],
    ["Xoay xở, cân bằng nhiều việc cùng lúc.", "Quá tải, mất cân đối thu chi."],
    ["Hợp tác, làm việc nhóm, tay nghề được ghi nhận.", "Thiếu phối hợp, làm qua loa."],
    ["Tiết kiệm, giữ chặt, an toàn tài chính.", "Keo kiệt hoặc chi tiêu hoang phí."],
    ["Khó khăn tài chính, cảm giác bị bỏ rơi.", "Vượt khó, nhận được giúp đỡ."],
    ["Cho và nhận, rộng lượng, sẻ chia.", "Nợ nần, cho đi có điều kiện."],
    ["Kiên nhẫn đầu tư, chờ quả ngọt.", "Nóng vội, đầu tư kém hiệu quả."],
    ["Chăm chỉ, rèn luyện kỹ năng, tỉ mỉ.", "Làm việc máy móc, cầu toàn quá mức."],
    ["Tự chủ, sung túc, tận hưởng thành quả.", "Phụ thuộc tài chính, sống phô trương."],
    ["Gia sản, ổn định lâu dài, di sản.", "Tranh chấp tài sản, bất ổn."],
    ["Học điều mới, cơ hội việc làm, chăm chỉ.", "Thiếu tiến bộ, lười học."],
    ["Bền bỉ, đáng tin, từng bước chắc chắn.", "Trì trệ, bảo thủ."],
    ["Thực tế, chu đáo, chăm lo vật chất.", "Mất cân bằng công việc – gia đình."],
    ["Giàu có, thành đạt, vững vàng.", "Tham lam, quá coi trọng vật chất."],
  ],
};

// Anh mat truoc (Rider–Waite–Smith 1909, public domain) - public/tarot/cards/*.webp 350x600 (7:12).
const pad = (n) => String(n).padStart(2, "0");
export const cardImage = (arcana, suit, number) => `/tarot/cards/${arcana === "major" ? "m" : suit[0]}${pad(number)}.webp`;
export const CARD_BACK = "/tarot/back.webp";

/** 78 la: { id, name, en, icon, img, arcana, suit?, upright, reversed }. */
export const DECK = [
  ...MAJOR.map(([en, name, icon, upright, reversed], i) => {
    const [up, rev, symbol, love, work, advice] = MAJOR_DETAIL[i];
    return { id: `major-${i}`, number: i, en, name, icon, img: cardImage("major", null, i), arcana: "major", upright, reversed, keywords: { up, rev }, symbol, love, work, advice };
  }),
  ...Object.entries(SUITS).flatMap(([suit, s]) => RANKS.map(([rEn, rVi], i) => {
    const [up, rev, advice] = MINOR_DETAIL[suit][i];
    return {
      id: `${suit}-${i + 1}`, number: i + 1, en: `${rEn} of ${s.en}`, name: `${rVi} ${s.vi}`, icon: s.icon, img: cardImage("minor", suit, i + 1), arcana: "minor", suit,
      element: s.element, domain: s.domain, upright: MINOR[suit][i][0], reversed: MINOR[suit][i][1],
      keywords: { up, rev }, rank: RANK_MEANING[i], advice,
    };
  })),
];
export const findCard = (id) => DECK.find((c) => c.id === id) || null;

/**
 * Giai nghia chi tiet 1 la trong 1 lan trai: { title, keywords, meaning, symbol, position, love, work, advice }.
 * La Phu: than so hoc + chat bai thay cho dong tinh cam / cong viec rieng.
 */
export function explain({ card, reversed, position }) {
  const meaning = reversed ? card.reversed : card.upright;
  const keywords = reversed ? card.keywords.rev : card.keywords.up;
  const posHint = POSITION_HINT[position] || "";
  const lead = reversed ? "ở chiều ngược, năng lượng bị chặn hoặc thể hiện quá đà" : "ở chiều xuôi";
  const out = {
    title: `${card.name}${reversed ? " (ngược)" : ""}`,
    keywords,
    meaning,
    position: posHint ? `${posHint} Tại đây, ${card.name} ${lead}: ${meaning.charAt(0).toLowerCase()}${meaning.slice(1)}` : "",
    advice: card.advice,
  };
  if (card.arcana === "major") {
    out.symbol = card.symbol;
    out.love = card.love;
    out.work = card.work;
    if (reversed) out.reversedNote = "Lá ngược: các khía cạnh dưới đây đang bị cản trở, đến chậm hoặc chưa trọn vẹn – cần tháo gỡ trước.";
  } else {
    const s = SUITS[card.suit];
    out.symbol = `${card.rank} Chất ${s.vi} (nguyên tố ${s.element}) chi phối ${s.domain}.`;
  }
  return out;
}
export { SUITS };

// group: nhom hien thi o bo chon. Ten vi tri trong 1 kieu trai phai khac nhau (AI ghep theo ten vi tri).
export const SPREADS = {
  one: { label: "1 lá – Thông điệp hôm nay", short: "Thông điệp", group: "Nhanh", positions: ["Thông điệp"] },
  yesno: { label: "1 lá – Có hay Không", short: "Có / Không", group: "Nhanh", positions: ["Câu trả lời"] },
  three: { label: "3 lá – Quá khứ · Hiện tại · Tương lai", short: "Thời gian", group: "3 lá", positions: ["Quá khứ", "Hiện tại", "Tương lai"] },
  love: { label: "3 lá – Tình yêu", short: "Tình yêu", group: "3 lá", positions: ["Bạn", "Người ấy", "Mối quan hệ"] },
  choice: { label: "3 lá – Lựa chọn", short: "Lựa chọn", group: "3 lá", positions: ["Phương án A", "Phương án B", "Lời khuyên"] },
  mind: { label: "3 lá – Tâm · Thân · Trí", short: "Tâm Thân Trí", group: "3 lá", positions: ["Tâm hồn", "Cơ thể", "Lý trí"] },
  situation: { label: "3 lá – Vấn đề · Nguyên nhân · Hướng giải", short: "Gỡ rối", group: "3 lá", positions: ["Vấn đề", "Nguyên nhân", "Hướng giải"] },
  career: { label: "4 lá – Sự nghiệp & học tập", short: "Sự nghiệp", group: "Chuyên sâu", positions: ["Vị trí hiện tại", "Điểm mạnh", "Trở ngại", "Bước tiếp theo"] },
  five: { label: "5 lá – Tổng quan", short: "Tổng quan", group: "Chuyên sâu", positions: ["Hiện trạng", "Thử thách", "Gốc rễ", "Lời khuyên", "Kết quả"] },
  relationship: { label: "5 lá – Tình yêu chuyên sâu", short: "Tình sâu", group: "Chuyên sâu", positions: ["Cảm xúc của bạn", "Cảm xúc người ấy", "Sợi dây kết nối", "Rào cản", "Hướng đi"] },
  horseshoe: { label: "7 lá – Móng ngựa", short: "Móng ngựa", group: "Chuyên sâu", positions: ["Quá khứ", "Hiện tại", "Điều sắp tới", "Điều ẩn giấu", "Người xung quanh", "Nên làm", "Kết quả"] },
  celtic: {
    label: "10 lá – Celtic Cross (Thập tự Celtic)",
    short: "Celtic Cross",
    group: "Chuyên sâu",
    positions: ["Hiện trạng", "Thử thách", "Gốc rễ", "Quá khứ gần", "Mục tiêu", "Tương lai gần", "Bản thân", "Môi trường", "Hy vọng & nỗi sợ", "Kết quả"],
  },
};

/** So nguyen ngau nhien [0, n) – crypto khi co, khong lech modulo. */
export function cryptoInt(n) {
  const c = globalThis.crypto;
  if (!c?.getRandomValues) return Math.floor(Math.random() * n);
  const max = Math.floor(0x100000000 / n) * n;
  const buf = new Uint32Array(1);
  do c.getRandomValues(buf); while (buf[0] >= max);
  return buf[0] % n;
}

export function shuffle(arr, rng = cryptoInt) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Rut bai theo spread: [{ position, card, reversed }]. reversedRate 0..1 (mac dinh 0.3). */
export function draw(spreadId = "three", { rng = cryptoInt, reversedRate = 0.3 } = {}) {
  const spread = SPREADS[spreadId] || SPREADS.three;
  const deck = shuffle(DECK, rng);
  return spread.positions.map((position, i) => ({ position, card: deck[i], reversed: rng(1000) < reversedRate * 1000 }));
}

/** Tom tat ngan cho 1 lan trai bai (dem la Major, nguyen to chu dao...). */
export function summarize(reading) {
  const majors = reading.filter((r) => r.card.arcana === "major").length;
  const rev = reading.filter((r) => r.reversed).length;
  const suitCount = {};
  for (const r of reading) if (r.card.suit) suitCount[r.card.suit] = (suitCount[r.card.suit] || 0) + 1;
  const top = Object.entries(suitCount).sort((a, b) => b[1] - a[1])[0];
  const notes = [];
  // Co / Khong (1 la): xuoi -> nghieng Co, nguoc -> nghieng Khong; An Chinh -> cau tra loi manh hon
  if (reading.length === 1 && reading[0].position === "Câu trả lời") {
    const r = reading[0];
    const strong = r.card.arcana === "major" ? "rõ" : "nhẹ";
    notes.push(r.reversed ? `Nghiêng về KHÔNG (${strong}) – hoặc chưa phải lúc, cần tháo gỡ trước.` : `Nghiêng về CÓ (${strong}) – năng lượng đang ủng hộ bạn.`);
  }
  if (majors >= Math.ceil(reading.length / 2)) notes.push("Nhiều lá Ẩn Chính – giai đoạn mang tính bước ngoặt, bài học lớn.");
  if (top && top[1] >= 2) notes.push(`Chất ${SUITS[top[0]].vi} (${SUITS[top[0]].element}) nổi bật – trọng tâm là ${SUITS[top[0]].domain}.`);
  if (rev > reading.length / 2) notes.push("Nhiều lá ngược – năng lượng đang bị chặn, hãy nhìn lại bên trong trước khi hành động.");
  else if (rev === 0) notes.push("Không có lá ngược – dòng chảy khá thông suốt.");
  return notes;
}
