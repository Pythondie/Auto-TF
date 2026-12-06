# Lửa đốt bài là mô phỏng Canvas 2D theo vật lý lan lửa trên giấy mỏng, không dùng sprite, CSS hay WebGL

Chủ dự án muốn phần mặt sau còn lại sau khi xé bị lửa đốt sao cho thật, không "giả trân". Vì vậy lửa được mô phỏng thay vì dùng ảnh động. `lib/burn-field.js` tính sẵn, một lần và tất định theo seed, thời điểm lửa tới từng pixel giấy. Cách tính là Dijkstra trên lưới thô với tốc độ phụ thuộc hướng: lửa leo lên (cùng chiều đối lưu) nhanh gấp khoảng 9 lần lửa liếm xuống, đúng với số đo trên giấy mỏng. Thớ giấy được cộng thêm nhiễu fbm để mặt lửa lồi lõm. `lib/burn-render.js` dùng trường đó để vẽ vùng giấy nâu hoá, than, viền than hồng (màu vật đen, độ sáng ∝ T⁴), ngọn lửa bốc theo lực đẩy nổi và tắt dần, khói, tàn lửa nguội dần và tro rơi. Mỗi khung hình chỉ duyệt "cửa sổ đang cháy" của các ô đã xếp theo thời điểm lửa tới, và chỉ đẩy vùng vừa đổi lên GPU. Mỗi lá có một canvas, canvas này tự gỡ khi lửa tắt (khoảng 4 giây).

## Considered Options

- Sprite hoặc video lửa: lặp lại, không bám theo mép rách thật và không cháy lan.
- CSS hoặc SVG filter (`feTurbulence`): filter sống bị tính lại mỗi khung hình, đã từng làm rớt khung (xem ADR 0002).
- WebGL: tốn khoảng 6 giây TBT trên di động, site cấm hiệu ứng nặng.
