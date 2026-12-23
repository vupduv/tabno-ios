# Cỡ màn CarPlay và bố cục của Tabno iOS

Tìm hiểu 2026-12-23. Ký hiệu: **[đo]** đo trên EK95, **[nguồn]** có tài liệu, **[đoán]** suy ra, chưa thử.
Điểm (pt) = pixel ÷ tỉ lệ. Bố cục của ta và CSS của trang đều tính theo điểm.

## Xe khai báo, iPhone quyết định

- Xe báo cho iPhone số pixel và kích thước thật của màn; iPhone phát một luồng video đúng cỡ đó. **[nguồn: WWDC19-252]**
- CarPlay dùng tỉ lệ từ @2x (màn thưa) đến @3x (màn nét), có cả màn ngang và dọc. **[nguồn: Guide tr. 62]**
- Thanh trạng thái (dock) luôn hiện: dọc ở phía người lái, hoặc ngang ở cạnh dưới, tuỳ độ phân giải và tỉ lệ màn. Xe có thể ép vị trí. **[nguồn: WWDC23-10150]** Apple không ghi bề dày của dock.
- Xe có thể khai nhiều vùng hiển thị (view area) để đổi cỡ CarPlay lúc đang chạy (chia đôi, màn dọc), và khai vùng an toàn cho màn không vuông. **[nguồn: WWDC19-252, WWDC23-10150]** Bố cục của ta bám `safeAreaLayoutGuide` nên về lý thuyết theo được. **[đoán]**

## EK95 thật **[đo]**

Log lúc nối 15:15 (`logcat -d | grep vf_carplayd`):

- `850x688px 135x109mm @60fps`, một vùng hiển thị duy nhất `850x688@0,0`, H.264, không có màn phụ (`altScreen=0`), có bo góc.
- 135 mm cho 850 px là khoảng 160 ppi; iPhone 7 chọn @2x. Toàn vùng CarPlay là 425×344 pt, dock trái chiếm khoảng 45 pt, **cửa sổ app còn 380×344 pt**.
- Vì chỉ khai một vùng, CarPlay trên xe này không có chế độ chiếm cả 1280 px. Mọi khung hình đọc được trong log đều là 850×688.

## Các cỡ Apple khuyên thử **[nguồn: Guide 10/2026 tr. 62]**

Cột cửa sổ là **[đoán]**: lấy cỡ màn trừ dock 45 pt như đo ở EK95. "Hàng phím" theo công thức hiện tại: bàn phím cao 49% cửa sổ, tối đa 240, chia 4 hàng.

| Màn | Pixel, tỉ lệ | Cả màn (pt) | Cửa sổ, dock trái | Hàng phím | Web khi gõ | Đánh giá |
|---|---|---|---|---|---|---|
| EK95 | 850×688 @2x | 425×344 | 380×344 **[đo]** | 42 | 175 | Tốt |
| Nhỏ nhất | 748×456 @2x | 374×228 | 329×228 | 28 | 116 | **Vỡ**: phím quá thấp |
| Phổ biến | 800×480 @2x | 400×240 | 355×240 | 29 | 122 | **Vỡ**: phím quá thấp |
| Rộng | 1920×720 @3x | 640×240 | 595×240 | 29 | 122 | **Vỡ**: phím quá thấp |
| Dọc | 900×1200 @3x | 300×400 | 255×400, hoặc 300×355 nếu dock dưới | 49 / 43 | 204 / 181 | Phím chỉ rộng 26–30 pt, dễ bấm nhầm |

