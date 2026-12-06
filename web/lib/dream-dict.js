// Tu dien giai mong ngoai tuyen (dan gian Viet + goc nhin tam ly giac mo) - hien ngay khi go, khong can AI.
// lookupDream(text) -> cac bieu tuong khop (theo tu khoa, co dau / khong dau). Ham thuan.
// Co y KHONG kem "con so" / so de - chi giai nghia.

const ENTRIES = [
  ["ran", "Rắn", ["rắn", "con rắn", "trăn", "hổ mang"], "Dân gian: lộc, tình duyên đến gần (rắn quấn người) hoặc có người nói xấu (rắn cắn). Tâm lý: nỗi lo bị đe dọa, sự thay đổi lột xác."],
  ["nuoc", "Nước", ["nước", "sông", "biển", "lũ lụt", "suối", "hồ nước", "mưa"], "Nước trong là tài lộc, tinh thần thông suốt; nước đục, lũ lụt là cảm xúc dồn nén, lo âu. Tâm lý: nước phản chiếu trạng thái cảm xúc."],
  ["rang", "Răng rụng / gãy", ["răng", "rụng răng", "gãy răng", "nhổ răng"], "Dân gian: lo cho sức khỏe người thân. Tâm lý: sợ mất hình ảnh bản thân, mất kiểm soát, áp lực ngoại hình hay lời nói."],
  ["chet", "Cái chết", ["chết", "đám tang", "đám ma", "quan tài", "người chết", "xác"], "Thường là điềm đổi vận: kết thúc một giai đoạn để bắt đầu cái mới. Mơ thấy quan tài dân gian coi là có lộc (“quan” – “tài”)."],
  ["bay", "Bay lượn", ["bay", "bay lên", "bay lượn", "lơ lửng"], "Khao khát tự do, vượt lên giới hạn. Bay dễ dàng là đang tự tin; bay chật vật là có điều kìm chân bạn."],
  ["roi", "Rơi / ngã", ["rơi", "ngã", "té", "rơi xuống", "vực"], "Cảm giác mất an toàn, sợ thất bại hoặc mất chỗ dựa. Thường gặp khi đang căng thẳng công việc, học hành."],
  ["duoi", "Bị đuổi", ["đuổi", "bị đuổi", "chạy trốn", "truy đuổi", "bắt cóc"], "Bạn đang né tránh một vấn đề hay cảm xúc thật. Thứ đuổi theo chính là điều bạn chưa dám đối diện."],
  ["thi", "Thi cử", ["thi", "đi thi", "trượt", "bài kiểm tra", "quên bài"], "Áp lực bị đánh giá, sợ chưa đủ giỏi – kể cả khi đã đi làm lâu. Lời nhắc chuẩn bị kỹ cho việc sắp tới."],
  ["nguoiyeucu", "Người yêu cũ", ["người yêu cũ", "ny cũ", "nyc", "ex", "chồng cũ", "vợ cũ"], "Không hẳn là còn yêu: thường là phần cảm xúc chưa khép lại, hoặc bạn nhớ con người mình hồi đó."],
  ["cuoi", "Đám cưới", ["đám cưới", "cưới", "lấy chồng", "lấy vợ", "kết hôn", "cô dâu", "chú rể"], "Dân gian: nằm mơ đám cưới hay ngược – nên giữ sức khỏe. Tâm lý: một sự gắn kết, cam kết mới (công việc, mối quan hệ)."],
  ["mangthai", "Mang thai / em bé", ["mang thai", "có bầu", "em bé", "sinh con", "trẻ sơ sinh"], "Ý tưởng, dự án mới đang hình thành. Em bé khóc là việc mới cần chăm chút."],
  ["tien", "Tiền", ["tiền", "nhặt tiền", "mất tiền", "vàng", "trúng số", "vé số"], "Nhặt tiền: cơ hội nhỏ nhưng dễ mất nếu chủ quan. Mất tiền: lo lắng về giá trị bản thân, nên kiểm soát chi tiêu."],
  ["chay", "Lửa / cháy nhà", ["cháy", "lửa", "cháy nhà", "hỏa hoạn"], "Lửa to dân gian coi là phát đạt, thịnh vượng. Tâm lý: cảm xúc mạnh (đam mê hoặc giận dữ) đang cần lối thoát."],
  ["nha", "Ngôi nhà", ["nhà", "căn nhà", "nhà cũ", "căn phòng", "nhà mới"], "Nhà là chính bạn: phòng lạ là khía cạnh mới của bản thân, nhà đổ nát là đang kiệt sức, cần nghỉ ngơi."],
  ["cho", "Chó", ["chó", "con chó", "chó cắn"], "Chó thân thiện: bạn bè trung thành. Chó cắn: có người thân quen làm bạn tổn thương, nên giữ khoảng cách."],
  ["meo", "Mèo", ["mèo", "con mèo"], "Trực giác, sự độc lập. Mèo đen dân gian coi là điềm cần cẩn trọng trong giao dịch."],
  ["ho", "Hổ", ["hổ", "con hổ", "cọp"], "Quyền lực và nỗi sợ người có quyền. Thoát được hổ là sắp vượt qua người gây áp lực."],
  ["ca", "Cá", ["cá", "con cá", "bắt cá", "câu cá"], "Dân gian: bắt được cá to là có lộc, làm ăn thuận. Cá chết là cơ hội trôi qua."],
  ["mau", "Máu", ["máu", "chảy máu", "ra máu"], "Dân gian: thấy máu là có tài lộc (“huyết tài”). Tâm lý: hao tổn năng lượng, cần chăm sóc bản thân."],
  ["toc", "Tóc", ["tóc", "cắt tóc", "rụng tóc", "bạc tóc"], "Cắt tóc: muốn thay đổi, bỏ quá khứ. Rụng tóc: sợ già đi, mất sức hút."],
  ["ma", "Ma quỷ", ["ma", "quỷ", "bóng ma", "bóng đè", "ma ám"], "Nỗi sợ mơ hồ, chuyện cũ ám ảnh. Bóng đè thường do ngủ sai tư thế, căng thẳng, thiếu ngủ."],
  ["xe", "Xe cộ / tai nạn", ["xe", "ô tô", "xe máy", "tai nạn", "lái xe"], "Bạn đang lái là đang làm chủ cuộc sống; người khác lái là thấy bị điều khiển. Tai nạn: nhắc giảm tốc trong công việc."],
  ["lac", "Lạc đường", ["lạc", "lạc đường", "không tìm thấy đường", "mê cung"], "Đang phân vân về hướng đi (công việc, tình cảm). Hãy dừng lại xác định điều mình thật sự muốn."],
  ["truongcu", "Trường cũ / bạn cũ", ["trường cũ", "bạn cũ", "lớp học", "thầy cô"], "Nỗi nhớ một thời vô lo hoặc bài học cũ đang lặp lại trong hiện tại."],
  ["nhen", "Nhện", ["nhện", "con nhện", "mạng nhện"], "Sự kiên nhẫn, khéo léo; hoặc cảm giác bị mắc kẹt trong một mối quan hệ, công việc rối rắm."],
  ["thang", "Cầu thang / thang máy", ["cầu thang", "thang máy", "leo thang"], "Đi lên: thăng tiến, tiến bộ. Đi xuống hay kẹt thang máy: lo bị chững lại."],
  ["khoa", "Khóc", ["khóc", "nước mắt"], "Mơ khóc thường là giải tỏa: dân gian còn coi là sắp có chuyện vui."],
  ["bom", "Hôn / thân mật", ["hôn", "ôm", "thân mật", "yêu đương"], "Khao khát được gần gũi, công nhận. Thân mật với người lạ là bạn đang hòa nhập một phần mới của chính mình."],
  ["ong", "Ông bà / người đã khuất", ["ông bà", "ông nội", "bà nội", "người đã khuất", "tổ tiên", "bố mẹ mất"], "Lời nhắc về cội nguồn, nỗi nhớ; dân gian xem là được che chở, nhắc nhở điều cần cẩn trọng."],
  ["mat", "Mất đồ", ["mất đồ", "mất điện thoại", "mất ví", "mất chìa khóa", "đánh rơi"], "Sợ đánh mất một điều quan trọng (thời gian, mối quan hệ, cơ hội)."],
  ["muoi", "Muỗi / côn trùng", ["muỗi", "côn trùng", "kiến", "gián"], "Những phiền toái nhỏ đang làm bạn mệt hơn bạn nghĩ."],
  ["nui", "Núi", ["núi", "leo núi", "đồi"], "Mục tiêu lớn. Leo lên đỉnh là sắp đạt thành quả; leo mãi không tới là đang quá sức."],
  ["mattrang", "Mặt trăng / mặt trời", ["mặt trăng", "mặt trời", "ngôi sao", "bầu trời"], "Mặt trời: năng lượng, danh tiếng. Trăng: cảm xúc, nữ tính, trực giác. Trời sao: hy vọng."],
  ["hoa", "Hoa", ["hoa", "bông hoa", "vườn hoa"], "Hoa nở là tình cảm, may mắn; hoa héo là một mối quan hệ cần được quan tâm lại."],
  ["dien", "Điện thoại", ["điện thoại", "gọi điện", "tin nhắn", "không gọi được"], "Mong được kết nối, sợ bị bỏ lỡ. Gọi không được là có điều khó nói ra."],
  ["tre", "Trễ giờ", ["trễ", "muộn giờ", "lỡ chuyến", "lỡ tàu", "lỡ xe"], "Sợ bỏ lỡ cơ hội, lịch trình quá dày. Nên sắp xếp lại ưu tiên."],
  ["khoathan", "Khỏa thân", ["khỏa thân", "không mặc quần áo", "trần truồng"], "Cảm giác bị phơi bày, sợ người khác thấy điểm yếu. Cũng có thể là mong được sống thật."],
  ["chien", "Chiến tranh / đánh nhau", ["chiến tranh", "đánh nhau", "cãi nhau", "đấu súng"], "Mâu thuẫn bên trong hoặc với người xung quanh đang cần được nói ra."],
  ["bao", "Bão / thiên tai", ["bão", "động đất", "sóng thần", "lốc xoáy", "sét"], "Biến động lớn, cảm xúc dữ dội. Thường xuất hiện trước những quyết định quan trọng."],
  ["gao", "Ăn uống", ["ăn", "bữa ăn", "cơm", "đồ ăn", "bữa tiệc"], "Ăn ngon: đủ đầy, được nuôi dưỡng tinh thần. Đói: thiếu thốn tình cảm hoặc động lực."],
];

