// Loai luan giai AI cua POST /api/tarot: Tarot (mac dinh) | Kinh Dich (kind: "iching").
// 1 cho duy nhat quyet dinh: kiem tra du lieu, goi AI, loi nhan theo loai; route chi viec dieu phoi.
import "server-only";
import { parseReading, readTarot } from "./tarot-ai";
import { parseCast, readIching } from "./iching-ai";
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
};

/** body -> { kind, parse(body), read(parsed, opts), offMessage, quotaMessage(limit) }. Kind la -> Tarot. */
export function readingKind(body) {
  const kind = quotaKind(body?.kind);
  const k = KINDS[kind];
  return {
    kind,
    parse: k.parse,
    read: k.read,
    offMessage: k.offMessage,
    quotaMessage: (limit) => `Hôm nay bạn đã dùng hết ${limit} lượt ${k.label} bằng AI miễn phí. Quay lại sau 0 giờ, hoặc nâng cấp VIP để hỏi không giới hạn.`,
  };
}
