# Kèo Sân Cần Thơ

Web app tìm đối thủ đá giao hữu cho các đội bóng phong trào ở Cần Thơ.

## Cấu trúc thư mục

```
public/                  ← mọi thứ Netlify đưa lên web
  index.html, styles.css, app.js, data.js, firebase.js, firebase-config.js
firestore.rules          ← Security Rules của Firestore
firestore.indexes.json   ← chỉ mục (index) Firestore cần
firebase.json            ← cho Firebase CLI biết 2 file trên ở đâu
netlify.toml             ← cho Netlify biết chỉ đưa thư mục public lên
.github/workflows/deploy-firebase.yml  ← tự deploy rules khi có thay đổi
```

## Tự động deploy

- Đẩy code lên nhánh `main` → **Netlify** tự deploy web (thư mục `public`).
- Nếu `firestore.rules` / `firestore.indexes.json` thay đổi → **GitHub Actions** tự deploy lên Firebase.
- Chạy tay: tab **Actions** → **Deploy Firestore rules** → **Run workflow**.

## Bí mật

Khoá service account của Firebase chỉ nằm trong **GitHub → Settings → Secrets and variables → Actions → `FIREBASE_SERVICE_ACCOUNT`**.
Không bao giờ đưa file khoá `.json` vào repo, không gửi qua chat.