- Trang thiết kế CarPlay của Apple (HIG) còn ghi 960×540 và 1280×720 là cỡ thường gặp, không ghi tỉ lệ. Ở @2x, cửa sổ khoảng 435×270 (hàng phím 33 pt) và 595×360 (44 pt, tốt).
- **EK95 cao hơn hẳn các màn ngang phổ biến** (344 so với 228–240 pt), nên bố cục đẹp ở EK95 chưa nói được gì cho xe khác.
- Trường hợp xấu nhất: màn 240 pt mà dock nằm dưới, cửa sổ chỉ còn cao khoảng 195 pt, hàng phím 24 pt.
- Thanh nút 44 pt không vỡ ở cỡ nào (hẹp nhất 6 nút × 42 pt), nhưng ở cửa sổ cao 240 thì web chỉ còn 196 pt, trong đó thanh đầu của YouTube chiếm 48.

## Nên sửa gì

1. Bàn phím: thêm mức tối thiểu 36 pt mỗi hàng (144 pt). Đã đưa vào nhánh `app`, chưa thử ở cỡ thấp; bảng trên tính theo công thức cũ. Ở cửa sổ cao 240, web còn 96 pt, vừa ô tìm và một gợi ý.
2. Cửa sổ thấp: thu nhỏ trang bằng `WKWebView.pageZoom`. Android đã có luật tương tự: giữ trang cao ít nhất 330 CSS px (`CAR_CSS_MIN_HEIGHT` trong `YtWebView.java`).
3. Lấy thêm từ Android: năm mức cỡ chữ 80–130% cho người dùng, và ghi cỡ cửa sổ vào log để thu số thật từ xe khác. Log iOS có dòng "Màn xe đã hiện" với cỡ, tỉ lệ và lề an toàn.

Không nên chép luật đặt thanh trong `CarLayout.java` (riêng của Android Auto) và mức rộng tối thiểu 740 CSS px (hợp với bố cục iPad, còn iOS đang dùng bố cục điện thoại).

## Thử các cỡ mà không cần xe

| Cách | Dùng được không |
|---|---|
| App CarPlay Simulator của Apple | Có sẵn đủ các cỡ trên, nhưng cần máy Mac và iPhone cắm cáp **[nguồn: Guide tr. 9]**. Ta không có Mac, GitHub Actions không có iPhone |
| Màn CarPlay trong Simulator của Xcode | Bật từ menu I/O > External Displays, 800×480 @2x; có tuỳ chọn mở rộng để đổi cỡ (`CarPlayExtraOptions`). Không tìm thấy lệnh bật chính thức để chạy tự động, và chưa rõ quyền `SBStarkCapable` có tác dụng ở đó không **[đoán: tốn công, dễ hỏng]** |
| **Chế độ xem thử trong app**, như `PhoneCarActivity` của Android | **Nên làm.** Đặt `CarScreenViewController` vào khung đúng số điểm, thu nhỏ cho vừa màn điện thoại, chọn cỡ từ bảng trên |

Chế độ xem thử còn chạy được trong Simulator iPad thường trên GitHub Actions (khung 595×240 hay 915×360 vừa màn iPad) để tự chụp ảnh từng cỡ. **[đoán]** Nó không bắt được các hành vi riêng của CarPlay như dải cuộn mép phải hay nền trắng của nút: những thứ đó vẫn phải thử trên EK95.

Cỡ nên có trong chế độ xem thử: **380×344** (EK95, mốc so sánh), **329×228**, **355×240**, **595×240**, **255×400**, **595×360**, và **355×195** cho trường hợp dock dưới.

## Nguồn

- CarPlay Developer Guide, 10/2026: https://developer.apple.com/carplay/documentation/CarPlay-App-Programming-Guide.pdf
- HIG, CarPlay: https://developer.apple.com/design/human-interface-guidelines/carplay
- WWDC19 phiên 252: https://developer.apple.com/videos/play/wwdc2019/252 và WWDC23 phiên 10150: https://developer.apple.com/videos/play/wwdc2023/10150
- Simulator trong Xcode (đọc qua kết quả tìm kiếm, chưa mở được trang gốc): https://developer.apple.com/documentation/carplay/using-the-carplay-simulator
- Cỡ màn phía Android: `tabno/TESTING.md`, mục "Cỡ màn trong màn thử"
