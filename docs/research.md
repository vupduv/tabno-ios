# Đưa YouTube lên CarPlay: nghiên cứu và kế hoạch

Cập nhật 2026-12-23. Đã cài TrollStore + hai app thử lên iPhone 7 và thử trên đầu xe EK95: cách "cửa sổ" hiện hình, nhận chạm, YouTube phát được. Bản thật ở nhánh `app`, giữ phát cả khi khoá máy (thử ở v1), có bàn phím trên màn xe từ bản 0.2.

## Kết luận

- iPhone 7 (iOS 15.8.8) là máy thử đầu tiên: cài được TrollStore, không cần jailbreak. **Đã làm xong.**
- **Chốt đi theo cách "cửa sổ"**: trên EK95 nó vừa hiện hình, vừa nhận chạm trực tiếp, vừa phát được video YouTube (câu 1, 2, 4). Cách "bản đồ" cũng hiện hình nhưng không nhận chạm trực tiếp, để dự phòng.
- App **không bị hệ thống khóa khi xe đang chạy** (thử ở 36 km/h vẫn hiện và chạy) — tiện dùng, nhưng kỷ luật chỉ-xem-khi-đỗ là do người dùng tự giữ.
- **Bản thật v1 (nhánh `app`) đã có và chạy trên EK95**: một app "Tabno" mở thẳng YouTube, có nút Back/Home/Tải lại trên màn xe, điều hướng + phát video OK, và **giữ phát khi khoá máy** (câu 5 — xong, nhờ bật audio session liên tục).
- **Bản 0.2 (nhánh `app`) đã thử trên EK95**: có bàn phím riêng ngay trên màn xe (gõ, xoá, chữ hoa, ký hiệu, gợi ý, Tìm đều chạy), một thanh nút thay cho tab dưới của YouTube. Chưa gõ được dấu tiếng Việt, nhưng gợi ý của YouTube bù được phần lớn.
- **CarPlay đặt một dải cuộn lên mép phải mọi vùng cuộn** (hai mũi tên xanh, lớp `_UIStaticScrollBar`, rộng khoảng 65/380 điểm). Nó nuốt cú chạm nên mọi nút của trang nằm ở đó bị liệt. Bản 0.2.1 tắt dải này (`CarScrollStrip.swift`), **chưa thử trên xe**.
- **Đầu xe nhận sẵn tên bài, kênh và điều khiển dừng/phát** mà không cần viết gì. Bài kế/bài trước chưa có tác dụng.
- **Việc còn lại:** nghe thử khi nối loa (câu 6), cỡ video, hàng bộ lọc ở trang chủ, bài kế/bài trước. Phần JS Tabno Android dùng lại được: [android-js-reuse.md](android-js-reuse.md).
- iPhone SE 2 (iOS 18.3.2) làm sau, vì phải jailbreak bằng Dopamine: xem [iphone-se.md](iphone-se.md).
- Cỡ màn của các xe khác và cỡ nào làm vỡ bố cục: [carplay-sizes.md](carplay-sizes.md).
- Không có cách nào dùng chung cho iPhone đời mới chạy iOS mới. Đây là giới hạn lớn nhất khi chia sẻ cho người thân.

## Thiết bị

| Thiết bị | Vai trò | Cách cài app |
|---|---|---|
| iPhone 7, iOS 15.8.8 | Thử đầu tiên | TrollStore, cài bằng TrollRestore |
| iPhone SE 2, iOS 18.3.2 | Thử sau | Dopamine + TrollStore Lite. Tắt tự cập nhật: từ 18.7.2 là hết đường |
| Đầu xe trên bàn, 1280x800, CarPlay không dây | Màn hình thử | |

## Hai cách lấy cửa sổ trên màn xe

Cả hai đều cần quyền (entitlement) mà Apple không cấp cho loại app này. TrollStore hoặc jailbreak cho phép tự khai quyền.

| | Cách "cửa sổ" | Cách "bản đồ" |
|---|---|---|
| Quyền | `SBStarkCapable` (nội bộ của Apple) | `com.apple.developer.carplay-maps` |
| Loại scene | `UIWindowSceneSessionRoleCarPlay` | `CPTemplateApplicationScene` + `CPWindow` |
| Chạm trên màn xe | CarTube duyệt web ngay trên xe | Không nhận chạm trực tiếp, chỉ có nút và vuốt |
| Dự án đã làm | CarTube (GPL-3) | yt-carplay, TDS CarPlay |
| Bằng chứng về iOS | CarTube ghi hỗ trợ 14.0–15.4.1 | yt-carplay đặt mức tối thiểu 15.0 |
| Rủi ro | Chưa rõ trên 15.8.8 | Phải chọn video trên điện thoại |

## Các đường đã loại

