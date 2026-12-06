// Kinh Dich: 8 que don (bat quai) + 64 que kep theo thu tu Van Vuong, gieo que 3 dong xu.
// Hao danh tu duoi len (hao 1 = day). Gia tri hao: 6 lao am (dong), 7 thieu duong, 8 thieu am, 9 lao duong (dong).
// Tinh toan tren trinh duyet; server chi dung lai de kiem tra du lieu gui len AI.
import { cryptoInt } from "./tarot";

/** Bat quai: lines tu duoi len (1 = duong). */
export const TRIGRAMS = {
  qian: { name: "Càn", nature: "Thiên", image: "Trời", symbol: "☰", element: "Kim", lines: [1, 1, 1], trait: "cương kiện, sáng tạo, người cha" },
  dui: { name: "Đoài", nature: "Trạch", image: "Đầm", symbol: "☱", element: "Kim", lines: [1, 1, 0], trait: "vui vẻ, ăn nói, thiếu nữ" },
  li: { name: "Ly", nature: "Hỏa", image: "Lửa", symbol: "☲", element: "Hỏa", lines: [1, 0, 1], trait: "sáng suốt, bám dính, trung nữ" },
  zhen: { name: "Chấn", nature: "Lôi", image: "Sấm", symbol: "☳", element: "Mộc", lines: [1, 0, 0], trait: "chấn động, khởi phát, trưởng nam" },
  xun: { name: "Tốn", nature: "Phong", image: "Gió", symbol: "☴", element: "Mộc", lines: [0, 1, 1], trait: "len lỏi, mềm mỏng, trưởng nữ" },
  kan: { name: "Khảm", nature: "Thủy", image: "Nước", symbol: "☵", element: "Thủy", lines: [0, 1, 0], trait: "hiểm trở, chiều sâu, trung nam" },
  gen: { name: "Cấn", nature: "Sơn", image: "Núi", symbol: "☶", element: "Thổ", lines: [0, 0, 1], trait: "dừng lại, vững chãi, thiếu nam" },
  kun: { name: "Khôn", nature: "Địa", image: "Đất", symbol: "☷", element: "Thổ", lines: [0, 0, 0], trait: "nhu thuận, bao dung, người mẹ" },
};

