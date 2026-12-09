// Khoi 6 "Huong dan / giai thich" (spec v5 3.3): 300-500 chu RIENG cho tung LOAI trang (vang mieng khac vang nhan,
// ty gia chuyen khoan khac tien mat, lai suat tai quay khac online). Duoc tai dung trong cung loai, khac nhau giua cac
// loai. Kien thuc chung, khong chua so lieu thi truong (so lieu luon nam o khoi bang / phan tich, lay tu nguon).

export type GuideKind = "gold-mieng" | "gold-nhan" | "gold-trangsuc" | "gold-thegioi" | "fx-currency" | "fx-bank" | "interest-bank" | "interest-term";

export interface Guide {
  heading: string;
  paragraphs: string[];
}

export const GUIDES: Record<GuideKind, Guide> = {
  "gold-mieng": {
    heading: "Mua bán vàng miếng cần biết gì",
    paragraphs: [
      "Vàng miếng là vàng 999.9 được dập thành thỏi có khối lượng chuẩn: một lượng, năm chỉ, hai chỉ hoặc một chỉ. Mỗi miếng nằm trong vỉ nhựa niêm phong, in thương hiệu, khối lượng, hàm lượng và số sê-ri riêng. Vì đã được chuẩn hóa nên vàng miếng mua ở cửa hàng này thường được cửa hàng khác thu lại mà không phải kiểm định lại tuổi vàng, miễn là vỉ còn nguyên, không móp và không trầy xước.",
      "Giá vàng miếng có hai chiều. Giá mua vào là số tiền cửa hàng trả khi bạn bán, giá bán ra là số tiền bạn phải trả khi mua. Khoảng chênh giữa hai giá là chi phí bạn chịu ngay khi giao dịch, nên người mua để tích trữ thường so khoảng chênh trước khi chọn nơi mua. Khi thị trường biến động mạnh, các doanh nghiệp hay nới rộng khoảng chênh để giảm rủi ro, vì vậy mua trong những ngày giá nhảy liên tục thường đắt hơn bình thường.",
      "Giá vàng miếng trong nước không đi theo giá thế giới từng phút. Nó phụ thuộc vào nguồn cung vàng miếng, cách Nhà nước quản lý thị trường và tâm lý người mua, nên có thời điểm cao hơn giá thế giới quy đổi hàng chục triệu đồng mỗi lượng. Khoảng cách này có thể thu hẹp hoặc nới rộng rất nhanh khi chính sách thay đổi, nên đừng coi giá thế giới là giá sàn của vàng trong nước.",
      "Khi mua, hãy yêu cầu hóa đơn ghi rõ thương hiệu, khối lượng, số sê-ri và giá. Giữ vỉ nguyên vẹn, cất nơi khô ráo, tránh gập hoặc làm rách niêm phong vì vỉ hỏng có thể bị trừ tiền khi bán lại. Nếu mua số lượng lớn, nên chia thành nhiều miếng nhỏ để sau này cần tiền có thể bán từng phần mà không phải bán cả lượng.",
      "Số liệu trên trang là giá tham khảo lấy tự động từ nguồn công khai. Giá chốt tại quầy có thể khác vài trăm nghìn đồng tùy cửa hàng và thời điểm trong ngày, vì vậy hãy hỏi lại giá trước khi thanh toán.",
    ],
  },
  "gold-nhan": {
    heading: "Nhẫn trơn khác vàng miếng ở điểm nào",
    paragraphs: [
      "Nhẫn trơn 999.9 có cùng hàm lượng vàng với vàng miếng nhưng được làm thành chiếc nhẫn tròn không hoa văn, đóng trong túi hoặc hộp nhỏ của từng thương hiệu. Điểm khác lớn nhất là nhẫn trơn không mang thương hiệu vàng miếng quốc gia, nên mỗi doanh nghiệp tự niêm yết giá và thường chỉ thu mua với giá tốt nhất cho nhẫn do chính họ bán ra. Mang nhẫn của hãng này sang hãng khác bán, bạn có thể bị kiểm tra lại tuổi vàng và trả giá thấp hơn.",
      "Vì không bị giới hạn nguồn cung như vàng miếng, giá nhẫn trơn thường bám sát giá vàng thế giới quy đổi hơn và khoảng chênh với thế giới hẹp hơn. Đổi lại, khoảng chênh giữa giá mua vào và bán ra của nhẫn có thể rộng hoặc hẹp hơn vàng miếng tùy doanh nghiệp, nên hãy so cả hai con số chứ không chỉ nhìn giá bán.",
      "Nhẫn trơn được bán theo chỉ: phổ biến là nửa chỉ, một chỉ, hai chỉ và năm chỉ. Nhờ đó người có số tiền nhỏ vẫn mua được vàng 999.9 mà không phải gom đủ tiền cho một lượng. Nhiều người dùng nhẫn trơn để tích lũy định kỳ theo tháng, hoặc làm quà mừng cưới, đầy tháng, sinh nhật.",
      "Khi mua, kiểm tra túi niêm phong có in thương hiệu, hàm lượng và khối lượng; giữ hóa đơn để bán lại thuận lợi. Nhẫn có thể đeo được, nhưng đeo lâu sẽ trầy xước, móp méo và hao mòn rất nhỏ, khi bán lại cửa hàng có thể cân lại và trừ phần hao hụt. Nếu mục đích là tích trữ, nên giữ nguyên trong bao bì gốc.",
      "Giá trên trang là giá nhẫn trơn niêm yết công khai của PNJ, lấy tự động và có thể chậm hơn bảng điện tử tại cửa hàng. Mỗi thương hiệu khác có thể niêm yết cao hoặc thấp hơn, vì vậy trước khi giao dịch hãy hỏi giá chốt ở nơi bạn định mua.",
    ],
  },
  "gold-trangsuc": {
    heading: "Tuổi vàng nữ trang và cách tính giá",
    paragraphs: [
      "Tuổi vàng cho biết trong một món trang sức có bao nhiêu phần là vàng nguyên chất. Vàng 24K gần như nguyên chất (999.9), vàng 22K chứa 91,6%, vàng 18K chứa 75%, vàng 14K chứa 58,5% và vàng 10K chứa khoảng 41,6%. Phần còn lại là bạc, đồng, kẽm hoặc niken được pha vào để vàng cứng hơn, đổi màu thành vàng trắng hay vàng hồng, và giữ được chi tiết chế tác nhỏ.",
      "Giá vàng nữ trang niêm yết theo lượng hoặc chỉ cho phần kim loại, chưa gồm tiền công. Khi mua một món trang sức, bạn trả giá vàng theo khối lượng cộng tiền công chế tác và tiền đá nếu có. Khi bán lại, cửa hàng thường chỉ trả theo giá thu mua của tuổi vàng đó nhân với khối lượng, sau khi trừ đá và có thể trừ hao hụt. Vì vậy chênh lệch giữa lúc mua và lúc bán của trang sức luôn lớn hơn nhiều so với vàng miếng hay nhẫn trơn.",
      "Tuổi vàng càng thấp thì giá mỗi chỉ càng rẻ nhưng khoảng chênh mua bán tính theo phần trăm lại càng lớn, vì chi phí gia công và kiểm định gần như không đổi. Trang sức vàng tây tuổi thấp phù hợp để đeo và làm đẹp, ít phù hợp để tích trữ chờ tăng giá.",
      "Khi mua, hãy kiểm tra ký hiệu tuổi vàng khắc trên món đồ (750, 585, 416...), hỏi rõ tiền công và chính sách thu đổi, giữ hóa đơn ghi khối lượng và tuổi vàng. Nhiều cửa hàng thu lại trang sức của chính họ với giá tốt hơn hàng của nơi khác, và có chương trình đổi mẫu mới chỉ tính chênh lệch tiền công.",
      "Bảng trên trang là giá vàng nữ trang theo tuổi do PNJ công bố, dùng để tham khảo mặt bằng chung. Giá ở từng cửa hàng có thể khác, và giá thu mua trang sức ngoài hệ thống thường thấp hơn giá trong bảng.",
    ],
  },
  "gold-thegioi": {
    heading: "Đọc giá vàng thế giới và quy đổi ra đồng",
    paragraphs: [
      "Giá vàng thế giới là giá giao ngay của một ounce troy vàng nguyên chất, niêm yết bằng đô la Mỹ và thay đổi liên tục gần như suốt hai mươi bốn giờ trong các ngày làm việc, theo phiên giao dịch ở châu Á, châu Âu rồi Bắc Mỹ. Mã quốc tế của vàng là XAU. Một ounce troy bằng 31,1035 gam, khác với ounce thường dùng để cân thực phẩm.",
      "Để so với vàng trong nước, cần quy đổi cả đơn vị khối lượng lẫn tiền tệ. Một lượng vàng Việt Nam nặng 37,5 gam, tức khoảng 1,2057 ounce troy. Lấy giá mỗi ounce nhân 1,2057 rồi nhân tỷ giá đô la Mỹ, bạn có giá thế giới quy đổi theo đồng trên một lượng. Con số này chưa gồm thuế, phí nhập khẩu, gia công và lợi nhuận của doanh nghiệp, nên chỉ dùng để so sánh.",
      "Giá vàng thế giới chịu tác động của lãi suất đô la Mỹ, sức mạnh đồng đô la, lạm phát, căng thẳng địa chính trị và nhu cầu mua vàng của các ngân hàng trung ương. Khi lãi suất thực giảm hoặc rủi ro tăng, dòng tiền hay tìm đến vàng như tài sản trú ẩn; khi đồng đô la mạnh lên, vàng thường chịu áp lực giảm.",
      "Khoảng cách giữa giá trong nước và giá thế giới quy đổi phản ánh cung cầu riêng của thị trường Việt Nam. Khoảng cách lớn nghĩa là người mua trong nước đang trả thêm nhiều so với mặt bằng quốc tế, và có thể thu hẹp nhanh khi nguồn cung tăng. Trang không dự đoán hướng đi của giá, chỉ đặt các con số cạnh nhau để bạn tự đánh giá.",
      "Giá thế giới trên trang lấy từ gold-api.com, giá quy đổi dùng tỷ giá đô la Mỹ của Vietcombank đang hiển thị, đều chỉ mang tính tham khảo.",
    ],
  },
  "fx-currency": {
    heading: "Tỷ giá tiền mặt, chuyển khoản và giá bán khác nhau thế nào",
    paragraphs: [
      "Mỗi ngân hàng niêm yết ba mức giá cho một ngoại tệ. Giá mua tiền mặt là số đồng ngân hàng trả khi bạn mang tờ ngoại tệ đến bán. Giá mua chuyển khoản áp dụng khi ngoại tệ đã nằm trong tài khoản, ví dụ tiền kiều hối hay tiền hàng xuất khẩu, và thường cao hơn giá tiền mặt vì ngân hàng không phải kiểm đếm, vận chuyển, bảo quản tiền giấy. Giá bán ra là số đồng bạn phải trả khi mua ngoại tệ từ ngân hàng.",
      "Khoảng chênh giữa giá mua và giá bán là phần ngân hàng giữ lại. Đồng tiền giao dịch nhiều như đô la Mỹ thường có khoảng chênh hẹp, còn đồng tiền ít người mua bán có khoảng chênh rộng hơn nhiều, có khi ngân hàng không mua tiền mặt. Vì vậy cùng một số tiền, đổi qua lại hai lần sẽ mất khoản chênh này.",
      "Tỷ giá trung bình thị trường trên trang là mức giữa giá mua và giá bán trên thị trường quốc tế, không phải giá bạn nhận được tại quầy. Nó hữu ích để kiểm tra xem bảng của một ngân hàng đang lệch bao xa so với mặt bằng chung. Ngoài ra Ngân hàng Nhà nước công bố tỷ giá trung tâm của đô la Mỹ mỗi ngày làm mốc cho biên độ giao dịch của các ngân hàng.",
      "Khi cần đổi tiền, hãy xác định bạn đang bán hay mua, dùng tiền mặt hay chuyển khoản, rồi so đúng cột tương ứng giữa các ngân hàng. Chỉ đổi ngoại tệ tại ngân hàng hoặc đại lý được cấp phép, giữ chứng từ, và để ý phí rút tiền, phí chuyển đổi khi dùng thẻ ở nước ngoài vì chúng có thể lớn hơn phần chênh tỷ giá.",
      "Tỷ giá trên trang lấy tự động từ trang công khai của từng ngân hàng, chỉ để tham khảo; giá chốt tại quầy có thể khác.",
    ],
  },
  "fx-bank": {
    heading: "Cách đọc bảng tỷ giá của một ngân hàng",
    paragraphs: [
      "Bảng tỷ giá của một ngân hàng thường có ba cột chính. Cột mua tiền mặt dành cho người mang ngoại tệ giấy đến bán; nhiều ngân hàng còn chia cột này theo mệnh giá vì tờ mệnh giá nhỏ hoặc tờ cũ tốn công kiểm đếm hơn nên bị mua rẻ hơn. Cột mua chuyển khoản dành cho ngoại tệ đã có trong tài khoản. Cột bán ra là giá bạn trả khi mua ngoại tệ, có ngân hàng tách tiếp thành bán tiền mặt và bán chuyển khoản.",
      "Ô để trống hoặc ghi gạch ngang nghĩa là ngân hàng không giao dịch theo hình thức đó cho đồng tiền này tại thời điểm niêm yết, ví dụ không mua tiền mặt nhân dân tệ hay krone. Đó không phải giá bằng không, nên trang để trống thay vì tự điền số.",
      "Bảng tỷ giá được cập nhật nhiều lần trong ngày theo diễn biến thị trường liên ngân hàng. Giờ niêm yết ghi cạnh bảng cho biết các con số có hiệu lực từ lúc nào. Với giao dịch lớn, chi nhánh có thể báo giá riêng tốt hơn bảng chung, nhất là khi bạn là khách hàng thường xuyên hoặc giao dịch cho doanh nghiệp.",
      "Để biết một ngân hàng đang mua bán đắt hay rẻ, hãy so cùng một cột với các ngân hàng khác và với tỷ giá trung bình thị trường. Khoảng chênh giữa giá bán và giá mua chuyển khoản là thước đo nhanh: khoảng chênh càng hẹp, chi phí đổi tiền hai chiều càng thấp.",
      "Khi đổi ngoại tệ tiền mặt, chuẩn bị giấy tờ tùy thân và giấy tờ chứng minh mục đích nếu mua số lượng lớn theo quy định quản lý ngoại hối. Kiểm tra tiền ngay tại quầy, giữ biên lai. Số liệu trên trang lấy từ nguồn công khai của ngân hàng, chỉ mang tính tham khảo.",
    ],
  },
  "interest-bank": {
    heading: "Lãi suất tại quầy và gửi online khác nhau ra sao",
    paragraphs: [
      "Biểu lãi suất tiết kiệm của ngân hàng ghi mức lãi theo năm cho từng kỳ hạn. Lãi suất tại quầy là mức áp dụng khi bạn đến chi nhánh mở sổ tiết kiệm giấy. Gửi online qua ứng dụng ngân hàng thường được cộng thêm một chút vì ngân hàng tiết kiệm chi phí giao dịch, mức cộng thay đổi theo từng thời kỳ và có thể kèm điều kiện. Biểu trên trang là mức tại quầy do ngân hàng công bố công khai cho khách hàng cá nhân gửi tiền đồng.",
      "Kỳ hạn càng dài thì lãi suất thường càng cao, vì ngân hàng được dùng tiền của bạn lâu hơn. Không kỳ hạn có lãi rất thấp nhưng rút lúc nào cũng được. Nếu rút trước hạn, phần lớn ngân hàng chỉ trả lãi theo mức không kỳ hạn cho số ngày đã gửi, nên hãy chọn kỳ hạn khớp với lúc bạn thật sự cần tiền.",
      "Lãi tính theo năm nhưng trả theo số ngày thực gửi. Gửi một trăm triệu đồng với lãi suất năm phần trăm một năm trong mười hai tháng, tiền lãi cuối kỳ khoảng năm triệu đồng. Với kỳ hạn ngắn, tiền lãi bằng số tiền gửi nhân lãi suất năm rồi nhân số tháng chia mười hai. Khi đáo hạn, sổ thường tự tái tục sang kỳ mới với lãi suất tại thời điểm đó, không giữ mức cũ.",
      "Mỗi ngân hàng điều chỉnh biểu lãi suất theo nhu cầu vốn và chính sách của Ngân hàng Nhà nước, có khi vài lần trong một tháng. Tiền gửi của cá nhân tại ngân hàng được bảo hiểm tiền gửi đến một hạn mức nhất định theo quy định. So sánh các ngân hàng nên dựa trên cùng kỳ hạn, cùng hình thức gửi và cùng loại khách hàng.",
      "Số liệu trên trang lấy tự động từ biểu lãi suất công khai của ngân hàng, chỉ mang tính tham khảo. Trước khi gửi, hãy hỏi lại chi nhánh về lãi suất áp dụng và điều kiện kèm theo.",
    ],
  },
  "interest-term": {
    heading: "Chọn kỳ hạn gửi tiết kiệm phù hợp",
    paragraphs: [
      "Chọn kỳ hạn là cân bằng giữa lãi suất và khả năng cần tiền. Kỳ hạn ngắn từ một đến ba tháng cho phép bạn linh hoạt, đáo hạn sớm để dùng tiền hoặc chuyển sang nơi lãi cao hơn, nhưng lãi suất thường thấp. Kỳ hạn từ sáu đến chín tháng là mức giữa. Kỳ hạn mười hai tháng trở lên thường có lãi suất cao nhất trong biểu nhưng nếu rút trước hạn bạn có thể mất gần hết phần lãi chênh lệch.",
      "Một cách phổ biến là chia khoản tiền thành nhiều sổ với kỳ hạn khác nhau, ví dụ một phần gửi ba tháng, một phần sáu tháng, một phần mười hai tháng. Khi cần tiền gấp, bạn chỉ tất toán sổ gần đáo hạn nhất, phần còn lại vẫn hưởng lãi đủ kỳ. Cách này cũng giúp bạn đón được lãi suất mới nếu thị trường tăng lãi.",
      "Tiền lãi một kỳ được tính bằng số tiền gửi nhân lãi suất năm, nhân số ngày thực gửi chia ba trăm sáu mươi lăm, hoặc gần đúng nhân số tháng chia mười hai. Nếu chọn lĩnh lãi cuối kỳ và để sổ tự tái tục cả gốc lẫn lãi, khoản lãi của kỳ trước sẽ tiếp tục sinh lãi ở kỳ sau.",
      "Hãy để ý cách ngân hàng ghi kỳ hạn trong biểu: có nơi ghi từng tháng, có nơi ghi theo khoảng như từ sáu tháng đến dưới bảy tháng. Mức lãi trên trang là mức của dòng biểu áp dụng cho đúng kỳ hạn đó. Lãi suất tại quầy có thể thấp hơn gửi online, và ngân hàng có thể đổi biểu bất cứ lúc nào, nên con số trên trang dùng để tham khảo, cần hỏi lại chi nhánh trước khi gửi.",
    ],
  },
};