| Đường | Lý do |
|---|---|
| `carplay-video` (chính thức) | Cần iOS 27, Apple duyệt, và xe hỗ trợ video. Đến đầu tháng 12/2026 chưa thấy hãng nào công bố |
| `carplay-video` + tự vẽ cửa sổ (YouDash, Cafari Lite) | Vẫn cần Apple cấp quyền. YouDash được báo hỏng trên iOS 27.2 |
| AltStore, Sideloadly, Apple ID miễn phí | App cài được nhưng mất quyền CarPlay, không hiện trên xe |
| Xin Apple quyền bản đồ | Chỉ dành cho app dẫn đường thật |

## Ai dùng được

- TrollStore: iOS 14.0 beta 2 – 16.6.1, 16.7 RC, 17.0.
- Dopamine: iOS 15.0–17.3.1 trên mọi máy; chip A13 trở xuống thêm 17.4–18.7.1 và 26.0–26.0.1.
- Còn lại: hộp AI box Android, không liên quan đến repo này.

## Điều chưa biết

| # | Câu hỏi | Cách trả lời | Kết quả |
|---|---|---|---|
| 1 | Cách "cửa sổ" có hiện hình trên 15.8.8 không? | App thử, bản cửa sổ | **CÓ** (2026-12-23, EK95): thanh màu + đồng hồ chạy, vùng vẽ 380×344 @2x |
| 2 | Có nhận chạm trực tiếp không? | Chạm vào hình thử, xem nhật ký | **CÓ**: chạm → chấm cam đúng chỗ; nút trên màn xe cũng bấm được |
| 3 | Cách "bản đồ" có hiện hình không? | App thử, bản bản đồ | **CÓ**: cũng hiện thanh màu + đồng hồ, vùng vẽ 425×344 @2x |
| 4 | m.youtube.com có phát được trên WebKit của iOS 15.8 không? | Mở web trong app thử | **CÓ**: m.youtube.com tải + hiển thị tốt; tab Shorts phát video thật, mượt; cuộn bằng chạm trực tiếp OK |
| 5 | Khoá màn hình điện thoại thì hình trên xe còn chạy không? CarTube phải xử lý riêng việc này | Khoá máy khi đang phát | **Đã giải quyết**: bản thử bị dừng, nhưng bản thật v1 (nhánh `app`) giữ phát được khi khoá máy nhờ bật audio session liên tục |
| 6 | Qua CarPlay không dây có mượt và đúng tiếng không? | Xem một video 10 phút | Hình **mượt**; tiếng **tới được đầu xe**: phát liên tục hơn 12 phút, không underrun, đầu xe nhận 761 giây và bỏ 0. **Còn phải nghe khi nối loa**: đủ hai kênh, không rè, khớp môi, nút âm lượng. Độ lệch tiếng-hình chưa đo được |
| 7 | Cách nào chạy trên iOS 18.3.2 với Dopamine? | Lặp lại 1–3 trên SE 2 | Chưa — SE 2 làm sau |

## Kế hoạch

1. **Chuẩn bị iPhone 7** (Vũ làm). Sao lưu, tắt Find My, cắm vào Windows có iTunes, chạy TrollRestore, nhập `Tips`. Máy khởi động lại thì mở Tips > Install TrollStore, rồi vào Settings > Install Persistence Helper. Xong có thể bật lại Find My.
2. **App thử.** Hai bản cài song song, cùng một bộ mã: thanh màu, đồng hồ chạy, dấu tại điểm chạm, nút mở web, nhật ký trên điện thoại. Build bằng GitHub Actions.
3. **Điểm quyết định.**
   - Bản cửa sổ hiện hình và nhận chạm: đi theo cách này.
   - Chỉ bản bản đồ hiện hình: điện thoại để chọn video, màn xe có vài nút.
   - Không bản nào hiện: dừng iPhone 7, đánh giá lại với SE 2.
4. **Bản dùng được.** YouTube, tìm kiếm, phát tiếp khi khoá máy. Xem phần JS nào của Tabno Android dùng lại được.
5. **SE 2 và người thân.** Chỉ làm khi bước 4 ổn. Lập danh sách máy và bản iOS của từng người trước.

Chỉ xem video khi xe đã đỗ.

## Nguồn

- TrollStore theo bản iOS: https://ios.cfw.guide/installing-trollstore/
- Cài bằng TrollRestore: https://ios.cfw.guide/installing-trollstore-trollrestore/
- Dopamine: https://ios.cfw.guide/installing-dopamine-trollstore/
- CarTube: https://github.com/Avangelista/CarTube
- yt-carplay: https://github.com/labmanagementvn-afk/yt-carplay
- TDS CarPlay: https://github.com/thomasdye12/TDS-Carplay
- YouDash: https://github.com/sa4hnd/YouDash (hỏng trên 27.2: issue #3)
- Cafari Lite: https://github.com/rPlayAI/cafari-lite
- Apple, CarPlay Developer Guide 10/2026: https://developer.apple.com/carplay/documentation/CarPlay-App-Programming-Guide.pdf
- Apple, CPWindow: https://developer.apple.com/documentation/carplay/cpwindow
- Tình trạng xe hỗ trợ video: https://addcarwidgets.com/blog/carplay-video
