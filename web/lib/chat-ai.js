// Chat AI (CHI server): tro chuyen nhieu luot, chon model mien phi cua Tokns (GPT-6 Luna · Claude Haiku 5.5 ·
// DeepSeek V4.1 Flash · GLM 5.3 Flash) hoac "Tu dong". Tokns loi / het luot -> lop AI chuyen Gemini -> OpenRouter.
// Lich su hoi thoai do CLIENT gui len moi lan (cat theo so luot + do dai) - may chu KHONG luu gi.
import "server-only";
import { AiError, aiChat } from "./ai";
import { FREE_IDS, FREE_MODELS } from "./tokns";
import { TarotInputError } from "./tarot-ai";
import { keepLines } from "./write-ai";

export const CHAT_MODELS = Object.freeze([{ id: "auto", label: "Tự động" }, ...FREE_MODELS.map(({ id, label }) => ({ id, label }))]);
export const CHAT_LIMITS = Object.freeze({ turns: 16, perMessage: 4000, total: 14_000, reply: 12_000 });

/**
 * body { messages: [{ role: "user" | "assistant", content }], model? } -> { messages, model }.
 * Giu toi da 16 tin gan nhat va tong 14.000 ky tu (bo tin CU truoc); tin cuoi phai la cua nguoi dung.
 */
export function parseChat(body) {
  const raw = Array.isArray(body?.messages) ? body.messages.slice(-40) : [];
  const list = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => ({ role: m.role, content: keepLines(m.content, CHAT_LIMITS.perMessage) }))
    .filter((m) => m.content)
    // gop tin lien tiep cung vai (gui loi roi gui tiep) -> xen ke user / assistant (mot so model bat buoc)
    .reduce((acc, m) => {
      const prev = acc[acc.length - 1];
      if (prev && prev.role === m.role) prev.content = `${prev.content}\n\n${m.content}`.slice(-CHAT_LIMITS.perMessage);
      else acc.push({ ...m });
      return acc;
    }, []);
  const last = list[list.length - 1];
  if (!last || last.role !== "user") throw new TarotInputError("Nhập câu hỏi trước đã");
  if (typeof raw[raw.length - 1]?.content === "string" && raw[raw.length - 1].content.trim().length > CHAT_LIMITS.perMessage) {
    throw new TarotInputError(`Tin nhắn dài quá – tối đa ${CHAT_LIMITS.perMessage.toLocaleString("vi-VN")} ký tự`);
  }
  const kept = [];
  let total = 0;
  for (let i = list.length - 1; i >= 0 && kept.length < CHAT_LIMITS.turns; i -= 1) {
    total += list[i].content.length;
    if (total > CHAT_LIMITS.total && kept.length) break;
    kept.unshift(list[i]);
  }
  while (kept.length && kept[0].role !== "user") kept.shift(); // mo dau bang nguoi dung (mot so model bat buoc)
  const model = FREE_IDS.includes(body?.model) ? body.model : "auto";
  return { messages: kept, model };
}

const SYSTEM = [
  "Bạn là trợ lý AI thân thiện trên \"Website của Trọng Đại\".",
  "Trả lời bằng ngôn ngữ người dùng đang dùng (mặc định tiếng Việt có dấu), rõ ràng, đúng trọng tâm, không bịa thông tin;",
  "không chắc thì nói không chắc. Có thể dùng gạch đầu dòng, hạn chế markdown phức tạp (không bảng, không HTML).",
  "Từ chối nội dung lừa đảo, thù ghét, người lớn, hướng dẫn gây hại hoặc xâm phạm quyền riêng tư người khác.",
].join(" ");

/** Ten hien thi cua model da tra loi (ID Tokns -> ten than thien; nha cung cap khac -> "Gemini" / "OpenRouter"). */
export function modelLabel(provider, model) {
  if (provider === "tokns") {
    const s = String(model || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    return FREE_MODELS.find((m) => m.match(s))?.label || String(model || "Tokns").slice(0, 60);
  }
  return provider === "gemini" ? "Gemini (dự phòng)" : provider === "openrouter" ? "OpenRouter (dự phòng)" : "AI";
}

export async function readChat(c, { fetchImpl = fetch, timeoutMs = 32_000 } = {}) {
  const r = await aiChat({
    messages: [{ role: "system", content: SYSTEM }, ...c.messages],
    toknsModel: c.model === "auto" ? "" : c.model,
    temperature: 0.7,
    maxTokens: 1500,
    timeoutMs,
    fetchImpl,
  });
  const text = keepLines(r.content, CHAT_LIMITS.reply);
  if (!text) throw new AiError("AI trả nội dung rỗng", "ai_empty");
  return { reading: { text, model: modelLabel(r.provider, r.model), provider: r.provider === "tokns" ? "Tokns" : r.provider === "gemini" ? "Gemini" : "OpenRouter" }, model: r.model };
}
