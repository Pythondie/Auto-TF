// Loai AI cua POST /api/tarot: Tarot (mac dinh) | Kinh Dich | Giai mong | Hop tuoi | Xem ngay | AI viet | Chat AI.
// 1 cho duy nhat quyet dinh: kiem tra du lieu, goi AI, loi nhan + gioi han theo loai; route chi viec dieu phoi.
import "server-only";
import { parseReading, readTarot } from "./tarot-ai";
import { parseCast, readIching } from "./iching-ai";
import { parseDay, parseDream, parseMatch, readDay, readDream, readMatch } from "./huyen-ai";
import { parseWrite, readWrite } from "./write-ai";
import { CHAT_MAX_BODY, parseChat, readChat } from "./chat-ai";
import { quotaKind } from "./tarot-quota";

const KINDS = {
  tarot: {
    parse: parseReading,
    read: readTarot,
    offMessage: "AI luận giải đang tạm tắt – bạn vẫn xem được giải nghĩa từng lá bên dưới.",
    label: "luận giải Tarot",
  },
  iching: {
    parse: parseCast,
    read: readIching,
    offMessage: "AI luận giải đang tạm tắt – bạn vẫn xem được lời quẻ bên dưới.",
    label: "luận quẻ Kinh Dịch",
  },
  dream: {
    parse: parseDream,
    read: readDream,
    offMessage: "AI giải mộng đang tạm tắt – bạn vẫn xem được nghĩa các biểu tượng bên dưới.",
    label: "giải mộng",
  },
  match: {
    parse: parseMatch,
    read: readMatch,
    offMessage: "AI đang tạm tắt – bạn vẫn xem được điểm hợp tuổi chi tiết bên dưới.",
    label: "luận hợp tuổi",
  },
  day: {
    parse: parseDay,
    read: readDay,
    offMessage: "AI đang tạm tắt – bạn vẫn xem được chi tiết ngày bên dưới.",
    label: "xem ngày",
  },
  write: {
    parse: parseWrite,
    read: readWrite,
    offMessage: "AI viết đang tạm tắt – thử lại sau nhé.",
    label: "AI viết",
    maxBody: 32 * 1024,
    humor: false,
    busy: (m) => `Bạn viết hơi dồn dập – nghỉ tay ${m} phút rồi thử lại nhé.`,
  },
  chat: {
    parse: parseChat,
    read: readChat,
    offMessage: "Chat AI đang tạm tắt – thử lại sau nhé.",
    label: "Chat AI",
    maxBody: CHAT_MAX_BODY, // co the kem anh / PDF (client da nen)
    humor: false,
    busy: (m) => `Bạn nhắn hơi nhanh – nghỉ ${m} phút rồi nhắn tiếp nhé.`,
  },
};

/** body -> { kind, parse(body), read(parsed, opts), offMessage, quotaMessage(limit), maxBody, humor, busy }. Kind la -> Tarot. */
export function readingKind(body) {
  const kind = quotaKind(body?.kind);
  const k = KINDS[kind];
  return {
    kind,
    parse: k.parse,
    read: k.read,
    offMessage: k.offMessage,
    maxBody: k.maxBody || 4 * 1024,
    humor: k.humor !== false,
    busy: k.busy || ((m) => `Bạn hỏi hơi dồn dập – tĩnh tâm ${m} phút rồi ${kind === "tarot" ? "rút" : "hỏi"} tiếp nhé.`),
    quotaMessage: (limit) => `Hôm nay bạn đã dùng hết ${limit} lượt ${k.label} bằng AI miễn phí. Quay lại sau 0 giờ, hoặc đăng ký tài khoản (được admin duyệt) để dùng không giới hạn.`,
  };
}
