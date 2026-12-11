// Danh muc nguon playlist kenh TV (Multi-Playlist Aggregator) - NGUON DUY NHAT, dung chung client + server.
// Playlist CONG KHAI tai THANG tu GitHub Pages / jsDelivr / raw GitHub (CORS *) tren trinh duyet -> 0 byte qua Vercel.
// Them / bot nguon: chi sua file nay. Thu tu = do uu tien hien thi (kenh Viet Nam len dau).

export interface ChannelSource {
  /** id on dinh (luu trong localStorage cua nguoi dung - KHONG doi). */
  id: string;
  provider: "iptv-org" | "Free-TV";
  label: string;
  /** Nhom hien trong bang chon nguon. */
  section: string;
  /** The loai mac dinh khi playlist khong ghi (vd. danh sach theo quoc gia cua Free-TV). */
  group?: string;
  /** Mirror theo thu tu uu tien: mirror dau loi / qua 8 giay thi thu mirror sau. */
  mirrors: string[];
}

const IPTV_ORG = (path: string): string[] => [
  `https://iptv-org.github.io/iptv/${path}`,
  `https://cdn.jsdelivr.net/gh/iptv-org/iptv@gh-pages/${path}`,
  `https://raw.githubusercontent.com/iptv-org/iptv/gh-pages/${path}`,
];
const FREE_TV = (file: string): string[] => [
  `https://cdn.jsdelivr.net/gh/Free-TV/IPTV@master/playlists/${file}`,
  `https://raw.githubusercontent.com/Free-TV/IPTV/master/playlists/${file}`,
];

export const SOURCES: readonly ChannelSource[] = [
  { id: "iptv-vn", provider: "iptv-org", label: "Việt Nam", section: "Việt Nam", mirrors: [...IPTV_ORG("countries/vn.m3u"), "https://cdn.jsdelivr.net/gh/iptv-org/iptv@master/streams/vn.m3u"] },
  { id: "iptv-vie", provider: "iptv-org", label: "Tiếng Việt", section: "Việt Nam", mirrors: IPTV_ORG("languages/vie.m3u") },
  { id: "iptv-movies", provider: "iptv-org", label: "Phim", section: "Thể loại", group: "Phim", mirrors: IPTV_ORG("categories/movies.m3u") },
  { id: "iptv-series", provider: "iptv-org", label: "Phim bộ", section: "Thể loại", group: "Phim bộ", mirrors: IPTV_ORG("categories/series.m3u") },
  { id: "iptv-animation", provider: "iptv-org", label: "Hoạt hình", section: "Thể loại", group: "Hoạt hình", mirrors: IPTV_ORG("categories/animation.m3u") },
  { id: "iptv-kids", provider: "iptv-org", label: "Thiếu nhi", section: "Thể loại", group: "Thiếu nhi", mirrors: IPTV_ORG("categories/kids.m3u") },
  { id: "iptv-classic", provider: "iptv-org", label: "Kinh điển", section: "Thể loại", group: "Kinh điển", mirrors: IPTV_ORG("categories/classic.m3u") },
  { id: "iptv-music", provider: "iptv-org", label: "Âm nhạc", section: "Thể loại", group: "Âm nhạc", mirrors: IPTV_ORG("categories/music.m3u") },
  { id: "iptv-news", provider: "iptv-org", label: "Tin tức", section: "Thể loại", group: "Tin tức", mirrors: IPTV_ORG("categories/news.m3u") },
  { id: "iptv-documentary", provider: "iptv-org", label: "Tài liệu", section: "Thể loại", group: "Tài liệu", mirrors: IPTV_ORG("categories/documentary.m3u") },
  { id: "iptv-sea", provider: "iptv-org", label: "Đông Nam Á", section: "Quốc tế", mirrors: IPTV_ORG("regions/sea.m3u") },
  { id: "iptv-eas", provider: "iptv-org", label: "Đông Á", section: "Quốc tế", mirrors: IPTV_ORG("regions/eas.m3u") },
  { id: "ftv-movies", provider: "Free-TV", label: "Phim (VOD)", section: "Free-TV", group: "Phim", mirrors: FREE_TV("playlist_zz_movies.m3u8") },
  { id: "ftv-docs", provider: "Free-TV", label: "Tài liệu", section: "Free-TV", group: "Tài liệu", mirrors: FREE_TV("playlist_zz_documentaries_en.m3u8") },
  { id: "ftv-music", provider: "Free-TV", label: "Âm nhạc", section: "Free-TV", group: "Âm nhạc", mirrors: FREE_TV("playlist_zz_music_en.m3u8") },
  { id: "ftv-news", provider: "Free-TV", label: "Tin tức", section: "Free-TV", group: "Tin tức", mirrors: FREE_TV("playlist_zz_news_en.m3u8") },
  { id: "ftv-korea", provider: "Free-TV", label: "Hàn Quốc", section: "Free-TV", mirrors: FREE_TV("playlist_korea.m3u8") },
  { id: "ftv-japan", provider: "Free-TV", label: "Nhật Bản", section: "Free-TV", mirrors: FREE_TV("playlist_japan.m3u8") },
  { id: "ftv-china", provider: "Free-TV", label: "Trung Quốc", section: "Free-TV", mirrors: FREE_TV("playlist_china.m3u8") },
  { id: "ftv-taiwan", provider: "Free-TV", label: "Đài Loan", section: "Free-TV", mirrors: FREE_TV("playlist_taiwan.m3u8") },
  { id: "ftv-hk", provider: "Free-TV", label: "Hồng Kông", section: "Free-TV", mirrors: FREE_TV("playlist_hong_kong.m3u8") },
  { id: "ftv-india", provider: "Free-TV", label: "Ấn Độ", section: "Free-TV", mirrors: FREE_TV("playlist_india.m3u8") },
];
export const DEFAULT_SOURCES: string[] = SOURCES.map((s) => s.id);
