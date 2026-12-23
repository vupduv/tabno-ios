# iPhone SE: chạy Tabno được không, và phải làm gì

Tra ngày 2026-12-23. **Chưa làm gì trên máy nào.** Mục ghi (suy đoán) là chưa có nguồn hoặc chưa thử.

## Kết luận

- **SE 2 (A13), iOS 18.3 hoặc 18.3.2: có đường đi**, bằng jailbreak Dopamine + TrollStore Lite. Khả năng cách "cửa sổ" còn chạy là cao (xem mục "Bằng chứng").
- **SE 3 (A15), iOS 18.x: không có đường nào.** Dopamine cho A15 chỉ tới 17.3.1 [1][2]; TrollStore không bao giờ hỗ trợ từ 17.0.1 trở lên [3].
- **Chỉ nên làm nếu SE là máy phụ.** Hỏng tới mức phải khôi phục thì Apple chỉ còn ký 27.3 và 27.3.1 cho SE 2 [4], tức là mất đường này vĩnh viễn.

## Kiểm trước khi làm

1. **Đúng đời máy.** Cắm cáp rồi chạy lệnh chỉ đọc `pymobiledevice3 usbmux list`: `iPhone12,8` là SE 2, `iPhone14,6` là SE 3. Lệnh cũng in bản iOS; 18.3.2 là build 22D82, 18.3 là 22D63.
2. **Chặn cập nhật iOS ngay**, kể cả khi chưa quyết định: tắt cập nhật tự động. Lên quá 18.7.1 là mất đường, trừ 26.0–26.0.1. Có hồ sơ chặn cập nhật [5], nhưng đó là hồ sơ của bên thứ ba, Vũ tự quyết.
3. **Sao lưu đầy đủ** lên máy tính.
4. **Không có app ngân hàng, ví, dữ liệu quan trọng.** ios.cfw.guide khuyên không dùng app ngân hàng trên máy đã jailbreak [6]; nhiều app tự phát hiện và từ chối chạy.
5. **Màn hình thay ngoài hãng** có thể liệt cảm ứng sau khi jailbreak [2].
6. Find My: chỉ TrollRestore (cách của iPhone 7) bắt buộc tắt; hướng dẫn Dopamine không yêu cầu [2].

## Các bước (Windows, không cần Mac)

1. Cài Dopamine **3.0.13** (bản mới nhất, 2026-11-03 [7]) bằng PlumeImpactor trên Windows có iTunes [2]. Tránh 3.0–3.0.6 vì có lỗi gây treo hệ thống khi cập nhật [7].
2. Cần đăng nhập một Apple ID vào PlumeImpactor. Nên dùng Apple ID phụ.
3. Trên máy: tin cậy chứng chỉ, bật Developer Mode, mở Dopamine, bấm Jailbreak. A13 sẽ tắt mở màn hình một lần, đó là bình thường [2].
4. Trong Sileo: cài ElleKit, PreferenceLoader, rồi TrollStore Lite (Havoc, ghi hỗ trợ 14.0–26.0.1, cần jailbreak [8]).
5. Mở `Tabno.tipa` bằng TrollStore Lite, thử trên EK95 đúng câu 1 và 2 như iPhone 7.

**Dùng hằng ngày phiền hơn iPhone 7:**
- Khởi động lại máy là mất jailbreak, phải mở Dopamine bấm lại. App cài bằng TrollStore Lite chỉ chạy khi đang jailbreak [9].
- Với Apple ID miễn phí, app Dopamine hết hạn sau 7 ngày và phải ký lại bằng máy tính [2]. Máy đang jailbreak vẫn dùng tiếp, nhưng nếu khởi động lại lúc đã hết hạn thì phải có máy tính (suy từ [2]).
- Gỡ: khởi động lại, mở Dopamine, bật "Remove Jailbreak" rồi jailbreak lần nữa [7].

## Bằng chứng cách "cửa sổ" còn chạy trên iOS 18

