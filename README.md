# Kèo Sân Cần Thơ

Web app tìm đối thủ đá giao hữu cho các đội bóng phong trào ở Cần Thơ.

## Cấu trúc thư mục

```
public/                  ← web tĩnh: được deploy lên Firebase Hosting
  index.html, styles.css, app.js, data.js, firebase.js, firebase-config.js
firestore.rules          ← Security Rules của Firestore
firestore.indexes.json   ← chỉ mục (index) Firestore cần
firebase.json            ← cấu hình Firebase Hosting + Firestore
.github/workflows/deploy-firebase.yml  ← tự deploy web + rules khi push main
```

## Tự động deploy

- Đẩy code lên nhánh `main` → **GitHub Actions** tự chạy workflow **"Deploy Kèo Sân lên Firebase"**:
  - Web (thư mục `public`) lên **Firebase Hosting**: https://keosan-9eab6.web.app
  - `firestore.rules` + `firestore.indexes.json` lên Firestore.
- Chạy tay: tab **Actions** → **Deploy Kèo Sân lên Firebase** → **Run workflow**.

## Chạy web trên máy

Web là ES module nên không mở được bằng cách double-click `index.html`.
Chạy server local trong thư mục dự án:

```
python -m http.server 8000 --directory public
```

rồi mở http://localhost:8000

## Quản trị, Hỗ trợ và thông báo Testing

- Tài khoản là Admin khi Firestore có document `admins/{uid}` (tạo tay trong Firebase Console).
- Trang **Quản trị** (`#admin`): xử lý báo cáo, xoá bình luận trong đánh giá, sửa hoặc tắt thông báo đầu trang.
- Trang **Tìm đội bóng**: Admin xoá được hồ sơ đội khác. Xoá `teams/{uid}` và số điện thoại, huỷ kèo sắp tới; trận đã đá, đánh giá và tài khoản đăng nhập được giữ.
- Trang **Hỗ trợ** (`#ho-tro`): người đã đăng nhập gửi báo cáo và xem phản hồi.

| Nơi lưu trên Firestore | Nội dung | Ai đọc | Ai ghi |
|---|---|---|---|
| `baoCao/{id}` | Báo cáo, trạng thái, phản hồi | Người gửi, Admin | Người gửi tạo; Admin đổi trạng thái và phản hồi |
| `baoCao/{id}/anh/chupManHinh` | Ảnh đã nén, tối đa 700.000 ký tự | Người gửi, Admin | Người gửi, cùng lúc tạo báo cáo |
| `baoCao/{id}/noiBo/ghiChu` | Ghi chú nội bộ | Admin | Admin |
| `settings/thongBao` | Nội dung và trạng thái bật/tắt thông báo | Mọi người | Admin |

Xoá bình luận chỉ làm trống `nhanXet` trong `danhGia/{id}`, số sao và nhãn được giữ.

## Bí mật

Khoá service account của Firebase chỉ nằm trong **GitHub → Settings → Secrets and variables → Actions → `FIREBASE_SERVICE_ACCOUNT`**.
Không bao giờ đưa file khoá `.json` vào repo, không gửi qua chat.