// [so, thuong quai, ha quai, ten, chu Han, y chinh, giai nghia, loi khuyen, muc do]
// muc do: "Đại cát" | "Cát" | "Bình" | "Cẩn trọng" | "Hung"
const RAW = [
  [1, "qian", "qian", "Thuần Càn", "乾", "Sáng tạo – sức mạnh của Trời", "Năng lượng dương cực thịnh, sáng tạo không ngừng như trời vận hành. Thời điểm chủ động khởi xướng, dẫn dắt và theo đuổi mục tiêu lớn.", "Kiên trì, chính trực, tự cường không nghỉ – nhưng đừng kiêu ngạo, rồng bay quá cao sẽ hối.", "Đại cát"],
  [2, "kun", "kun", "Thuần Khôn", "坤", "Nhu thuận – đức của Đất", "Đất bao dung chở muôn vật. Sức mạnh nằm ở sự mềm mỏng, kiên nhẫn và biết đi theo người dẫn đường đúng đắn.", "Đi sau, hỗ trợ, tích lũy; làm việc bền bỉ, đừng tranh làm đầu lúc này.", "Cát"],
  [3, "kan", "zhen", "Thủy Lôi Truân", "屯", "Gian nan buổi đầu", "Như mầm cây đội đất: khởi đầu đầy hỗn loạn và trở ngại nhưng chứa sức sống mạnh mẽ.", "Đừng vội tiến xa; củng cố nền móng, tìm người giúp đỡ, từng bước gỡ rối.", "Cẩn trọng"],
  [4, "gen", "kan", "Sơn Thủy Mông", "蒙", "Non nớt, mông muội", "Suối mới chảy ra dưới chân núi: còn non trẻ, thiếu hiểu biết, cần được khai sáng.", "Khiêm tốn học hỏi, tìm thầy giỏi; hỏi một lần cho thành tâm, đừng hỏi đi hỏi lại.", "Bình"],
  [5, "kan", "qian", "Thủy Thiên Nhu", "需", "Chờ đợi đúng thời", "Mây đã tụ trên trời nhưng mưa chưa rơi. Thành công sẽ đến nếu biết chờ và chuẩn bị.", "Kiên nhẫn, giữ niềm tin, ăn uống nghỉ ngơi dưỡng sức; đừng mạo hiểm vượt sông lúc này.", "Cát"],
  [6, "qian", "kan", "Thiên Thủy Tụng", "訟", "Tranh chấp, kiện tụng", "Trời đi lên, nước chảy xuống – hai bên trái ngược sinh tranh cãi.", "Nhường một bước, tìm người trung gian công tâm; kiện tới cùng thì dù thắng cũng thiệt.", "Cẩn trọng"],
  [7, "kun", "kan", "Địa Thủy Sư", "師", "Quân đội, kỷ luật", "Nước ngầm dưới đất – sức mạnh tập thể cần được tổ chức chặt chẽ và người cầm quân chính trực.", "Lập kế hoạch rõ ràng, giữ kỷ luật, chọn đúng người dẫn dắt; hành động vì chính nghĩa.", "Bình"],
  [8, "kan", "kun", "Thủy Địa Tỷ", "比", "Thân cận, liên kết", "Nước trên mặt đất hòa vào nhau. Thời điểm kết nối, hợp tác, tìm đồng minh.", "Chủ động gắn kết với người cùng chí hướng; đến muộn sẽ lỡ cơ hội.", "Cát"],
  [9, "xun", "qian", "Phong Thiên Tiểu Súc", "小畜", "Tích lũy nhỏ, bị kìm", "Gió thổi trên trời, mây dày mà chưa mưa – sức mạnh bị kiềm chế tạm thời.", "Tích tiểu thành đại, trau dồi bản thân, mềm mỏng thuyết phục thay vì cưỡng ép.", "Bình"],
  [10, "qian", "dui", "Thiên Trạch Lý", "履", "Dẫm đuôi hổ – lễ độ", "Đi sau hổ mà không bị cắn nhờ biết lễ độ, cẩn trọng từng bước.", "Cư xử đúng mực, biết vị trí của mình; hoàn cảnh nguy hiểm vẫn qua được nếu khéo léo.", "Bình"],
  [11, "kun", "qian", "Địa Thiên Thái", "泰", "Thông suốt, hanh thông", "Trời đất giao hòa, trên dưới đồng lòng. Giai đoạn thuận lợi, mọi việc trôi chảy.", "Tận dụng thời vận để xây dựng, nhưng đề phòng tự mãn – thái cực rồi bĩ lai.", "Đại cát"],
  [12, "qian", "kun", "Thiên Địa Bĩ", "否", "Bế tắc, không thông", "Trời đất không giao, trên dưới cách biệt. Kẻ tiểu nhân lấn lướt, việc khó thành.", "Giữ mình, thu liễm, đừng ham danh lợi; kiên nhẫn chờ bĩ cực thái lai.", "Hung"],
  [13, "qian", "li", "Thiên Hỏa Đồng Nhân", "同人", "Đồng lòng với người", "Lửa bốc lên hòa với trời – cùng chung lý tưởng, đoàn kết rộng rãi.", "Hợp tác công khai, minh bạch, bỏ qua phe phái nhỏ để cùng làm việc lớn.", "Cát"],
  [14, "li", "qian", "Hỏa Thiên Đại Hữu", "大有", "Sở hữu lớn, thịnh vượng", "Mặt trời rực rỡ trên cao soi khắp nơi – thành quả dồi dào, được nhiều người quý.", "Chia sẻ, khiêm nhường khi giàu có; trừ ác dương thiện để giữ phúc lâu dài.", "Đại cát"],
  [15, "kun", "gen", "Địa Sơn Khiêm", "謙", "Khiêm tốn", "Núi cao ẩn dưới đất – người có tài mà khiêm nhường thì việc gì cũng thuận.", "Hạ mình, lắng nghe, bớt chỗ thừa bù chỗ thiếu; khiêm tốn sẽ được nâng đỡ.", "Đại cát"],
  [16, "zhen", "kun", "Lôi Địa Dự", "豫", "Vui vẻ, chuẩn bị", "Sấm vang trên đất, vạn vật bừng tỉnh – niềm hứng khởi lan tỏa, thuận lợi để khởi sự.", "Truyền cảm hứng, chuẩn bị chu đáo; vui nhưng đừng sa đà hưởng lạc.", "Cát"],
  [17, "dui", "zhen", "Trạch Lôi Tùy", "隨", "Thuận theo", "Sấm ẩn trong đầm – biết theo thời, theo người đúng để được theo lại.", "Linh hoạt thích nghi, theo điều chính đáng; tối thì nghỉ ngơi, đúng lúc thì thay đổi.", "Cát"],
  [18, "gen", "xun", "Sơn Phong Cổ", "蠱", "Sửa chữa đổ nát", "Gió quẩn dưới núi, đồ để lâu sinh sâu mọt – việc cũ hư hỏng cần chấn chỉnh.", "Mạnh dạn sửa sai, xử lý tồn đọng; suy xét kỹ trước và sau khi làm.", "Bình"],
  [19, "kun", "dui", "Địa Trạch Lâm", "臨", "Tiến đến, lớn mạnh", "Đất ở trên đầm – thời vận đang đến gần, năng lượng tăng trưởng.", "Chủ động nắm cơ hội, quan tâm người dưới; nhớ rằng thịnh rồi sẽ suy.", "Cát"],
  [20, "xun", "kun", "Phong Địa Quán", "觀", "Quan sát, chiêm nghiệm", "Gió thổi khắp mặt đất – nhìn rộng, xem xét kỹ trước khi hành động, và làm gương cho người.", "Lùi lại quan sát toàn cảnh, tự soi xét bản thân; chưa phải lúc ra tay.", "Bình"],
  [21, "li", "zhen", "Hỏa Lôi Phệ Hạp", "噬嗑", "Cắn vỡ trở ngại", "Có vật chắn giữa miệng phải cắn mới hợp được – cần quyết liệt loại bỏ chướng ngại.", "Rõ ràng, dứt khoát, công minh; xử lý tận gốc vấn đề thay vì né tránh.", "Bình"],
  [22, "gen", "li", "Sơn Hỏa Bí", "賁", "Trang sức, vẻ ngoài", "Lửa dưới chân núi soi sáng cảnh đẹp – vẻ ngoài đẹp đẽ, nghệ thuật, lễ nghi.", "Chăm chút hình thức vừa phải nhưng đừng quên thực chất; việc nhỏ thì tốt.", "Bình"],
  [23, "gen", "kun", "Sơn Địa Bác", "剝", "Bóc mòn, suy thoái", "Núi bị bào mòn sụp xuống đất – thế suy, tiểu nhân lấn át, nền tảng lung lay.", "Đừng hành động lớn; giữ gốc, bảo toàn lực lượng, đợi thời thay đổi.", "Hung"],
  [24, "kun", "zhen", "Địa Lôi Phục", "復", "Trở lại, phục hồi", "Sấm nằm trong lòng đất – dương khí bắt đầu quay về sau đông lạnh.", "Làm lại từ đầu, sửa lỗi sớm; mọi thứ hồi phục từ từ, đừng nóng vội.", "Cát"],
  [25, "qian", "zhen", "Thiên Lôi Vô Vọng", "无妄", "Chân thật, không vọng động", "Sấm vang dưới trời, vạn vật theo lẽ tự nhiên – sống thật thì tốt, mưu toan thì gặp họa bất ngờ.", "Thuận tự nhiên, ngay thẳng, không tính toán vụ lợi; chấp nhận điều bất ngờ.", "Bình"],
  [26, "gen", "qian", "Sơn Thiên Đại Súc", "大畜", "Tích lũy lớn", "Trời nằm trong núi – tích trữ sức mạnh, kiến thức, đức hạnh to lớn.", "Học hỏi không ngừng, giữ lực chờ thời; khi đủ rồi thì mạnh dạn làm việc lớn.", "Cát"],
  [27, "gen", "zhen", "Sơn Lôi Di", "頤", "Nuôi dưỡng", "Hình cái miệng: trên núi dừng, dưới sấm động – chuyện ăn uống, lời nói, nuôi thân và nuôi người.", "Cẩn trọng lời ăn tiếng nói, chăm sóc sức khỏe; nuôi điều tốt trong mình.", "Bình"],
  [28, "dui", "xun", "Trạch Phong Đại Quá", "大過", "Quá tải, quá mức", "Nước đầm ngập cây – cột nhà cong vì gánh nặng, tình thế vượt quá sức chịu.", "Hành động phi thường nhưng mềm dẻo; giảm tải, tìm điểm tựa trước khi gãy.", "Cẩn trọng"],
  [29, "kan", "kan", "Thuần Khảm", "坎", "Hiểm trở chồng chất", "Nước chồng lên nước – hiểm nạn liên tiếp, như rơi vào vực sâu.", "Giữ lòng thành, kiên định như nước chảy không ngừng; học từ nguy hiểm để vượt qua.", "Hung"],
  [30, "li", "li", "Thuần Ly", "離", "Sáng rực, nương tựa", "Lửa nối lửa – trí tuệ sáng suốt, nhưng lửa cần bám vào vật mới cháy được.", "Dựa vào điều chính đáng, giữ sự mềm mỏng; tỏa sáng mà không thiêu đốt.", "Cát"],
  [31, "dui", "gen", "Trạch Sơn Hàm", "咸", "Cảm ứng, rung động", "Đầm trên núi, âm dương cảm ứng – tình cảm chân thành, sức hút lẫn nhau.", "Mở lòng, lắng nghe bằng sự rỗng rang; tình duyên và hợp tác thuận lợi.", "Cát"],
  [32, "zhen", "xun", "Lôi Phong Hằng", "恆", "Bền lâu, kiên định", "Sấm gió luôn đi cùng nhau – sự bền bỉ, chung thủy, giữ đạo lâu dài.", "Kiên trì với con đường đã chọn, giữ nguyên tắc nhưng biết điều chỉnh cách làm.", "Cát"],
  [33, "qian", "gen", "Thiên Sơn Độn", "遯", "Lui ẩn đúng lúc", "Núi dưới trời, tiểu nhân lên thế – người khôn biết rút lui để bảo toàn.", "Lùi một bước không phải thua; tránh xung đột, giữ khoảng cách, chờ thời.", "Bình"],
  [34, "zhen", "qian", "Lôi Thiên Đại Tráng", "大壯", "Mạnh mẽ cường thịnh", "Sấm vang trên trời – sức mạnh lớn, khí thế hừng hực.", "Mạnh mà phải chính; đừng húc bừa như dê đực vào hàng rào.", "Cát"],
  [35, "li", "kun", "Hỏa Địa Tấn", "晉", "Tiến lên, thăng tiến", "Mặt trời mọc trên mặt đất – sáng dần, thăng tiến, được trọng dụng.", "Tỏa sáng năng lực, chủ động tiến lên; giữ đức sáng để được tin dùng.", "Đại cát"],
  [36, "kun", "li", "Địa Hỏa Minh Di", "明夷", "Ánh sáng bị che", "Mặt trời lặn vào lòng đất – người hiền bị tổn hại, thời u tối.", "Giấu tài, giữ chí trong lòng; kiên nhẫn chịu khó, đừng phô trương lúc này.", "Hung"],
  [37, "xun", "li", "Phong Hỏa Gia Nhân", "家人", "Người nhà, gia đạo", "Gió sinh từ lửa – gia đình, nội bộ, mỗi người đúng vai trò thì nhà yên.", "Chăm lo gia đình và nội bộ, lời nói có thực, việc làm có nề nếp.", "Cát"],
  [38, "li", "dui", "Hỏa Trạch Khuê", "睽", "Chia lìa, trái ngược", "Lửa bốc lên, nước đầm chảy xuống – bất đồng, mỗi người một hướng.", "Tìm điểm chung trong khác biệt; việc nhỏ vẫn thành, tránh việc lớn cần đồng lòng.", "Cẩn trọng"],
  [39, "kan", "gen", "Thủy Sơn Kiển", "蹇", "Trở ngại, khó đi", "Nước trước mặt, núi sau lưng – tiến thoái lưỡng nan.", "Dừng lại tự xét mình, tìm người giúp; đi đường vòng thay vì đâm đầu vào núi.", "Hung"],
  [40, "zhen", "kan", "Lôi Thủy Giải", "解", "Giải tỏa, thoát nạn", "Sấm mưa làm tan băng giá – khó khăn được tháo gỡ, căng thẳng qua đi.", "Hành động nhanh khi cơ hội đến, tha thứ lỗi cũ và trở lại nhịp bình thường.", "Cát"],
  [41, "gen", "dui", "Sơn Trạch Tổn", "損", "Giảm bớt", "Đầm dưới núi tự hạ mình để núi cao thêm – bớt cái thừa, hy sinh để được lâu dài.", "Tiết giảm chi tiêu, bỏ thói xấu, cho đi chân thành; mất nhỏ được lớn.", "Bình"],
  [42, "xun", "zhen", "Phong Lôi Ích", "益", "Tăng thêm, lợi ích", "Gió sấm hỗ trợ nhau – trên bớt cho dưới, mọi người cùng được lợi.", "Thời điểm tốt để đầu tư, học hỏi, làm việc thiện; thấy điều hay thì theo ngay.", "Đại cát"],
  [43, "dui", "qian", "Trạch Thiên Quải", "夬", "Quyết đoán", "Nước đầm dâng lên tận trời – đến lúc dứt khoát loại bỏ cái xấu.", "Công khai, quyết đoán nhưng không bạo lực; nói rõ ràng rồi hành động.", "Bình"],
  [44, "qian", "xun", "Thiên Phong Cấu", "姤", "Gặp gỡ bất ngờ", "Gió thổi dưới trời gặp muôn vật – cuộc gặp bất ngờ, cám dỗ len lỏi từ nhỏ.", "Cẩn trọng với người/việc mới hấp dẫn quá mức; ngăn điều xấu từ khi còn nhỏ.", "Cẩn trọng"],
  [45, "dui", "kun", "Trạch Địa Tụy", "萃", "Tụ họp", "Nước đầm tụ trên đất – hội tụ người tài, của cải, sức mạnh.", "Kết nối cộng đồng, tổ chức sự kiện; chuẩn bị đề phòng biến cố khi đông người.", "Cát"],
  [46, "kun", "xun", "Địa Phong Thăng", "升", "Đi lên từng bước", "Cây mọc từ lòng đất vươn lên – thăng tiến vững chắc, từ thấp lên cao.", "Nỗ lực đều đặn, tìm người có tầm giúp đỡ; tiến về phía nam (sáng sủa).", "Đại cát"],
  [47, "dui", "kan", "Trạch Thủy Khốn", "困", "Khốn cùng", "Đầm cạn nước – kiệt sức, bị vây hãm, nói ít người tin.", "Giữ vững chí hướng, nói ít làm nhiều; nghịch cảnh là lúc rèn bản lĩnh.", "Hung"],
  [48, "kan", "xun", "Thủy Phong Tỉnh", "井", "Cái giếng", "Gàu múc nước giếng – nguồn nuôi dưỡng không cạn, làng đổi mà giếng không đổi.", "Trau dồi giá trị cốt lõi, chia sẻ cho người; bảo dưỡng nguồn lực đang có.", "Bình"],
  [49, "dui", "li", "Trạch Hỏa Cách", "革", "Cải cách, thay đổi", "Lửa trong đầm, nước lửa diệt nhau – cũ phải đổi mới, như rắn lột da.", "Đổi mới đúng thời điểm và được lòng người; chuẩn bị kỹ rồi hãy thay đổi.", "Cát"],
  [50, "li", "xun", "Hỏa Phong Đỉnh", "鼎", "Cái vạc – tạo dựng mới", "Gỗ nuôi lửa nấu vạc – chuyển hóa, nuôi dưỡng nhân tài, xác lập trật tự mới.", "Củng cố vị trí, trọng dụng người giỏi; biến nguyên liệu thô thành giá trị.", "Đại cát"],
  [51, "zhen", "zhen", "Thuần Chấn", "震", "Sấm động", "Sấm nối sấm – biến động bất ngờ làm kinh hãi, nhưng sau đó cười nói.", "Bình tĩnh trước cú sốc, tự xét mình; sợ hãi đúng lúc giúp tránh họa lớn.", "Bình"],
  [52, "gen", "gen", "Thuần Cấn", "艮", "Dừng lại, tĩnh", "Núi nối núi – tĩnh lặng, biết dừng đúng chỗ.", "Dừng lại khi cần, thiền định, không nghĩ vượt quá vị trí của mình.", "Bình"],
  [53, "xun", "gen", "Phong Sơn Tiệm", "漸", "Tiến dần", "Cây trên núi lớn chậm mà chắc – tiến từng bước theo trình tự, như hôn nhân đúng lễ.", "Đừng đốt cháy giai đoạn; từ từ mà bền vững, nhất là chuyện tình cảm.", "Cát"],
  [54, "zhen", "dui", "Lôi Trạch Quy Muội", "歸妹", "Em gái về nhà chồng", "Sấm trên đầm – quan hệ không đúng vị thế, hấp tấp vì cảm xúc.", "Biết thân phận, đừng nóng vội; xét kỹ hậu quả lâu dài trước khi cam kết.", "Cẩn trọng"],
  [55, "zhen", "li", "Lôi Hỏa Phong", "豐", "Thịnh lớn, đỉnh cao", "Sấm chớp cùng đến – sung túc rực rỡ như mặt trời giữa trưa.", "Tận hưởng và tận dụng đỉnh cao, nhưng nhớ mặt trời đứng bóng rồi sẽ xế.", "Cát"],
  [56, "li", "gen", "Hỏa Sơn Lữ", "旅", "Lữ khách", "Lửa cháy trên núi, lướt qua không ở lâu – xa nhà, tạm bợ, đi đây đó.", "Khiêm nhường, cẩn trọng nơi đất khách; việc nhỏ thì thuận, đừng ôm việc lớn.", "Bình"],
  [57, "xun", "xun", "Thuần Tốn", "巽", "Thuận nhập, len lỏi", "Gió nối gió – mềm mỏng mà thấm sâu, ảnh hưởng từ từ.", "Kiên nhẫn thuyết phục, lặp lại đều đặn; theo người có tầm nhìn.", "Bình"],
  [58, "dui", "dui", "Thuần Đoài", "兌", "Vui vẻ, giao tiếp", "Hai đầm nối nhau – niềm vui, trao đổi, bạn bè cùng học tập.", "Giao tiếp chân thành, vui mà có chừng mực; cẩn thận lời ngon ngọt.", "Cát"],
  [59, "xun", "kan", "Phong Thủy Hoán", "渙", "Tan rã, lan tỏa", "Gió thổi trên nước làm tan băng – xua tan cố chấp, hóa giải chia rẽ.", "Buông bỏ cái tôi, kết nối lại mọi người bằng niềm tin chung.", "Bình"],
  [60, "kan", "dui", "Thủy Trạch Tiết", "節", "Tiết chế", "Đầm chứa nước có giới hạn – biết đủ, đặt giới hạn hợp lý.", "Lập kỷ luật, tiết kiệm, nhưng đừng khắt khe đến mức khổ mình.", "Bình"],
  [61, "xun", "dui", "Phong Trạch Trung Phu", "中孚", "Thành tín từ tâm", "Gió lướt trên đầm, lòng trống mà thành – chân thành cảm hóa được cả heo cá.", "Giữ chữ tín, nói thật, lấy tâm đối đãi; vượt khó nhờ niềm tin.", "Cát"],
  [62, "zhen", "gen", "Lôi Sơn Tiểu Quá", "小過", "Vượt mức nhỏ", "Chim bay không nên lên cao – việc nhỏ được, việc lớn không nên.", "Khiêm tốn, chú ý chi tiết, hành xử thận trọng hơn mức bình thường một chút.", "Bình"],
  [63, "kan", "li", "Thủy Hỏa Ký Tế", "既濟", "Đã hoàn thành", "Nước trên lửa, mọi thứ đúng vị trí – đã xong, nhưng trật tự dễ đảo lộn.", "Giữ gìn thành quả, đề phòng sơ suất cuối; đầu tốt mà cuối dễ loạn.", "Cát"],
  [64, "li", "kan", "Hỏa Thủy Vị Tế", "未濟", "Chưa hoàn thành", "Lửa trên nước, chưa giao nhau – sắp tới đích nhưng chưa xong, như cáo con gần qua sông.", "Thận trọng ở bước cuối, phân định rõ ràng; hy vọng còn rộng mở.", "Bình"],
];

