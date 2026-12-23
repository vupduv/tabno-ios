# Tabno iOS

Xem YouTube trên màn hình xe qua CarPlay, cho iPhone cá nhân và người thân. Không đưa lên App Store.

> **Tạm dừng phát triển từ 23/12/2026, ở bản 0.7.** App chạy được trên xe, nhưng iPhone thử chỉ xem được 360p, và iPhone chạy iOS mới thì khó hoặc không cài được. Dự án sẽ đi tiếp nếu tìm được hướng.

Chỉ xem video khi xe đã đỗ. CarPlay không tự chặn app này khi xe chạy.

<table>
  <tr>
    <td align="center"><img src="docs/images/home.webp" width="260" alt="Trang chủ YouTube trên màn xe, video xếp thành hàng, thanh nút ở đáy"><br>Trang chủ</td>
    <td align="center"><img src="docs/images/search.webp" width="260" alt="Ô tìm kiếm với gợi ý và bàn phím do app tự vẽ"><br>Tìm kiếm, bàn phím riêng</td>
    <td align="center"><img src="docs/images/results.webp" width="260" alt="Danh sách video tìm được"><br>Kết quả tìm</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/watch.webp" width="260" alt="Video đang phát với nút dừng, chuyển bài và thanh tiến trình"><br>Xem video</td>
    <td align="center"><img src="docs/images/next.webp" width="260" alt="Danh sách video tiếp theo, bài đang phát chữ đỏ"><br>Video tiếp theo</td>
    <td align="center"><img src="docs/images/captions.webp" width="260" alt="Video đang phát có phụ đề"><br>Phụ đề</td>
  </tr>
</table>

<sub>Chụp trên đầu xe EK95, bản 0.7. Hình trong video thuộc về các kênh YouTube tương ứng.</sub>

## Đã làm được

Thử trên iPhone 7 (iOS 15.8.8, cài bằng TrollStore, không jailbreak) với đầu xe EK95 qua CarPlay không dây.

| Phần | Kết quả ở bản 0.7, trừ khi ghi khác |
|---|---|
| YouTube hiện trên CarPlay, chạm và cuộn ngay trên màn xe | Chạy |
| Trang chủ, tìm kiếm, bàn phím riêng trên màn xe | Chạy; bàn phím chưa gõ được dấu tiếng Việt |
| Hình phủ kín cửa sổ, thanh nút tự ẩn, đổi khung hình | Chạy |
| Danh sách video tiếp theo | Chạy |
| Bài kế từ nút của xe | Chạy |
| Dừng/phát, bài trước từ nút của xe | Chạy (thử ở bản 0.4) |
| Phát tiếp khi khoá điện thoại | Chạy (thử ở bản đầu, chưa thử lại) |
| Phụ đề | Chạy; phụ đề tự động còn lỗi dòng cũ lòi ra trên hộp chữ |
| Tìm bằng giọng nói | Có trong app, chưa thử trọn vì đầu xe thử không có mic |
| Âm thanh | Tới được đầu xe, chưa nghe thử bằng loa thật |

Chưa kiểm được trên xe: quảng cáo và nút bỏ qua, kéo thanh tua, các trang khi đã đăng nhập, chạy liên tục 1–2 giờ, các đầu xe khác.

## Vì sao tạm dừng

### 1. Chỉ có 360p

iPhone 7 không có MediaSource, thứ YouTube cần để gửi hình nét cho trình duyệt. Các hướng đã xét:

| Hướng | Kết quả |
|---|---|
| Trang YouTube di động | Chỉ có 360p |
| Trang YouTube máy tính, mở bằng Safari trên iPhone 7 | Menu cũng chỉ có 360p và Tự động |
| Trình phát nhúng của YouTube, app tự nhận là Safari trên Mac | YouTube có trả luồng HLS từ 144p tới 1080p. Bản thử ở nhánh [`wip-hls`](../../tree/wip-hls) build được, **chưa có kết quả trên iPhone**. Cách này có thể vướng điều khoản của YouTube |
| iPhone chạy iOS mới hơn | iPhone từ iOS 17.1 có ManagedMediaSource nên có thể nét hơn. Chưa thử |

