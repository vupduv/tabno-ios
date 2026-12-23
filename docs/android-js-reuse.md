# JS của Tabno Android: dùng lại được gì trên iOS

Rà 2026-12-23, ở bản Tabno Android 1.0.6 (`d257027`). **Chỉ đọc mã, chưa chạy phần nào trên iPhone**; chỗ ghi (đoán) là suy từ hiểu biết về WebKit, phải thử mới chắc.

Ba tệp trong `tabno/app/src/main/assets/`: **G** = `yt_car_gestures.js` (1715 dòng), **I** = `yt_car_input.js` (666), **C** = `yt_codecs.js` (35). **W** = `YtWebView.java`, nơi nối chúng (chèn script 354–362, `CarJsBridge` 1003). Số trong bảng là số dòng.

## Ba khác biệt quyết định

1. **Android giả làm iPad** (W:376, W:440) nên nhận bố cục máy tính bảng. iPhone nhận bố cục điện thoại. Tên lớp CSS và nút trong trình phát có thể khác, phải dò lại từng selector.
2. **iPhone chạy iOS 15 không có MediaSource** (đoán; MSE lúc đó chỉ có trên iPad). Video do trình phát của hệ thống tải, nên mọi mẹo can thiệp vào luồng video của Android gần như mất tác dụng.
3. **Cửa sổ EK95 chỉ 380x344 điểm**, Android chỉnh cho 881 px và không cho hẹp hơn 740 (W:61). Đo trên EK95: trình phát của YouTube ở đây chỉ cao khoảng 118 điểm, nên hình 16:9 chỉ rộng khoảng 210 điểm, hai bên đen. Cho hình rộng hết màn (380x214) là tăng hơn ba lần diện tích.

## Bảng đánh giá

| Nhóm | Ở đâu | Dùng lại | Lý do trên iOS | Giá trị |
|---|---|---|---|---|
| Ghi chữ vào ô nhập, gửi tìm kiếm | I: `setValue` 603, `submit` 629, `editable` 15, `tapped` 65 | Gần như nguyên | JS chuẩn. Bàn phím phải tự vẽ bằng Swift | Rất cao |
| Ẩn thanh tab dưới của YouTube, bấm tab ẩn để chuyển trang | I: CSS 272, `openTab` 333, `pivotButton` 339, `signedIn` 368 | Nguyên | Thanh nút Swift thay thế; chuyển trang không phải tải lại | Rất cao |
| Thanh trên tự làm (Giọng nói, Tìm, Kênh, Bạn) | I: `buildBar` 473, `keepLogo` 504, `earlyBar` 542 | Không dùng ở 380 điểm | Khi đã đăng nhập, ô tìm chỉ còn khoảng 50 px. Có thể xét lại cho xe màn rộng | Thấp |
| Giữ trang luôn "đang hiện" | G:6–15 | Nguyên | Chỉ ngăn YouTube tự dừng; không ngăn được WebKit dừng. v1 khoá máy vẫn phát, cần thử lúc mở app bản đồ | Cao |
| Tắt ambient mode, cookie PREF | G:17–36 | Nguyên | WebKit rút hạn cookie do JS ghi còn 7 ngày (đoán), nhưng mã ghi lại mỗi lần tải. Chưa biết bố cục điện thoại có ambient không | Thấp, đo trước |
| Theo ngày/đêm của xe | I: `followDayNight` 424, `topbarColor` 440; W:715 `rememberNight` | Sửa nhẹ | Dựa vào `prefers-color-scheme`; cần xem WKWebView có theo giao diện CarPlay không | Vừa |
| Fullscreen API giả lập | G:216–263, `fsChanged` | Phải sửa, rủi ro nhất | iPhone không có fullscreen cho phần tử; YouTube gọi `video.webkitEnterFullscreen`, có thể mở trình phát hệ thống, chưa rõ hiện ở màn nào. Phải chặn hàm đó và xem YouTube có chịu đi đường `requestFullscreen` không; nếu không thì thử UA iPad | Cao |
| Tự vào toàn màn hình khi phát | G: `enterFs` 505, `checkFs` 528, `fsPending` 1044, 1106–1134 | Phải sửa | Phụ thuộc dòng trên, phím tắt "f" và nút `.fullscreen-icon` | Như trên |
| Tự bật tiếng khi video bị phát câm | G:1114–1120 | Nguyên | v1 đã cho phát không cần chạm | Vừa |
| Kiểu lấp đầy màn (cover, stretch) | G: `applyFit` 817, `mountFit` 844 | Để sau | Cửa sổ gần vuông: cắt cho đầy mất khoảng 30–40% hình 16:9; ở đủ 380x344 mã còn tự từ chối (`FIT_MIN` 0.65) | Thấp |
| Chạm một lần dừng/phát, chạm hai lần tua 10 giây | G: touchend 1541–1689, `zoneAction` 1503 | Sửa selector | Bản điện thoại của YouTube có sẵn chạm hai lần để tua, thử cái có sẵn trước | Vừa |
| Kéo ngang để tua | G: `synthTouch` 1280, `seekAt` 1301, `startSeek` 1393 | Phải sửa | `new Touch()` có thể ném lỗi trên Safari (đoán) và nằm ngoài `try`, khi đó cử chỉ hỏng im lặng. Bỏ chạm giả, chỉ giữ thanh tua riêng và `seekTo` | Cao |
| Vuốt lên/xuống, lưới video gợi ý | G: `openGrid` 557, `closeGrid` 573, `swipeMove` 1438 | Để sau | Cần fullscreen giả lập; lưới ba cột quá chật ở 380 điểm | Thấp |
| Kéo xuống để tải lại hoặc về trang chủ | G:1143–1196 | Không cần | Thanh nút đã có Trang chủ và Tải lại | Thấp |
| Chế độ nghe | G: CSS 141–207, `setMini` 906, `buildMini` 957, `markQueue` 1001 | Phải sửa | Thanh 72 px chồng lên thanh nút Swift; nên đưa phát/dừng và bài kế vào thanh Swift. Đang bật theo fullscreen giả lập, phải tách ra | Vừa |
| Ẩn trình phát thu nhỏ | G: `hideMiniplayer` 480 | Nguyên | Không phụ thuộc Android | Vừa |
| Thử lại khi lỗi hoặc đứng hình | G: `retry` 326, `reloadPage` 360, watchdog 412–450, `onNetUp` 600 | Phần lớn nguyên | Chỉ gọi hàm của trình phát YouTube và `sessionStorage`; cần kiểm iPhone có các hàm đó | Cao |
| Phát hiện YouTube ngừng gửi video | G:281–317 (`empties`, `refused`) | Không dùng | Cần `responseStatus` và lượt tải `/videoplayback` nhìn thấy từ trang; trình phát hệ thống không để lộ (đoán) | Không |
| Lọc codec, giới hạn 30 fps | C cả tệp | Không dùng | Chủ yếu chặn qua MediaSource. iPhone 7 không giải mã cứng VP9/AV1, nhưng trình phát hệ thống vốn không nhận chúng | Không |
| Cầu điều khiển media | G: `reportMedia` 656, `mediaSeek` 711, `mediaCmd` 725 | JS giữ, phần Android viết lại | Nối `MPRemoteCommandCenter` và `MPNowPlayingInfoCenter`. Đo trên EK95: WebKit đã tự báo tên bài, kênh, và nhận dừng/phát từ xe; chỉ bài kế/bài trước chưa có tác dụng. Không cần viết lại cả cầu | Cao |
| Tìm bằng giọng nói | I: `onVoiceTap` 86, `voice` 132; W:180–300 | Bong bóng JS giữ, nhận giọng viết lại | `SFSpeechRecognizer`, thêm hai khoá quyền (micro, nhận giọng) vào Info.plist. Phải tạm đổi audio session sang thu âm rồi trả lại, có thể đụng việc giữ phát khi khoá máy | Cao |
| Nút thoát ở trang đăng nhập Google | I: `addExit` 650 | Không cần | Thanh nút Swift luôn hiện | Không |

