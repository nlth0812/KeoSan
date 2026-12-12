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

## Bí mật

Khoá service account của Firebase chỉ nằm trong **GitHub → Settings → Secrets and variables → Actions → `FIREBASE_SERVICE_ACCOUNT`**.
Không bao giờ đưa file khoá `.json` vào repo, không gửi qua chat.