### 2. iOS càng mới càng khó cài

App cần quyền `SBStarkCapable`, một quyền nội bộ của Apple. AltStore, Sideloadly hay Apple ID miễn phí cài được app nhưng làm mất quyền này, nên app không hiện trên xe.

| Bản iOS | Cách cài |
|---|---|
| 14.0 beta 2 – 16.6.1, 16.7 RC, 17.0 | TrollStore. App đòi iOS 15.0 trở lên |
| 17.0.1 – 17.3.1 | Jailbreak bằng Dopamine, rồi TrollStore Lite |
| 17.4 – 18.7.1 và 26.0 – 26.0.1 | Như trên, chỉ cho máy chip A13 trở xuống |
| Còn lại | Chưa có cách |

Mới thử thật trên iOS 15.8.8; các dòng khác lấy từ tài liệu. Với Dopamine, mỗi lần khởi động lại máy phải jailbreak lại. Đường chính thức của Apple cho video trên CarPlay cần iOS 27, Apple duyệt và xe hỗ trợ.

## Kết quả nghiên cứu chính

- **Có hai cách lấy cửa sổ trên màn xe, và cả hai đều hiện hình trên iOS 15.8.8.** Cách "cửa sổ" (`SBStarkCapable`) nhận chạm trực tiếp nên được chọn. Cách "bản đồ" (`carplay-maps`) chỉ có nút và vuốt.
- **CarPlay không đưa bàn phím ra cho loại cửa sổ này.** App phải tự vẽ bàn phím.
- **CarPlay đặt một dải cuộn ở mép phải và nuốt cú chạm ở đó.** App phải tắt dải này thì nút sát mép mới bấm được.
- **Muốn phát tiếp khi khoá máy, app phải giữ audio session bật liên tục.**
- **Cửa sổ trên EK95 là 380×344 điểm, cao hơn nhiều màn xe phổ biến.** Bố cục đẹp ở đây chưa chắc đẹp trên xe khác.

## Nếu làm tiếp

1. Chạy bản thử `wip-hls` trên iPhone 7 và đọc độ nét thật đang phát.
2. Thử iPhone SE 2 (iOS 18.3.2) với Dopamine: app có hiện trên CarPlay không, hình có nét hơn 360p không.
3. Sửa lỗi phụ đề tự động và kiểm các phần chưa thử ở trên.

## Mã nguồn và build

| Nhánh | Nội dung |
|---|---|
| [`app`](../../tree/app) | App, bản 0.7 |
| [`wip-hls`](../../tree/wip-hls) | Bản 0.7 kèm phần thử hình nét hơn 360p |
| [`probe-draft`](../../tree/probe-draft) | Hai app thử ban đầu: "cửa sổ" và "bản đồ" |
| `main` | Tài liệu |

Chưa phát hành bản cài sẵn. Workflow [`build.yml`](../../blob/app/.github/workflows/build.yml) trên nhánh `app` build bằng GitHub Actions và tạo file `.tipa` để cài qua TrollStore.

## Tài liệu

Các tài liệu này viết trong lúc làm, dừng ở khoảng bản 0.2. Chỗ nào khác với README thì theo README.

- [research.md](docs/research.md): các đường đã xét, kết quả từng câu hỏi, nguồn tham khảo
- [iphone-se.md](docs/iphone-se.md): đường cài trên iPhone SE
- [carplay-sizes.md](docs/carplay-sizes.md): cỡ màn CarPlay và ảnh hưởng tới bố cục
- [android-js-reuse.md](docs/android-js-reuse.md): phần JS của Tabno Android dùng lại được

## Giấy phép

[GPL-3.0](LICENSE). Dự án cá nhân, không liên quan tới Apple, Google hay YouTube.