/** Bo dau tieng Viet + thuong hoa (so khop khong dau). */
export function fold(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
}

const tokens = (s) => ` ${s.replace(/[^\p{L}\p{N}]+/gu, " ")} `;
const INDEX = ENTRIES.map(([id, name, keys, meaning]) => ({ id, name, meaning, keys, folded: keys.map(fold) }));

/**
 * Bieu tuong khop trong `text`: [{ id, name, text }] (toi da `limit`). Go co dau -> so khop co dau (tranh nham
 * "chó" / "cho", "hôn" / "hơn"); go khong dau -> so khop khong dau.
 */
export function lookupDream(text, limit = 6) {
  const raw = String(text || "").normalize("NFC").toLowerCase();
  const plain = fold(raw);
  if (plain.trim().length < 2) return [];
  const accented = raw !== plain; // co dau / chu đ
  const t = tokens(accented ? raw : plain);
  const hits = [];
  for (const e of INDEX) {
    let at = -1;
    for (const k of accented ? e.keys : e.folded) {
      const i = t.indexOf(` ${k} `);
      if (i >= 0 && (at < 0 || i < at)) at = i;
    }
    if (at >= 0) hits.push({ id: e.id, name: e.name, text: e.meaning, at });
  }
  return hits.sort((a, b) => a.at - b.at).slice(0, limit).map(({ id, name, text: m }) => ({ id, name, text: m }));
}

/** Danh sach bieu tuong (goi y bam nhanh): [{ id, name, keys }]. */
export const DREAM_SYMBOLS = INDEX.map(({ id, name, keys }) => ({ id, name, keys }));