`:has()` cần Safari 15.4; iOS 15.8.8 đủ mới. Android từng đo quy tắc `:has()` dùng để ẩn phần thừa ở chế độ nghe chiếm hơn nửa luồng chính (G:147–150), nên tránh dùng trên trang xem video. `::-webkit-scrollbar` không có tác dụng với thanh cuộn chính của iOS, phải tắt bằng `scrollView`. Các ngưỡng 560/840/931 px chiều rộng và 450 px chiều cao là của Android, phải đặt lại.

## Khi chép mã sang

- Hai script Android dùng `window.__tabno` (G:770, gán đè cả đối tượng) và `window.__tabnoInput`. Script iOS cũng dùng `__tabno`: phải gộp, không nạp chung nguyên tệp.
- `__tabnoNative.getFit()` trả kết quả ngay; cầu của WKWebView thì không. Giá trị cài đặt phải chèn sẵn vào script.
- `__TABNO_TEXT__` là nhãn do W điền (`withText`); chép đoạn nào có `T.` phải thay.
- YouTube bật Trusted Types: dựng phần tử bằng DOM, không dùng `innerHTML`.

## Nên làm theo thứ tự

1. Nhập liệu và ẩn thanh tab dưới (đợt đang làm).
2. Giữ trang "đang hiện", ẩn trình phát thu nhỏ, thử lại khi lỗi: ít sửa, giảm hỏng vặt.
3. Nối bài kế/bài trước (dừng/phát và tên bài đã chạy sẵn).
4. Kéo ngang để tua, bản không dùng chạm giả.
5. Giọng nói.
6. Dò fullscreen: bấm nút phóng to của YouTube xem hình hiện ở đâu, rồi mới quyết định có giả lập không. Chế độ nghe và lưới gợi ý đi sau bước này.

## Giấy phép

Tabno Android là GPL-3 (dựa trên Fermata). Theo `git blame`, toàn bộ dòng của ba tệp JS mang tên Vũ, bắt đầu từ 2026-12-19; tìm vài định danh đặc trưng trong bản Fermata ở `finnCar/` không thấy mã JS tương ứng. Phần có ghi rõ lấy từ Fermata là mẫu user agent trong W:366 (Java), không phải JS. Đây là kiểm tra nhanh, không phải đối chiếu từng dòng.
