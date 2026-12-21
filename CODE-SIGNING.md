# Chính sách ký mã / Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

Bản phát hành Windows (`FashionHoloAI-<phiên bản>-Setup.exe`, launcher `FashionHoloAI.exe` và `Uninstall.exe`) được ký số miễn phí nhờ SignPath.io, chứng chỉ do SignPath Foundation cấp. Chỉ file do GitHub Actions build từ mã nguồn công khai của kho này (khi đẩy tag `v*`) mới được gửi đi ký; mỗi lần ký phải được người phê duyệt dưới đây đồng ý.

## Vai trò / Team roles

- Committers and reviewers: [thành viên kho](https://github.com/sondv18/holo_fashion/graphs/contributors) / [repository members](https://github.com/sondv18/holo_fashion/graphs/contributors)
- Approvers: [chủ kho](https://github.com/sondv18) / [repository owner](https://github.com/sondv18)

Mọi thành viên có quyền ghi vào kho và mọi người phê duyệt đều bật xác thực nhiều lớp (MFA) cho GitHub và SignPath.
All team members with write access and all approvers use multi-factor authentication for GitHub and SignPath.

## Quyền riêng tư / Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. The only automatic connection is a periodic check for new versions (`api.github.com`, public release information of this repository only); it sends no personal or business data and can be turned off in Settings.

Phần mềm không gửi thông tin nào sang hệ thống khác trừ khi người dùng hoặc người cài đặt, vận hành yêu cầu. Kết nối tự động duy nhất là kiểm tra bản mới trên `api.github.com` (chỉ đọc thông tin phát hành công khai của kho này), không gửi dữ liệu cá nhân hay dữ liệu cửa hàng, và tắt được trong Cài đặt.