- **Mã của iOS 18.2 (bản dịch ngược)**: `CRCarPlayAppDeclaration` trong CarKit vẫn nhận `SBStarkCapable` và coi app đó là app hệ thống [10]. Đây đúng là quyền Tabno đang khai.
- **CarSurf** đo trên iPhone 11, iOS 18.5 (cùng chip A13): tự trả lời "có" cho `SBStarkCapable` thì app hiện trên CarPlay, có `UIWindowScene` thật và nhận chạm [11]. Họ giả quyền từ bên trong hệ thống, còn Tabno khai trong app; hai đường gặp nhau ở cùng hàm đó.
- **Car Video** dùng đúng cách của Tabno nhưng cài bằng TrollStore, tức là tới 17.0 [12]. **Bordkino** (Dopamine) và **CarStack** (nhắm 18.6.2) cùng cách, nhưng CarStack tự ghi là chưa thử trên xe [13][14].
- **CarTube** không phải bằng chứng ngược: tác giả chỉ hỗ trợ tới 15.4.1, và người báo hỏng ở iOS 16 cài bằng AltStore hoặc chứng chỉ thường nên mất quyền [15].
- **Chưa ai chứng minh trọn bộ**: TrollStore Lite + `SBStarkCapable` + WKWebView trên iOS 18.3 ở xe thật.
- Nếu khai trong app không ăn, đường dự phòng là đóng `.deb` cài vào `/var/jb/Applications`, sau đó mới tới tweak kiểu CarSurf. CarSurf không ghi giấy phép: chỉ đọc để hiểu, không chép mã.

## App hiện tại cần sửa gì cho iOS 18

- **Chưa thấy chỗ nào bắt buộc sửa.** Đích tối thiểu là 15.0; lớp `_UIStaticScrollBar` mà bản 0.2.1 dùng vẫn còn trong 18.2 [10].
- Phải thử: quyền `no-container` + `platform-application` với WKWebView dưới Dopamine; và việc giữ phát khi khoá máy.
- Trình phát của YouTube có thể khác: iPhone từ iOS 17.1 có ManagedMediaSource (theo hiểu biết chung), nên kết luận về codec và luồng video trong `android-js-reuse.md` chỉ đúng cho iOS 15.

## Không jailbreak thì SE giúp được gì

- Mở m.youtube.com bằng Safari và chạy `car.js` qua Web Inspector: thử được JS trên WebKit 18. Giá trị thấp, vì không có cửa sổ xe và iPhone 7 dùng WebKit 15.6.
- **Đáng làm hơn, không cần SE:** chạy Tabno trong iOS Simulator kèm màn CarPlay trên GitHub Actions. Car Video đang làm vậy với đúng loại cửa sổ này [12]. Nó kiểm được bố cục ở nhiều cỡ màn, nhưng không chứng minh quyền trên máy thật.

## Dừng lại hỏi Vũ

1. Máy là SE 3, hoặc iOS không nằm trong 15.0–18.7.1 / 26.0–26.0.1.
2. SE có phải máy phụ không, có app ngân hàng hay dữ liệu cần giữ không.
3. Trước khi bấm Jailbreak lần đầu, và trước khi nhập Apple ID vào công cụ bên thứ ba.
4. Khi app không hiện trên CarPlay, trước khi cài bất kỳ tweak nào vào SpringBoard.

## Nguồn

1. https://ios.cfw.guide/get-started/select-iphone/ · 2. https://ios.cfw.guide/installing-dopamine/ · 3. https://ios.cfw.guide/installing-trollstore/ và https://github.com/opa334/TrollStore
4. https://api.ipsw.me/v4/device/iPhone12,8?type=ipsw · 5. https://ios.cfw.guide/blocking-updates/ · 6. https://ios.cfw.guide/blocking-jailbreak-detection/
7. https://github.com/opa334/Dopamine/releases · 8. https://havoc.app/package/trollstorelite · 9. https://www.idownloadblog.com/2024/09/04/how-to-install-trollstore-lite/ (chỉ đọc được qua kết quả tìm kiếm)
10. https://github.com/EthanArbuckle/iPhone17-1_18.2_22C152_Restore · 11. https://github.com/pavunato/carsurf (docs/ios18-runtime-carplay-admission.md) · 12. https://github.com/HuzaifaAzhar/carplay-video-player
13. https://github.com/supertony0403/bordkino · 14. https://github.com/DOGKA/carstack · 15. https://github.com/Avangelista/CarTube/issues/52