export const HEXAGRAMS = RAW.map(([number, upper, lower, name, han, gist, meaning, advice, luck]) => ({
  number, upper, lower, name, han, gist, meaning, advice, luck,
  lines: [...TRIGRAMS[lower].lines, ...TRIGRAMS[upper].lines], // tu duoi len
}));

const BY_LINES = new Map(HEXAGRAMS.map((h) => [h.lines.join(""), h]));
/** lines: 6 so 0/1 tu duoi len -> que. */
export const hexagramOf = (lines) => BY_LINES.get(lines.join("")) || null;
export const findHexagram = (n) => HEXAGRAMS[n - 1] || null;

/** Y nghia vi tri hao (1..6) khi hao dong. */
export const LINE_POSITION = [
  "Sơ hào – khởi đầu, nền móng: mọi thứ mới manh nha, chưa nên vội.",
  "Nhị hào – trung tâm nội quái: giữ đạo trung, hợp tác, được người trên để ý.",
  "Tam hào – ranh giới trong/ngoài: dễ quá đà, nhiều rủi ro, cần cẩn trọng.",
  "Tứ hào – gần ngôi tôn: thận trọng lời nói, vai trò phụ tá, cân nhắc tiến lui.",
  "Ngũ hào – ngôi tôn, trung chính: thời điểm phát huy vai trò dẫn dắt.",
  "Thượng hào – cực điểm: vật cực tất phản, biết dừng, biết buông.",
];

export const LINE_NAMES = { 6: "Lão âm (động)", 7: "Thiếu dương", 8: "Thiếu âm", 9: "Lão dương (động)" };
export const isYang = (v) => v === 7 || v === 9;
export const isMoving = (v) => v === 6 || v === 9;

/** 1 lan tung 3 dong xu: mat ngua (chu) = 3, mat sap = 2 -> [coins, tong 6..9]. */
export function tossCoins(rng = cryptoInt) {
  const coins = [rng(2), rng(2), rng(2)].map((x) => (x ? 3 : 2));
  return { coins, value: coins[0] + coins[1] + coins[2] };
}

/** Gieo 6 hao (duoi len): [{ coins, value }]. */
export const castLines = (rng = cryptoInt) => Array.from({ length: 6 }, () => tossCoins(rng));

/**
 * Doc que tu 6 gia tri hao (duoi len): que chu, que bien (neu co hao dong), que ho, cac hao dong.
 * Tra null neu du lieu sai.
 */
export function readCast(values) {
  if (!Array.isArray(values) || values.length !== 6 || !values.every((v) => v >= 6 && v <= 9 && Number.isInteger(v))) return null;
  const base = values.map((v) => (isYang(v) ? 1 : 0));
  const moving = values.map((v, i) => (isMoving(v) ? i + 1 : 0)).filter(Boolean);
  const changed = values.map((v) => (v === 9 ? 0 : v === 6 ? 1 : isYang(v) ? 1 : 0));
  const primary = hexagramOf(base);
  const nuclear = hexagramOf([base[1], base[2], base[3], base[2], base[3], base[4]]);
  const relating = moving.length ? hexagramOf(changed) : null;
  return { values, primary, relating, nuclear, moving };
}

/** Huong dan doc theo so hao dong (gian luoc theo Chu Hi). */
export function readingFocus({ moving, primary, relating }) {
  const n = moving.length;
  if (n === 0) return `Không có hào động – đọc lời quẻ ${primary.name}: tình thế ổn định, ý quẻ chủ là trọng tâm.`;
  if (n === 1) return `1 hào động (hào ${moving[0]}) – đây là điểm mấu chốt của sự việc; xem thêm quẻ biến ${relating.name} để biết xu hướng.`;
  if (n <= 3) return `${n} hào động – sự việc đang chuyển mạnh; quẻ chủ là hiện tại, quẻ biến ${relating.name} là kết cục.`;
  if (n < 6) return `${n} hào động – thay đổi gần như toàn diện; nên lấy quẻ biến ${relating.name} làm trọng tâm.`;
  return `Cả 6 hào đều động – tình thế đảo chiều hoàn toàn, quẻ biến ${relating.name} quyết định kết quả.`;
}
