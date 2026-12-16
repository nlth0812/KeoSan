// =============================================================
//  app.js — LOGIC & GIAO DIỆN của Kèo Sân
//  File này đọc dữ liệu từ data.js rồi "vẽ" ra từng trang.
//  Cách chuyển trang: dùng phần sau dấu # trên địa chỉ web
//    #trang-chu    → Trang chủ
//    #tim-keo      → Tìm kèo
//    #keo-k1       → Chi tiết kèo có id k1
//    #dang-keo     → Đăng kèo
//    #tim-dong-doi → Tìm đồng đội (kèo luyện tập, bấm "Tôi đá được")
//    #doi-cua-toi  → Đội bóng của tôi + Kèo của tôi
// =============================================================

import {
  theoDoiDangNhap, dangKyEmail, dangNhapEmail, dangNhapGoogle,
  guiEmailDatLaiMatKhau, dangXuat, layDoi, layLienHeDoi, luuDoi,
  ghiLuotTruyCap, laAdmin, layThongKe,
  dangKeo, layKeoSapToi, layKeo, layKeoCuaDoi, huyKeo,
  laySanBong, luuSan, xoaSan,
  guiYeuCau, rutYeuCau, layYeuCauCuaToi, layYeuCauCuaKeo, layYeuCauDaGui,
  chapNhanYeuCau, tuChoiYeuCau,
  hoanThanhTran, layDanhGiaNhanDuoc, layDanhGia,
  taoDongDoi, layDongDoiSapToi, binhChonDongDoi, boBinhChonDongDoi, xoaDongDoi,
  layCaiDat, luuCaiDat, themDanhMuc, xoaDanhMuc, suaDanhMuc, doiThuTu,
  guiYeuCauThanhVien, rutYeuCauThanhVien, layYeuCauThanhVienCuaToi,
  layYeuCauDoi, chapNhanThanhVien, tuChoiThanhVien, xoaThanhVien, doiTenThanhVien, layDoiDaThamGia,
  layDanhSachDoi, layYeuCauThanhVienDaGui, xemYeuCauVaoDoi,
  layDanhGiaMoiNhat, xoaBinhLuan, xoaDoi,
  guiBaoCao, layBaoCaoCuaToi, layBaoCaoMoiNhat, layAnhBaoCao, layGhiChuNoiBo, xuLyBaoCao,
  layThongBaoTesting, luuThongBaoTesting,
} from "./firebase.js";

const app = document.getElementById("app");

// Trạng thái đăng nhập (được cập nhật ở phần KHỞI ĐỘNG cuối file)
let nguoiDung = null;  // { uid, email, ten } hoặc null
let doiCuaToi = null;  // hồ sơ đội đọc từ Firestore, hoặc null nếu chưa tạo
let laAdminToi = false; // true nếu tài khoản có document admins/{uid}

// Settings từ Firestore (tải khi khởi động, override data.js)
let DS_KHU_VUC = KHU_VUC;
let DS_LOAI_SAN = LOAI_SAN;
let DS_TRINH_DO = TRINH_DO;
let DS_NHAN_DANH_GIA = NHAN_DANH_GIA;

async function taiSettings() {
  try {
    const data = await layCaiDat();
    if (data) {
      if (Array.isArray(data.khuVuc)) DS_KHU_VUC = data.khuVuc.map(x => x.ten);
      if (Array.isArray(data.loaiSan)) DS_LOAI_SAN = data.loaiSan;
      if (Array.isArray(data.trinhDo)) DS_TRINH_DO = data.trinhDo;
      if (Array.isArray(data.nhanDanhGia)) DS_NHAN_DANH_GIA = data.nhanDanhGia;
    }
  } catch (err) {
    console.warn("Không tải được settings, dùng mặc định:", err);
  }
}

// id đội của người đang đăng nhập (null nếu chưa có đội)
function idDoiToi() { return doiCuaToi ? doiCuaToi.id : null; }

// -------------------------------------------------------------
// 1. HÀM TIỆN ÍCH NHỎ
// -------------------------------------------------------------

// Chống chèn mã độc: mọi chữ do người dùng nhập đều phải đi qua hàm này
// trước khi đưa vào HTML.
function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

function tenLoaiSan(id) { return (DS_LOAI_SAN.find((s) => s.id === id) || {}).ten || id; }
function tenTrinhDo(id) { return (DS_TRINH_DO.find((t) => t.id === id) || {}).ten || id; }

function dinhDangTien(so) {
  return Number(so).toLocaleString("vi-VN") + "đ";
}

// "2026-12-08" → "Thứ Ba, 08/12"
function dinhDangNgay(chuoiNgay) {
  const [y, m, d] = chuoiNgay.split("-").map(Number);
  const ngay = new Date(y, m - 1, d);
  const thu = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"][ngay.getDay()];
  return `${thu}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

function homNay() { return ngaySau(0); } // ngaySau() nằm trong data.js

// Nhãn tương đối: "Hôm nay", "Ngày mai"
function nhanNgay(chuoiNgay) {
  if (chuoiNgay === homNay()) return "Hôm nay";
  if (chuoiNgay === ngaySau(1)) return "Ngày mai";
  return dinhDangNgay(chuoiNgay);
}

function optionsHtml(danhSach, giaTriDangChon, chuDau) {
  const dau = chuDau ? `<option value="">${chuDau}</option>` : "";
  return dau + danhSach.map((x) => {
    const id = typeof x === "string" ? x : x.id;
    const ten = typeof x === "string" ? x : x.ten;
    return `<option value="${escapeHtml(id)}" ${id === giaTriDangChon ? "selected" : ""}>${escapeHtml(ten)}</option>`;
  }).join("");
}

// -------------------------------------------------------------
// 2. KÈO TỪ FIRESTORE — vài hàm trợ giúp
// -------------------------------------------------------------

// Trang có thể tải chậm. Nếu người dùng đã bấm sang trang khác
// trong lúc chờ, ta KHÔNG vẽ đè lên trang mới.
function vanOTrang(hash) { return location.hash === hash; }

function dangTai(chu) { return `<div class="empty">${chu || "Đang tải..."}</div>`; }

// Báo lỗi. Nếu Firebase gửi kèm link tạo index (lỗi "failed-precondition"),
// hiện link đó để bạn bấm tạo.
function loiHtml(err) {
  const link = String((err && err.message) || "").match(/https:\/\/console\.firebase\.google\.com\S+/);
  return `<div class="notice notice-warn">${escapeHtml(loiTiengViet(err))}
    ${link ? `<br><a href="${escapeHtml(link[0])}" target="_blank" rel="noopener">Bấm vào đây để tạo index</a>, đợi vài phút rồi tải lại trang.` : ""}</div>`;
}

function laKeoCuaToi(k) {
  const toi = idDoiToi();
  return toi !== null && (k.doiDang === toi || k.doiNhan === toi);
}

// Kèo còn "mở" để đội khác nhận: chưa qua ngày và đang tìm / chờ xác nhận
function keoConMo(k) {
  return k.ngay >= homNay() && (k.trangThai === "dang-tim" || k.trangThai === "cho-xac-nhan");
}

function sapXepTheoGio(ds) {
  return ds.sort((a, b) => (a.ngay + a.gio).localeCompare(b.ngay + b.gio));
}

// -------------------------------------------------------------
// 3. THẺ KÈO (dùng lại ở nhiều trang)
// -------------------------------------------------------------
function theKeoHtml(k) {
  const tt = TRANG_THAI[trangThaiHienThi(k)];
  const cuaToi = k.doiDang === idDoiToi();
  return `
    <a class="match-card ${cuaToi ? "is-mine" : ""}" href="#keo-${encodeURIComponent(k.id)}">
      <div class="mc-time">
        <b>${escapeHtml(k.gio)}</b>
        <span>${escapeHtml(nhanNgay(k.ngay))}</span>
      </div>
      <div class="mc-body">
        <div class="match-top">
          <div class="match-team">${escapeHtml(k.doiTen)}${k.doiNhanTen ? ` <span class="vs">vs</span> ${escapeHtml(k.doiNhanTen)}` : ""}</div>
          <span class="status ${tt.mau}">${tt.ten}</span>
        </div>
        <div class="match-place">${icon("pin")}${escapeHtml(k.san)}, ${escapeHtml(k.diaChiSan ? k.diaChiSan + ", " : "")}${escapeHtml(k.khuVuc)}</div>
        <div class="chips">
          <span class="chip chip-pitch">${escapeHtml(tenLoaiSan(k.loaiSan))}</span>
          <span class="chip">${escapeHtml(tenTrinhDo(k.trinhDo))}</span>
          <span class="chip chip-fee">${dinhDangTien(k.phi)}</span>
          ${k.soDoiCan > 1 ? `<span class="chip">Cần ${Number(k.soDoiCan)} đội</span>` : ""}
          ${linkChiDuong(k) ? `<span class="chip chip-gps">Có định vị</span>` : ""}
          ${cuaToi ? `<span class="mine-tag">Đội bạn</span>` : ""}
          ${k.soYeuCauCho > 0 && keoConMo(k) ? `<span class="chip chip-req">${Number(k.soYeuCauCho)} yêu cầu</span>` : ""}
          ${canToiDanhGia(k) ? `<span class="chip chip-req">Chờ bạn đánh giá</span>` : ""}
        </div>
      </div>
    </a>`;
}

// Icon nét mảnh, tô theo màu chữ (dùng lại ở nhiều chỗ)
function icon(ten) {
  const p = {
    pin: '<path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
    paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6"/>',
    gps: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  }[ten] || "";
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
}

// Trận mình tham gia, đã tới ngày đá, mà mình chưa bấm Hoàn thành
function canToiDanhGia(k) {
  if (!laKeoCuaToi(k) || k.ngay > homNay()) return false;
  if (k.trangThai !== "da-chot" && k.trangThai !== "da-da") return false;
  return k.doiDang === idDoiToi() ? !k.chuKeoXong : !k.doiNhanXong;
}

function danhSachHtml(ds, thongBaoRong) {
  if (ds.length === 0) return `<div class="empty">${thongBaoRong}</div>`;
  return `<div class="grid">${ds.map(theKeoHtml).join("")}</div>`;
}

// -------------------------------------------------------------
// 4. CÁC TRANG
// -------------------------------------------------------------

// ---- Trang chủ ----
async function trangChu() {
  const hash = location.hash;
  app.innerHTML = `
    <section class="hero">
      <svg class="hero-pitch" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect x="14" y="14" width="372" height="232" />
        <line x1="200" y1="14" x2="200" y2="246" />
        <circle cx="200" cy="130" r="42" />
        <circle cx="200" cy="130" r="3" class="dot" />
        <rect x="14" y="70" width="52" height="120" />
        <rect x="334" y="70" width="52" height="120" />
      </svg>
      <div class="hero-inner">
        <h1>Tìm đối thủ đá giao hữu ở Cần Thơ</h1>
        <p class="hero-sub">Đăng kèo trong một phút. Đội khác ở Ninh Kiều, Cái Răng, Bình Thủy… thấy ngay và gửi yêu cầu. Chốt xong là có số điện thoại của nhau.</p>
        <div class="hero-actions">
          <a class="btn btn-cone" href="#tim-keo">Tìm kèo</a>
          <a class="btn btn-chalk" href="#dang-keo">Đăng kèo</a>
        </div>
      </div>
    </section>

    <div class="steps">
      <div class="step"><div class="step-num">1</div><div><b>Đăng kèo</b><span class="small">Ngày giờ, sân, trình độ, phí dự kiến.</span></div></div>
      <div class="step"><div class="step-num">2</div><div><b>Nhận yêu cầu</b><span class="small">Đội khác xem kèo và gửi yêu cầu nhận.</span></div></div>
      <div class="step"><div class="step-num">3</div><div><b>Chốt kèo</b><span class="small">Chấp nhận một đội, hai bên thấy số liên hệ.</span></div></div>
      <div class="step"><div class="step-num">4</div><div><b>Đá & đánh giá</b><span class="small">Sau trận, hai đội chấm lối chơi của nhau.</span></div></div>
    </div>

    <div class="section-head">
      <h2>Kèo sắp diễn ra</h2>
      <a href="#tim-keo">Xem tất cả →</a>
    </div>
    <div id="keo-moi">${dangTai()}</div>
  `;
  try {
    const ds = sapXepTheoGio((await layKeoSapToi(homNay())).filter(keoConMo)).slice(0, 3);
    if (!vanOTrang(hash)) return;
    document.getElementById("keo-moi").innerHTML =
      danhSachHtml(ds, `Chưa có kèo nào. <a href="#dang-keo">Hãy là đội đầu tiên đăng kèo!</a>`);
  } catch (err) {
    console.error(err);
    if (vanOTrang(hash)) document.getElementById("keo-moi").innerHTML = loiHtml(err);
  }
}

// ---- Tìm kèo ----
// Bộ lọc được nhớ trong biến này khi bạn chuyển qua lại giữa các trang
const boLoc = { khuVuc: "", ngay: "", loaiSan: "", trinhDo: "" };

async function trangTimKeo() {
  const hash = location.hash;
  app.innerHTML = `
    <h1>Tìm kèo</h1>
    <form class="filters" id="form-loc">
      <div class="field">
        <label for="loc-khu-vuc">Khu vực</label>
        <select id="loc-khu-vuc" name="khuVuc">${optionsHtml(DS_KHU_VUC, boLoc.khuVuc, "Tất cả")}</select>
      </div>
      <div class="field">
        <label for="loc-ngay">Ngày</label>
        <input id="loc-ngay" name="ngay" type="date" min="${homNay()}" value="${escapeHtml(boLoc.ngay)}" />
      </div>
      <div class="field">
        <label for="loc-loai-san">Loại sân</label>
        <select id="loc-loai-san" name="loaiSan">${optionsHtml(DS_LOAI_SAN, boLoc.loaiSan, "Tất cả")}</select>
      </div>
      <div class="field">
        <label for="loc-trinh-do">Trình độ</label>
        <select id="loc-trinh-do" name="trinhDo">${optionsHtml(DS_TRINH_DO, boLoc.trinhDo, "Tất cả")}</select>
      </div>
      <div class="actions">
        <span class="result-count" id="so-ket-qua"></span>
        <button type="button" class="btn btn-outline" id="xoa-loc">Xoá lọc</button>
      </div>
    </form>
    <div id="ket-qua">${dangTai("Đang tải danh sách kèo...")}</div>
  `;

  // Tải danh sách 1 lần, sau đó lọc ngay trên máy (nhanh, không tốn lượt đọc)
  let dsKeo = null;

  function veKetQua() {
    if (!dsKeo) return;
    const ds = dsKeo.filter((k) =>
      (!boLoc.khuVuc || k.khuVuc === boLoc.khuVuc) &&
      (!boLoc.ngay || k.ngay === boLoc.ngay) &&
      (!boLoc.loaiSan || k.loaiSan === boLoc.loaiSan) &&
      (!boLoc.trinhDo || k.trinhDo === boLoc.trinhDo));
    document.getElementById("so-ket-qua").textContent = `${ds.length} kèo phù hợp`;
    document.getElementById("ket-qua").innerHTML = danhSachHtml(ds, dsKeo.length === 0
      ? `Chưa có kèo nào đang mở. <a href="#dang-keo">Đăng kèo đầu tiên</a>`
      : "Không có kèo nào khớp bộ lọc. Thử bỏ bớt điều kiện, hoặc tự đăng kèo.");
  }

  document.getElementById("form-loc").addEventListener("input", (e) => {
    boLoc[e.target.name] = e.target.value;
    veKetQua();
  });
  document.getElementById("xoa-loc").addEventListener("click", () => {
    Object.keys(boLoc).forEach((k) => (boLoc[k] = ""));
    document.getElementById("form-loc").reset();
    veKetQua();
  });

  try {
    const ds = await layKeoSapToi(homNay());
    if (!vanOTrang(hash)) return;
    dsKeo = sapXepTheoGio(ds.filter(keoConMo));
    veKetQua();
  } catch (err) {
    console.error(err);
    if (vanOTrang(hash)) document.getElementById("ket-qua").innerHTML = loiHtml(err);
  }
}

// ---- Chi tiết kèo ----
async function trangChiTiet(id, thongBao) {
  const hash = location.hash;
  app.innerHTML = `<a class="back" href="#tim-keo">← Quay lại danh sách</a>${dangTai()}`;

  // Đọc kèo; nếu đã đăng nhập thì đọc thêm yêu cầu liên quan
  let k, yeuCauCuaToi = null, dsYeuCau = [];
  let lienHe = null, loiLienHe = null;
  let diemDoiDang = null;        // điểm đánh giá của đội đăng kèo
  const diemDoiGui = {};         // điểm của từng đội gửi yêu cầu (cho chủ kèo xem)
  let dgCuaToi = null, dgDoiKia = null; // đánh giá 2 chiều của trận này
  try {
    k = await layKeo(id);
    if (k) diemDoiDang = tinhDiem(await layDanhGiaNhanDuoc(k.doiDang));
    if (k && nguoiDung) {
      if (k.doiDang === nguoiDung.uid) {
        if (keoConMo(k)) {
          dsYeuCau = await layYeuCauCuaKeo(id, nguoiDung.uid);
          await Promise.all(dsYeuCau.map(async (y) => {
            diemDoiGui[y.doiGui] = tinhDiem(await layDanhGiaNhanDuoc(y.doiGui));
          }));
        }
      } else {
        yeuCauCuaToi = await layYeuCauCuaToi(id, nguoiDung.uid);
      }
      // Kèo đã chốt / đã đá và mình là một trong hai đội → đọc số của đội kia
      // và đánh giá 2 chiều. Firestore chỉ cho đọc số khi có "ketNoi" (xem firestore.rules).
      if ((k.trangThai === "da-chot" || k.trangThai === "da-da") && laKeoCuaToi(k)) {
        const doiKia = k.doiDang === nguoiDung.uid ? k.doiNhan : k.doiDang;
        try { lienHe = await layLienHeDoi(doiKia); }
        catch (e) { console.error(e); loiLienHe = e; }
        [dgCuaToi, dgDoiKia] = await Promise.all([layDanhGia(id, nguoiDung.uid), layDanhGia(id, doiKia)]);
      }
    }
  } catch (err) {
    console.error(err);
    if (vanOTrang(hash)) app.innerHTML = `<a class="back" href="#tim-keo">← Quay lại</a>${loiHtml(err)}`;
    return;
  }
  if (!vanOTrang(hash)) return;
  if (!k) {
    app.innerHTML = `<a class="back" href="#tim-keo">← Quay lại</a><div class="empty">Không tìm thấy kèo này. Có thể link bị sai.</div>`;
    return;
  }

  const tt = TRANG_THAI[trangThaiHienThi(k)];
  const cuaToi = nguoiDung && k.doiDang === nguoiDung.uid;
  const daQuaNgay = k.ngay < homNay();
  const soYeuCau = k.soYeuCauCho || 0;

  // ----- Khu vực hành động: tuỳ bạn là ai và kèo đang ở trạng thái nào -----
  let hanhDongHtml = "";

  if (cuaToi && keoConMo(k)) {
    // CHỦ KÈO: xem danh sách đội đã gửi yêu cầu
    const dsCho = dsYeuCau.filter((y) => y.trangThai === "cho")
      .sort((a, b) => (a.taoLuc?.seconds || 0) - (b.taoLuc?.seconds || 0));
    hanhDongHtml = `
      <h3>Yêu cầu nhận kèo (${dsCho.length})</h3>
      ${dsCho.length === 0
        ? `<p class="team-meta">Chưa có đội nào gửi yêu cầu. Chia sẻ link kèo này để nhiều đội thấy hơn.</p>`
        : dsCho.map((y) => `
          <div class="request">
            <div class="team-avatar sm">${escapeHtml(y.doiTen[0].toUpperCase())}</div>
            <div class="request-body">
              <b>${escapeHtml(y.doiTen)}</b>
              <span class="team-meta">Trình độ: ${escapeHtml(tenTrinhDo(y.doiTrinhDo))} · ${escapeHtml(y.doiTruong)} · ${escapeHtml(thoiGianTruoc(y.taoLuc))}</span>
              ${diemHtml(diemDoiGui[y.doiGui])}
              ${y.loiNhan ? `<p class="request-msg">“${escapeHtml(y.loiNhan)}”</p>` : ""}
              <div class="btn-row" data-vung="${escapeHtml(y.doiGui)}">
                <button class="btn btn-primary" data-chap-nhan="${escapeHtml(y.doiGui)}" data-ten="${escapeHtml(y.doiTen)}">Chấp nhận</button>
                <button class="btn btn-outline" data-tu-choi="${escapeHtml(y.doiGui)}" data-ten="${escapeHtml(y.doiTen)}">Từ chối</button>
              </div>
            </div>
          </div>`).join("")}
      ${dsCho.length ? `<p class="team-meta">Chấp nhận 1 đội là kèo được chốt: hai đội thấy số điện thoại của nhau, các đội còn lại tự động bị từ chối.</p>` : ""}
      <div id="thong-bao-tra-loi" aria-live="polite"></div>
      <div id="vung-huy" style="margin-top:14px">
        <button class="btn btn-outline btn-block" id="nut-huy">Huỷ kèo này</button>
      </div>`;
  } else if (keoConMo(k) && !(yeuCauCuaToi && yeuCauCuaToi.trangThai === "tu-choi")) {
    // ĐỘI KHÁC: gửi / rút yêu cầu
    if (!nguoiDung) {
      hanhDongHtml = `<a class="btn btn-primary btn-block" href="#doi-cua-toi">Đăng nhập để gửi yêu cầu</a>`;
    } else if (!doiCuaToi) {
      hanhDongHtml = `<a class="btn btn-primary btn-block" href="#doi-cua-toi">Tạo hồ sơ đội để gửi yêu cầu</a>`;
    } else if (yeuCauCuaToi) {
      hanhDongHtml = `
        <div class="notice notice-info">
          📨 Đội bạn đã gửi yêu cầu ${escapeHtml(thoiGianTruoc(yeuCauCuaToi.taoLuc))}. Đang chờ <b>${escapeHtml(k.doiTen)}</b> trả lời.
          ${yeuCauCuaToi.loiNhan ? `<br>Lời nhắn: “${escapeHtml(yeuCauCuaToi.loiNhan)}”` : ""}
        </div>
        <div id="vung-rut"><button class="btn btn-outline btn-block" id="nut-rut">Rút yêu cầu</button></div>`;
    } else {
      hanhDongHtml = `
        <form id="form-yeu-cau" novalidate>
          <div class="field">
            <label for="yc-loi-nhan">Lời nhắn cho ${escapeHtml(k.doiTen)} (không bắt buộc)</label>
            <textarea id="yc-loi-nhan" name="loiNhan" rows="2" maxlength="200" placeholder="VD: Đội mình trình độ tương đương, chia đôi tiền sân nhé!"></textarea>
          </div>
          <div id="thong-bao-yc" aria-live="polite"></div>
          <button class="btn btn-primary btn-block" type="submit" style="margin-top:10px">Gửi yêu cầu nhận kèo</button>
          <p class="team-meta">Gửi với tên đội <b>${escapeHtml(doiCuaToi.ten)}</b>. Số điện thoại chỉ được chia sẻ khi kèo được chốt.</p>
        </form>`;
    }
  } else if ((k.trangThai === "da-chot" || k.trangThai === "da-da") && laKeoCuaToi(k)) {
    // HAI ĐỘI ĐÃ CHỐT: hiện liên hệ của đội kia
    const tenDoiKia = cuaToi ? k.doiNhanTen : k.doiTen;
    const daDa = trangThaiHienThi(k) === "da-da";
    let soHtml;
    if (lienHe) {
      const soGoi = lienHe.replace(/[^\d+]/g, "");
      soHtml = `<a class="phone" href="tel:${escapeHtml(soGoi)}">📞 ${escapeHtml(lienHe)}</a>
        <span class="team-meta">Bấm để gọi, hoặc tìm số này trên Zalo.</span>`;
    } else {
      soHtml = `<span class="team-meta">Chưa đọc được số liên hệ${loiLienHe ? `: ${escapeHtml(loiTiengViet(loiLienHe))}` : "."}</span>`;
    }
    hanhDongHtml = `
      <div class="confirmed">
        <div class="confirmed-title">${daDa ? "🏁 Trận đã diễn ra" : "🤝 Đã chốt kèo"} với <b>${escapeHtml(tenDoiKia)}</b></div>
        ${soHtml}
        ${daDa ? "" : `<p class="team-meta" style="margin:8px 0 0">Hai đội tự liên hệ để xác nhận giờ, sân, màu áo và cách chia tiền sân.</p>`}
      </div>
      ${phanHoanThanhHtml(k, tenDoiKia, dgCuaToi, dgDoiKia)}
      ${cuaToi && !daDa && k.trangThai === "da-chot" && k.ngay > homNay() ? `
        <div id="vung-huy" style="margin-top:14px">
          <button class="btn btn-outline btn-block" id="nut-huy">Huỷ kèo đã chốt</button>
        </div>` : ""}`;
  } else if (yeuCauCuaToi && yeuCauCuaToi.trangThai === "tu-choi") {
    hanhDongHtml = `<div class="notice notice-warn">${escapeHtml(k.doiTen)} đã từ chối yêu cầu của đội bạn${k.trangThai === "da-chot" ? " (kèo đã chốt với đội khác)" : ""}.</div>`;
  } else if (k.trangThai === "da-chot" || k.trangThai === "da-da") {
    hanhDongHtml = `<div class="notice notice-info">Kèo này đã chốt đối thủ${k.doiNhanTen ? `: ${escapeHtml(k.doiNhanTen)}` : ""}.</div>`;
  } else if (k.trangThai === "da-huy") {
    hanhDongHtml = `<div class="notice notice-warn">Kèo này đã bị huỷ.</div>`;
  } else if (daQuaNgay && (k.trangThai === "dang-tim" || k.trangThai === "cho-xac-nhan")) {
    hanhDongHtml = `<div class="notice notice-info">Kèo đã qua ngày mà chưa chốt được đối thủ.</div>`;
  } else if (nguoiDung && doiCuaToi && !laKeoCuaToi(k)) {
    // Thành viên khác: có thể xin vào đội đã đăng kèo
    hanhDongHtml = `
      <button class="btn btn-outline btn-block" id="xin-vao-doi">👋 Xin vào đội ${escapeHtml(k.doiTen)}</button>
      <p class="team-meta" style="margin-top:6px">Bạn muốn là thành viên của đội này? Gửi yêu cầu, đội trưởng sẽ duyệt.</p>`;
  }

  const thongBaoHtml = {
    "da-dang": `<div class="notice notice-ok">✅ Đã đăng kèo! Mọi người vào mục Tìm kèo đều thấy kèo này.</div>`,
    "da-gui": `<div class="notice notice-ok">✅ Đã gửi yêu cầu! ${escapeHtml(k.doiTen)} sẽ thấy yêu cầu của bạn trong kèo này.</div>`,
    "da-rut": `<div class="notice notice-ok">Đã rút yêu cầu.</div>`,
    "da-chot": `<div class="notice notice-ok">🎉 Đã chốt kèo! Số điện thoại của đội kia hiện bên dưới.</div>`,
    "da-tu-choi": `<div class="notice notice-ok">Đã từ chối yêu cầu.</div>`,
    "da-hoan-thanh": `<div class="notice notice-ok">🏁 Đã hoàn thành trận và gửi đánh giá. Cảm ơn bạn!</div>`,
  }[thongBao] || "";

  app.innerHTML = `
    <a class="back" href="#tim-keo">← Quay lại danh sách</a>
    ${thongBaoHtml}
    <article class="detail">
      <div class="match-top">
        <div>
          <h1 style="font-size:1.4rem">${escapeHtml(k.doiTen)}</h1>
          <div class="team-meta">Đội trưởng: ${escapeHtml(k.doiTruong)} · Trình độ đội: ${escapeHtml(tenTrinhDo(k.doiTrinhDo))}</div>
          ${diemHtml(diemDoiDang)}
        </div>
        <span class="status ${tt.mau}">${tt.ten}</span>
      </div>
      <dl>
        <dt>Thời gian</dt><dd>${escapeHtml(k.gio)} · ${escapeHtml(dinhDangNgay(k.ngay))}</dd>
        <dt>Sân</dt><dd>${escapeHtml(k.san)} (${escapeHtml(k.khuVuc)})
          ${k.diaChiSan ? `<div class="team-meta" style="font-weight:400">${escapeHtml(k.diaChiSan)}</div>` : ""}
          ${linkChiDuong(k) ? `<div style="margin-top:8px">${nutChiDuongHtml(k)}</div>` : ""}</dd>
        <dt>Loại sân</dt><dd>${escapeHtml(tenLoaiSan(k.loaiSan))}</dd>
        <dt>Trình độ muốn</dt><dd>${escapeHtml(tenTrinhDo(k.trinhDo))}</dd>
        <dt>Phí sân dự kiến</dt><dd>${dinhDangTien(k.phi)}</dd>
        <dt>Số đội cần</dt><dd>${Number(k.soDoiCan)}</dd>
        ${keoConMo(k) ? `<dt>Yêu cầu</dt><dd>${soYeuCau > 0 ? `${soYeuCau} đội đang chờ trả lời` : "Chưa có"}</dd>` : ""}
        ${k.ghiChu ? `<dt>Ghi chú</dt><dd style="font-weight:400">${escapeHtml(k.ghiChu)}</dd>` : ""}
      </dl>
      ${hanhDongHtml}
    </article>
  `;

  // ----- Xin vào đội -----
  const nutXinVaoDoi = document.getElementById("xin-vao-doi");
  if (nutXinVaoDoi) {
    nutXinVaoDoi.addEventListener("click", async () => {
      const loiNhan = prompt("Lời nhắn xin vào đội (không bắt buộc):", "Tôi muốn tham gia đội này.");
      try {
        await guiYeuCauThanhVien(k.doiDang, nguoiDung.uid, loiNhan || "");
        nutXinVaoDoi.outerHTML = `<div class="notice notice-ok">✅ Đã gửi yêu cầu vào đội. Đội trưởng sẽ duyệt.</div>`;
      } catch (err) {
        alert("Lỗi: " + loiTiengViet(err));
      }
    });
  }

  // ----- Gửi yêu cầu -----
  const formYc = document.getElementById("form-yeu-cau");
  if (formYc) {
    formYc.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nut = formYc.querySelector("button[type=submit]");
      nut.disabled = true;
      nut.textContent = "Đang gửi...";
      try {
        await guiYeuCau(id, nguoiDung.uid, doiCuaToi, formYc.loiNhan.value.trim());
        trangChiTiet(id, "da-gui"); // tải lại từ máy chủ để thấy trạng thái thật
      } catch (err) {
        console.error(err);
        document.getElementById("thong-bao-yc").innerHTML = loiHtml(err);
        nut.disabled = false;
        nut.textContent = "Gửi yêu cầu nhận kèo";
      }
    });
  }

  // ----- Rút yêu cầu (hỏi lại ngay trên trang) -----
  const nutRut = document.getElementById("nut-rut");
  if (nutRut) {
    nutRut.addEventListener("click", () => {
      const vung = document.getElementById("vung-rut");
      vung.innerHTML = `
        <div class="notice notice-warn">Rút yêu cầu? ${escapeHtml(k.doiTen)} sẽ không thấy đội bạn trong danh sách nữa.</div>
        <div class="btn-row">
          <button class="btn btn-outline" id="rut-khong">Không</button>
          <button class="btn btn-danger" id="rut-co" style="flex:1">Rút yêu cầu</button>
        </div>`;
      document.getElementById("rut-khong").addEventListener("click", () => trangChiTiet(id));
      const nutCo = document.getElementById("rut-co");
      nutCo.addEventListener("click", async () => {
        nutCo.disabled = true;
        try {
          await rutYeuCau(id, nguoiDung.uid);
          trangChiTiet(id, "da-rut");
        } catch (err) {
          vung.innerHTML = loiHtml(err);
        }
      });
    });
  }

  // ----- Hoàn thành trận & đánh giá -----
  const formHt = document.getElementById("form-hoan-thanh");
  if (formHt) {
    // Tô sáng các ngôi sao khi chọn
    const capNhatSao = () => {
      const chon = Number((formHt.querySelector("input[name=soSao]:checked") || {}).value || 0);
      formHt.querySelectorAll(".star").forEach((el) => el.classList.toggle("on", Number(el.dataset.v) <= chon));
      formHt.querySelector("#chu-sao").textContent = chon ? ["", "Rất tệ", "Chưa tốt", "Bình thường", "Tốt", "Tuyệt vời"][chon] : "";
    };
    formHt.addEventListener("change", (e) => {
      if (e.target.name === "soSao") capNhatSao();
      if (e.target.name === "tags") {
        const daChon = formHt.querySelectorAll("input[name=tags]:checked");
        if (daChon.length > 5) e.target.checked = false; // tối đa 5 nhãn
      }
    });
    formHt.addEventListener("submit", async (e) => {
      e.preventDefault();
      const tb = document.getElementById("thong-bao-ht");
      const soSao = Number((formHt.querySelector("input[name=soSao]:checked") || {}).value || 0);
      if (!soSao) {
        tb.innerHTML = `<div class="notice notice-warn">Chọn số sao cho lối chơi của đội bạn.</div>`;
        return;
      }
      const tags = [...formHt.querySelectorAll("input[name=tags]:checked")].map((c) => c.value);
      const nut = formHt.querySelector("button[type=submit]");
      nut.disabled = true;
      nut.textContent = "Đang gửi...";
      try {
        await hoanThanhTran(id, nguoiDung.uid, doiCuaToi, { soSao, tags, nhanXet: formHt.nhanXet.value.trim() });
        trangChiTiet(id, "da-hoan-thanh");
      } catch (err) {
        console.error(err);
        tb.innerHTML = loiHtml(err);
        nut.disabled = false;
        nut.textContent = "Hoàn thành & gửi đánh giá";
      }
    });
  }

  // ----- Chấp nhận / Từ chối (chủ kèo), hỏi lại ngay trên trang -----
  function hoiLai(nut, cauHoi, chuNutCo, laNguyHiem, hanhDong, thongBaoSau) {
    const vung = nut.closest(".btn-row");
    const vungCu = vung.innerHTML;
    vung.innerHTML = `
      <div class="notice notice-warn" style="width:100%;margin:0 0 8px">${cauHoi}</div>
      <button class="btn btn-outline" data-khong>Không</button>
      <button class="btn ${laNguyHiem ? "btn-danger" : "btn-primary"}" data-co style="flex:1">${chuNutCo}</button>`;
    vung.querySelector("[data-khong]").addEventListener("click", () => trangChiTiet(id));
    const nutCo = vung.querySelector("[data-co]");
    nutCo.addEventListener("click", async () => {
      nutCo.disabled = true;
      nutCo.textContent = "Đang xử lý...";
      try {
        await hanhDong();
        trangChiTiet(id, thongBaoSau);
      } catch (err) {
        console.error(err);
        vung.innerHTML = vungCu;
        document.getElementById("thong-bao-tra-loi").innerHTML = loiHtml(err);
        ganNutTraLoi(vung);
      }
    });
  }
  function ganNutTraLoi(goc) {
    goc.querySelectorAll("[data-chap-nhan]").forEach((nut) => {
      nut.addEventListener("click", () => {
        const khac = soYeuCau - 1;
        hoiLai(nut,
          `Chốt kèo với <b>${escapeHtml(nut.dataset.ten)}</b>?${khac > 0 ? ` ${khac} đội còn lại sẽ tự động bị từ chối.` : ""}`,
          "Chốt kèo", false,
          () => chapNhanYeuCau(id, nguoiDung.uid, nut.dataset.chapNhan), "da-chot");
      });
    });
    goc.querySelectorAll("[data-tu-choi]").forEach((nut) => {
      nut.addEventListener("click", () => {
        hoiLai(nut, `Từ chối <b>${escapeHtml(nut.dataset.ten)}</b>?`, "Từ chối", true,
          () => tuChoiYeuCau(id, nut.dataset.tuChoi), "da-tu-choi");
      });
    });
  }
  ganNutTraLoi(app);

  // ----- Huỷ kèo (chủ kèo) -----
  const nutHuy = document.getElementById("nut-huy");
  if (nutHuy) {
    nutHuy.addEventListener("click", () => {
      const vung = document.getElementById("vung-huy");
      vung.innerHTML = `
        <div class="notice notice-warn">Huỷ kèo này? Việc này không khôi phục được.
          ${k.trangThai === "da-chot" ? `<br>Hãy báo trước cho <b>${escapeHtml(k.doiNhanTen)}</b> qua điện thoại.` : ""}
          ${soYeuCau > 0 ? `<br>${soYeuCau} đội đang chờ sẽ thấy kèo đã bị huỷ.` : ""}</div>
        <div class="btn-row">
          <button class="btn btn-outline" id="huy-khong">Không</button>
          <button class="btn btn-danger" id="huy-co" style="flex:1">Huỷ kèo</button>
        </div>`;
      document.getElementById("huy-khong").addEventListener("click", () => trangChiTiet(id));
      const nutCo = document.getElementById("huy-co");
      nutCo.addEventListener("click", async () => {
        nutCo.disabled = true;
        try {
          await huyKeo(id);
          trangChiTiet(id);
        } catch (err) {
          vung.innerHTML = loiHtml(err);
        }
      });
    });
  }
}

// "vừa xong", "15 phút trước", "3 giờ trước", "2 ngày trước"
function thoiGianTruoc(ts) {
  if (!ts || !ts.seconds) return "vừa xong";
  const giay = Math.floor(Date.now() / 1000) - ts.seconds;
  if (giay < 60) return "vừa xong";
  if (giay < 3600) return `${Math.floor(giay / 60)} phút trước`;
  if (giay < 86400) return `${Math.floor(giay / 3600)} giờ trước`;
  return `${Math.floor(giay / 86400)} ngày trước`;
}

// Trạng thái để HIỂN THỊ: kèo đã chốt mà đã qua ngày đá → "Đã đá"
function trangThaiHienThi(k) {
  if (k.trangThai === "da-chot" && k.ngay < homNay()) return "da-da";
  return TRANG_THAI[k.trangThai] ? k.trangThai : "dang-tim";
}


// -------------------------------------------------------------
// ĐÁNH GIÁ — các hàm hiển thị
// -------------------------------------------------------------

// Từ danh sách đánh giá → { tb: 4.3, so: 6, tags: {fair-play: 3, ...} } hoặc null
function tinhDiem(ds) {
  if (!ds || ds.length === 0) return null;
  const tong = ds.reduce((t, d) => t + d.soSao, 0);
  const tags = {};
  ds.forEach((d) => (d.tags || []).forEach((t) => (tags[t] = (tags[t] || 0) + 1)));
  return { tb: tong / ds.length, so: ds.length, tags };
}

function tenNhan(id) { return (DS_NHAN_DANH_GIA.find((n) => n.id === id) || { ten: id }).ten; }
function laNhanTot(id) { return (DS_NHAN_DANH_GIA.find((n) => n.id === id) || {}).tot !== false; }

function saoChu(n) { return "★".repeat(n) + "☆".repeat(5 - n); }

// Dòng nhỏ "⭐ 4.3 · 6 đánh giá · Fair-play (3)"
function diemHtml(diem) {
  if (!diem) return `<div class="rating muted">Chưa có đánh giá</div>`;
  const nhanNoiBat = Object.entries(diem.tags).sort((a, b) => b[1] - a[1]).slice(0, 2)
    .map(([id, so]) => `<span class="tag ${laNhanTot(id) ? "" : "tag-bad"}">${escapeHtml(tenNhan(id))} (${so})</span>`).join("");
  return `<div class="rating"><b>⭐ ${diem.tb.toFixed(1)}</b> · ${diem.so} đánh giá ${nhanNoiBat}</div>`;
}

// Khung hiển thị 1 đánh giá
function theDanhGiaHtml(dg, tieuDe) {
  return `
    <div class="review">
      <div class="review-head">
        <span>${tieuDe}</span>
        <span class="stars-text" aria-label="${dg.soSao} trên 5 sao">${saoChu(dg.soSao)}</span>
      </div>
      ${(dg.tags || []).length ? `<div class="chips">${dg.tags.map((t) =>
        `<span class="tag ${laNhanTot(t) ? "" : "tag-bad"}">${escapeHtml(tenNhan(t))}</span>`).join("")}</div>` : ""}
      ${dg.nhanXet ? `<p class="review-text">“${escapeHtml(dg.nhanXet)}”</p>` : ""}
    </div>`;
}

// Phần "Hoàn thành & đánh giá" trong chi tiết kèo đã chốt
function phanHoanThanhHtml(k, tenDoiKia, dgCuaToi, dgDoiKia) {
  const toiLaChu = k.doiDang === idDoiToi();
  const kiaDaXong = toiLaChu ? k.doiNhanXong : k.chuKeoXong;

  // Chưa tới ngày đá
  if (k.ngay > homNay()) {
    return `<p class="team-meta" style="margin-top:12px">Sau trận, đội trưởng bấm <b>Hoàn thành</b> để đánh giá lối chơi của ${escapeHtml(tenDoiKia)}.</p>`;
  }

  // Mình đã đánh giá
  if (dgCuaToi) {
    return `
      <h3>Đánh giá trận đấu</h3>
      ${theDanhGiaHtml(dgCuaToi, `Bạn đánh giá <b>${escapeHtml(tenDoiKia)}</b>`)}
      ${dgDoiKia
        ? theDanhGiaHtml(dgDoiKia, `<b>${escapeHtml(tenDoiKia)}</b> đánh giá đội bạn`)
        : `<p class="team-meta">${escapeHtml(tenDoiKia)} ${kiaDaXong ? "đã hoàn thành" : "chưa bấm hoàn thành"}.</p>`}`;
  }

  // Chưa đánh giá → form
  return `
    <form id="form-hoan-thanh" class="rate-form" novalidate>
      <h3>Hoàn thành trận & đánh giá ${escapeHtml(tenDoiKia)}</h3>
      <fieldset class="field">
        <legend>Lối chơi của đội bạn *</legend>
        <div class="stars" role="radiogroup">
          ${[1, 2, 3, 4, 5].map((v) => `
            <label class="star" data-v="${v}">
              <input type="radio" name="soSao" value="${v}" /><span aria-hidden="true">★</span>
              <span class="sr-only">${v} sao</span>
            </label>`).join("")}
          <span id="chu-sao" class="team-meta"></span>
        </div>
      </fieldset>
      <fieldset class="field">
        <legend>Điểm nổi bật <span class="hint">(tối đa 5)</span></legend>
        <div class="check-row">
          ${DS_NHAN_DANH_GIA.map((n) => `
            <label class="check ${n.tot ? "" : "check-bad"}"><input type="checkbox" name="tags" value="${n.id}" /> ${escapeHtml(n.ten)}</label>`).join("")}
        </div>
      </fieldset>
      <div class="field">
        <label for="ht-nhan-xet">Nhận xét (không bắt buộc)</label>
        <textarea id="ht-nhan-xet" name="nhanXet" rows="2" maxlength="300" placeholder="VD: Đội đá đẹp, đúng giờ, hẹn kèo sau!"></textarea>
      </div>
      <div id="thong-bao-ht" aria-live="polite"></div>
      <button class="btn btn-primary btn-block" type="submit">Hoàn thành & gửi đánh giá</button>
      <p class="team-meta">Đánh giá không sửa được sau khi gửi và sẽ hiện công khai trên hồ sơ của ${escapeHtml(tenDoiKia)}.</p>
    </form>`;
}

// ---- Đăng kèo ----
function trangDangKeo() {
  // Phải đăng nhập và có hồ sơ đội thì mới đăng kèo được
  if (!nguoiDung || !doiCuaToi) {
    app.innerHTML = `
      <h1>Đăng kèo</h1>
      <div class="empty">
        <p>${!nguoiDung ? "Bạn cần đăng nhập để đăng kèo." : "Bạn cần tạo hồ sơ đội trước khi đăng kèo."}</p>
        <a class="btn btn-primary" href="#doi-cua-toi">${!nguoiDung ? "Đăng nhập" : "Tạo hồ sơ đội"}</a>
      </div>`;
    return;
  }
  const doi = doiCuaToi;
  app.innerHTML = `
    <h1>Đăng kèo</h1>
    <p class="team-meta">Đăng với tên đội <b>${escapeHtml(doi.ten)}</b>. Số điện thoại của bạn không hiện trên kèo.</p>
    <form class="form-card" id="form-dang" novalidate>
      <div class="form-grid">
        <div class="field">
          <label for="f-ngay">Ngày đá *</label>
          <input id="f-ngay" name="ngay" type="date" min="${homNay()}" required />
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="f-gio">Giờ bắt đầu *</label>
          <input id="f-gio" name="gio" type="time" required />
          <span class="error"></span>
        </div>
        <div class="field span-2" id="chon-san-vung">
          <label for="f-chon-san">Sân *</label>
          <select id="f-chon-san" name="chonSan" disabled><option value="">Đang tải danh sách sân...</option></select>
          <span class="hint">Chọn sân trong danh bạ để tự điền khu vực, địa chỉ và vị trí GPS.</span>
          <span class="error"></span>
        </div>
        <div class="san-info span-2" id="san-info" hidden></div>
        <div class="field span-2" id="o-ten-san" hidden>
          <label for="f-san">Tên sân *</label>
          <input id="f-san" name="san" type="text" maxlength="80" value="" placeholder="VD: Sân bóng Viva" required />
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="f-khu-vuc">Khu vực *</label>
          <select id="f-khu-vuc" name="khuVuc" required>${optionsHtml(DS_KHU_VUC, doi.khuVuc, "Chọn khu vực")}</select>
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="f-loai-san">Loại sân *</label>
          <select id="f-loai-san" name="loaiSan" required>${optionsHtml(DS_LOAI_SAN, doi.loaiSan[0], "Chọn loại sân")}</select>
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="f-trinh-do">Trình độ mong muốn *</label>
          <select id="f-trinh-do" name="trinhDo" required>${optionsHtml(DS_TRINH_DO, doi.trinhDo, "Chọn trình độ")}</select>
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="f-phi">Phí sân dự kiến (đồng) *</label>
          <input id="f-phi" name="phi" type="number" inputmode="numeric" min="0" step="10000" placeholder="VD: 500000" required />
          <span class="hint">Tổng tiền sân, hai đội tự thoả thuận chia.</span>
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="f-so-doi">Số đội cần tìm *</label>
          <select id="f-so-doi" name="soDoiCan">
            <option value="1">1 đội</option><option value="2">2 đội</option><option value="3">3 đội</option>
          </select>
          <span class="error"></span>
        </div>
        ${oViTriHtml()}
        <div class="field span-2">
          <label for="f-ghi-chu">Ghi chú</label>
          <textarea id="f-ghi-chu" name="ghiChu" rows="3" maxlength="300" placeholder="VD: Đá vui vẻ, mang áo tối màu..."></textarea>
        </div>
        <div class="span-2" id="thong-bao-dang" aria-live="polite"></div>
        <div class="span-2">
          <button class="btn btn-primary btn-block" type="submit">Đăng kèo</button>
        </div>
      </div>
    </form>
  `;

  const formDang = document.getElementById("form-dang");
  ganViTri(formDang, () => [formDang.san.value.trim(), formDang.khuVuc.value].filter(Boolean).join(", "));

  // ----- Ô "Sân": chọn từ danh bạ (mục Sân bóng) hoặc tự nhập -----
  const chonSan = formDang.querySelector("#f-chon-san");
  const oTenSan = formDang.querySelector("#o-ten-san");
  const sanInfo = formDang.querySelector("#san-info");
  const oViTri = formDang.querySelector(".vi-tri");
  let dsSan = [];
  let sanDaChon = null; // sân trong danh bạ đang được chọn (null = tự nhập)

  function datViTri(x) {
    formDang.linkBanDo.value = x?.linkBanDo || "";
    formDang.linkBanDo.dispatchEvent(new Event("input")); // vẽ lại phần hiển thị
    // Đặt toạ độ SAU khi xử lý link, để toạ độ của sân trong danh bạ không bị xoá
    formDang.viDo.value = x?.viDo ?? "";
    formDang.kinhDo.value = x?.kinhDo ?? "";
  }

  function khiChonSan() {
    const v = chonSan.value;
    sanDaChon = dsSan.find((x) => x.id === v) || null;
    if (sanDaChon) {
      const s = sanDaChon;
      formDang.san.value = s.ten;
      if (DS_KHU_VUC.includes(s.khuVuc)) formDang.khuVuc.value = s.khuVuc;
      if ((s.loaiSan || []).length && !s.loaiSan.includes(formDang.loaiSan.value)) formDang.loaiSan.value = s.loaiSan[0];
      datViTri(s);
      oTenSan.hidden = true;
      oViTri.hidden = true; // vị trí lấy từ danh bạ, không cần nhập
      const soGoi = (s.soDienThoai || "").replace(/[^\d+]/g, "");
      sanInfo.hidden = false;
      sanInfo.innerHTML = `
        <div class="san-info-ten">${escapeHtml(s.ten)}</div>
        <div class="match-place">${icon("pin")}${escapeHtml(s.diaChi || "Chưa có địa chỉ")}, ${escapeHtml(s.khuVuc)}</div>
        <div class="chips">${(s.loaiSan || []).map((l) => `<span class="chip chip-pitch">${escapeHtml(tenLoaiSan(l))}</span>`).join("")}
          ${linkChiDuong(s) ? `<span class="chip chip-gps">Có định vị</span>` : `<span class="chip">Chưa có định vị</span>`}</div>
        <div class="btn-row">
          ${nutChiDuongHtml(s, "Xem vị trí")}
          ${soGoi ? `<a class="btn btn-outline btn-sm" href="tel:${escapeHtml(soGoi)}">${icon("phone")} Gọi sân đặt giờ</a>` : ""}
        </div>`;
    } else {
      sanInfo.hidden = true;
      const tuNhap = v === "__khac" || dsSan.length === 0;
      oTenSan.hidden = !tuNhap;
      oViTri.hidden = !tuNhap;
      if (v === "__khac") { formDang.san.value = ""; datViTri(null); formDang.san.focus(); }
    }
  }

  laySanBong().then((ds) => {
    if (!document.body.contains(formDang)) return;
    dsSan = ds;
    if (!dsSan.length) {
      // Danh bạ trống → nhập tay như cũ
      formDang.querySelector("#chon-san-vung").hidden = true;
      formDang.san.value = doi.sanQuen || "";
      khiChonSan();
      return;
    }
    // Nhóm sân theo khu vực cho dễ tìm
    const theoKhu = {};
    dsSan.forEach((x) => (theoKhu[x.khuVuc] = theoKhu[x.khuVuc] || []).push(x));
    chonSan.innerHTML = `<option value="">Chọn sân...</option>` +
      Object.keys(theoKhu).sort((a, b) => DS_KHU_VUC.indexOf(a) - DS_KHU_VUC.indexOf(b)).map((kv) => `
        <optgroup label="${escapeHtml(kv)}">
          ${theoKhu[kv].map((x) => `<option value="${escapeHtml(x.id)}">${escapeHtml(x.ten)}${x.diaChi ? ` – ${escapeHtml(x.diaChi)}` : ""}</option>`).join("")}
        </optgroup>`).join("") +
      `<option value="__khac">Sân khác (tự nhập)</option>`;
    chonSan.disabled = false;
    // Chọn sẵn sân quen của đội nếu có trong danh bạ
    const quen = dsSan.find((x) => x.ten.trim().toLowerCase() === (doi.sanQuen || "").trim().toLowerCase());
    if (quen) chonSan.value = quen.id;
    khiChonSan();
  }).catch((err) => {
    console.warn("Không tải được danh bạ sân:", err);
    formDang.querySelector("#chon-san-vung").hidden = true;
    formDang.san.value = doi.sanQuen || "";
    khiChonSan();
  });
  chonSan.addEventListener("change", khiChonSan);

  // Sửa ô nào thì xoá lỗi đỏ của ô đó ngay
  const xoaLoiO = (e) => {
    const f = e.target.closest(".field");
    if (!f) return;
    f.classList.remove("invalid");
    const er = f.querySelector(".error");
    if (er) er.textContent = "";
  };
  formDang.addEventListener("input", xoaLoiO);
  formDang.addEventListener("change", xoaLoiO);

  formDang.addEventListener("submit", async (e) => {
    e.preventDefault();
    const form = e.target;
    const du = Object.fromEntries(new FormData(form));

    // Kiểm tra dữ liệu, gom lỗi theo tên ô
    const loi = {};
    const bayGio = new Date();
    const gioHienTai = `${String(bayGio.getHours()).padStart(2, "0")}:${String(bayGio.getMinutes()).padStart(2, "0")}`;
    if (!du.ngay) loi.ngay = "Chọn ngày đá.";
    else if (du.ngay < homNay()) loi.ngay = "Ngày đá không được ở quá khứ.";
    if (!du.gio) loi.gio = "Chọn giờ bắt đầu.";
    else if (du.ngay === homNay() && du.gio <= gioHienTai) loi.gio = "Giờ này hôm nay đã qua.";
    if (!du.khuVuc) loi.khuVuc = "Chọn khu vực.";
    const dangChonTuDanhBa = !formDang.querySelector("#chon-san-vung").hidden;
    if (dangChonTuDanhBa && !chonSan.value) loi.chonSan = "Chọn một sân, hoặc chọn \"Sân khác (tự nhập)\".";
    else if (!du.san.trim()) loi.san = "Nhập tên sân.";
    if (!du.loaiSan) loi.loaiSan = "Chọn loại sân.";
    if (!du.trinhDo) loi.trinhDo = "Chọn trình độ.";
    const phi = Number(du.phi);
    if (du.phi === "" || !Number.isInteger(phi) || phi < 0 || phi > 100000000)
      loi.phi = "Nhập phí sân là số nguyên từ 0 đến 100.000.000.";
    const viTri = docViTri(form);
    if (viTri.loi) loi.linkBanDo = viTri.loi;

    form.querySelectorAll(".field").forEach((f) => {
      const o = f.querySelector("input, select, textarea");
      const thongBao = loi[o.name] || "";
      f.classList.toggle("invalid", !!thongBao);
      const err = f.querySelector(".error");
      if (err) err.textContent = thongBao;
    });
    if (Object.keys(loi).length > 0) {
      form.querySelector(".invalid input, .invalid select").focus();
      return;
    }

    const nut = form.querySelector("button[type=submit]");
    nut.disabled = true;
    nut.textContent = "Đang đăng...";
    try {
      const id = await dangKeo(nguoiDung.uid, doiCuaToi, {
        ngay: du.ngay, gio: du.gio, khuVuc: du.khuVuc, san: du.san.trim(),
        loaiSan: du.loaiSan, trinhDo: du.trinhDo,
        phi, soDoiCan: Number(du.soDoiCan), ghiChu: du.ghiChu.trim(),
        viDo: viTri.viDo, kinhDo: viTri.kinhDo, linkBanDo: viTri.linkBanDo,
        sanId: sanDaChon ? sanDaChon.id : "",
        diaChiSan: sanDaChon ? (sanDaChon.diaChi || "") : "",
      });
      vuaDangId = id; // để trang chi tiết báo "Đã đăng kèo!"
      location.hash = `#keo-${id}`;
    } catch (err) {
      console.error(err);
      document.getElementById("thong-bao-dang").innerHTML = loiHtml(err);
      nut.disabled = false;
      nut.textContent = "Đăng kèo";
    }
  });
}

// ---- Đội bóng của tôi + Kèo của tôi ----
// Trang này có 3 trạng thái:
//   1. Chưa đăng nhập        → form đăng nhập / đăng ký
//   2. Đăng nhập, chưa có đội → form tạo hồ sơ đội
//   3. Đã có đội              → hồ sơ đội + Kèo của tôi
let tabDangChon = "da-dang";
let cheDoDangNhap = "dang-nhap"; // hoặc "dang-ky"
let dangSuaDoi = false;

// Đổi mã lỗi của Firebase sang câu tiếng Việt dễ hiểu
function loiTiengViet(err) {
  const ma = (err && err.code) || "";
  const bang = {
    "auth/invalid-email": "Email không hợp lệ.",
    "auth/missing-password": "Bạn chưa nhập mật khẩu.",
    "auth/weak-password": "Mật khẩu cần ít nhất 6 ký tự.",
    "auth/email-already-in-use": "Email này đã có tài khoản. Hãy chuyển sang Đăng nhập.",
    "auth/invalid-credential": "Sai email hoặc mật khẩu.",
    "auth/wrong-password": "Sai email hoặc mật khẩu.",
    "auth/user-not-found": "Sai email hoặc mật khẩu.",
    "auth/too-many-requests": "Thử sai quá nhiều lần. Đợi vài phút rồi thử lại.",
    "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ đăng nhập Google.",
    "auth/popup-blocked": "Trình duyệt chặn cửa sổ đăng nhập. Hãy cho phép popup rồi thử lại.",
    "auth/unauthorized-domain": "Tên miền này chưa được thêm vào Authorized domains trong Firebase.",
    "auth/network-request-failed": "Mất kết nối mạng. Kiểm tra mạng rồi thử lại.",
    "permission-denied": "Firestore từ chối truy cập. Bạn đã dán Security Rules chưa?",
    "unavailable": "Không kết nối được tới máy chủ. Kiểm tra mạng rồi thử lại.",
    "kss/khong-co-keo": "Kèo này không còn tồn tại.",
    "kss/keo-cua-minh": "Đây là kèo của đội bạn.",
    "kss/keo-da-dong": "Kèo này đã đóng (đã chốt hoặc đã huỷ). Tải lại trang để xem trạng thái mới.",
    "kss/da-gui": "Đội bạn đã gửi yêu cầu cho kèo này rồi.",
    "kss/chua-chot": "Kèo này chưa được chốt nên chưa thể hoàn thành.",
    "kss/khong-phai-doi": "Chỉ hai đội trong trận mới đánh giá được.",
    "kss/da-danh-gia": "Đội bạn đã đánh giá trận này rồi.",
    "kss/yc-khong-con": "Yêu cầu này không còn chờ nữa (đội kia có thể đã rút). Tải lại trang.",
    "kss/anh-hong": "Không đọc được ảnh này. Hãy chọn ảnh JPG hoặc PNG khác.",
    "kss/anh-qua-lon": "Ảnh quá lớn. Hãy cắt bớt ảnh rồi thử lại.",
    "failed-precondition": "Firestore cần tạo index (chỉ mục) cho phép đếm này. Việc này chỉ làm một lần.",
  };
  return bang[ma] || "Có lỗi xảy ra" + (ma ? ` (${ma})` : "") + ". Thử lại sau.";
}

function trangDoiCuaToi() {
  if (!nguoiDung) return veFormDangNhap();
  if (!doiCuaToi || dangSuaDoi) return veFormDoi();
  veHoSoDoi();
}

// ---------- 1. Đăng nhập / Đăng ký ----------
function veFormDangNhap() {
  const laDangKy = cheDoDangNhap === "dang-ky";
  app.innerHTML = `
    <h1>${laDangKy ? "Tạo tài khoản" : "Đăng nhập"}</h1>
    <p class="team-meta">Đăng nhập để tạo hồ sơ đội và đăng kèo. Mỗi tài khoản quản lý một đội.</p>
    <div class="form-card">
      <button class="btn btn-outline btn-block" id="nut-google" type="button">
        <span aria-hidden="true" style="font-weight:800;color:#4285f4">G</span> Tiếp tục với Google
      </button>
      <div class="divider"><span>hoặc dùng email</span></div>
      <form id="form-dang-nhap" novalidate>
        <div class="form-grid">
          <div class="field span-2">
            <label for="dn-email">Email</label>
            <input id="dn-email" name="email" type="email" autocomplete="email" required />
          </div>
          <div class="field span-2">
            <label for="dn-mat-khau">Mật khẩu</label>
            <input id="dn-mat-khau" name="matKhau" type="password" minlength="6"
              autocomplete="${laDangKy ? "new-password" : "current-password"}" required />
            ${laDangKy ? `<span class="hint">Ít nhất 6 ký tự.</span>` : ""}
          </div>
          <div class="span-2" id="thong-bao-dn" aria-live="polite"></div>
          <div class="span-2">
            <button class="btn btn-primary btn-block" type="submit">${laDangKy ? "Tạo tài khoản" : "Đăng nhập"}</button>
          </div>
        </div>
      </form>
      <div class="auth-links">
        <button type="button" class="link-btn" id="doi-che-do">
          ${laDangKy ? "Đã có tài khoản? Đăng nhập" : "Chưa có tài khoản? Đăng ký"}
        </button>
        ${laDangKy ? "" : `<button type="button" class="link-btn" id="quen-mk">Quên mật khẩu?</button>`}
      </div>
    </div>
  `;

  const thongBao = document.getElementById("thong-bao-dn");
  const baoLoi = (msg) => (thongBao.innerHTML = `<div class="notice notice-warn">${escapeHtml(msg)}</div>`);
  const baoOk = (msg) => (thongBao.innerHTML = `<div class="notice notice-ok">${escapeHtml(msg)}</div>`);

  document.getElementById("doi-che-do").addEventListener("click", () => {
    cheDoDangNhap = laDangKy ? "dang-nhap" : "dang-ky";
    veFormDangNhap();
  });

  const nutGoogle = document.getElementById("nut-google");
  nutGoogle.addEventListener("click", async () => {
    nutGoogle.disabled = true;
    try { await dangNhapGoogle(); } // thành công → theoDoiDangNhap tự vẽ lại trang
    catch (err) { baoLoi(loiTiengViet(err)); nutGoogle.disabled = false; }
  });

  const nutQuen = document.getElementById("quen-mk");
  if (nutQuen) {
    nutQuen.addEventListener("click", async () => {
      const email = document.getElementById("dn-email").value.trim();
      if (!email) return baoLoi("Nhập email ở ô trên rồi bấm lại \"Quên mật khẩu?\".");
      try {
        await guiEmailDatLaiMatKhau(email);
        baoOk("Nếu email này có tài khoản, Firebase đã gửi thư đặt lại mật khẩu. Kiểm tra cả mục Spam.");
      } catch (err) { baoLoi(loiTiengViet(err)); }
    });
  }

  document.getElementById("form-dang-nhap").addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = e.target.email.value.trim();
    const matKhau = e.target.matKhau.value;
    if (!email || !matKhau) return baoLoi("Nhập đủ email và mật khẩu.");
    const nut = e.target.querySelector("button[type=submit]");
    nut.disabled = true;
    nut.textContent = "Đang xử lý...";
    try {
      if (laDangKy) await dangKyEmail(email, matKhau);
      else await dangNhapEmail(email, matKhau);
    } catch (err) {
      baoLoi(loiTiengViet(err));
      nut.disabled = false;
      nut.textContent = laDangKy ? "Tạo tài khoản" : "Đăng nhập";
    }
  });
}

// ---------- 2. Tạo / sửa hồ sơ đội ----------
async function veFormDoi() {
  const d = doiCuaToi || { ten: "", khuVuc: "", sanQuen: "", loaiSan: [], trinhDo: "", doiTruong: nguoiDung.ten || "" };
  const laMoi = !doiCuaToi;
  app.innerHTML = `
    <h1>${laMoi ? "Tạo hồ sơ đội bóng" : "Sửa hồ sơ đội"}</h1>
    <p class="team-meta">Đang đăng nhập: ${escapeHtml(nguoiDung.email || "")}</p>
    <form class="form-card" id="form-doi" novalidate>
      <div class="form-grid">
        <div class="field span-2">
          <label for="d-ten">Tên đội *</label>
          <input id="d-ten" name="ten" type="text" maxlength="50" value="${escapeHtml(d.ten)}" placeholder="VD: FC Bến Ninh Kiều" required />
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="d-khu-vuc">Khu vực *</label>
          <select id="d-khu-vuc" name="khuVuc" required>${optionsHtml(DS_KHU_VUC, d.khuVuc, "Chọn khu vực")}</select>
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="d-san">Sân thường dùng *</label>
          <input id="d-san" name="sanQuen" type="text" maxlength="80" value="${escapeHtml(d.sanQuen)}" required />
          <span class="error"></span>
        </div>
        <fieldset class="field span-2 checks" id="nhom-loai-san">
          <legend>Loại sân đội hay đá * <span class="hint">(chọn một hoặc nhiều)</span></legend>
          <div class="check-row">
            ${DS_LOAI_SAN.map((s) => `
              <label class="check"><input type="checkbox" name="loaiSan" value="${s.id}" ${d.loaiSan.includes(s.id) ? "checked" : ""} /> ${s.ten}</label>`).join("")}
          </div>
          <span class="error"></span>
        </fieldset>
        <div class="field">
          <label for="d-trinh-do">Trình độ đội *</label>
          <select id="d-trinh-do" name="trinhDo" required>${optionsHtml(DS_TRINH_DO, d.trinhDo, "Chọn trình độ")}</select>
          <span class="error"></span>
        </div>
        <div class="field">
          <label for="d-doi-truong">Tên người liên hệ *</label>
          <input id="d-doi-truong" name="doiTruong" type="text" maxlength="40" value="${escapeHtml(d.doiTruong)}" placeholder="VD: Anh Tuấn" required />
          <span class="error"></span>
        </div>
        <div class="field span-2">
          <label for="d-sdt">Số điện thoại / Zalo *</label>
          <input id="d-sdt" name="soDienThoai" type="tel" inputmode="tel" maxlength="15" placeholder="VD: 0901234567" required />
          <span class="hint">🔒 Chỉ đội đã chốt kèo với bạn mới thấy số này.</span>
          <span class="error"></span>
        </div>
        <div class="span-2" id="thong-bao-doi" aria-live="polite"></div>
        <div class="span-2 btn-row">
          ${laMoi ? "" : `<button class="btn btn-outline" type="button" id="huy-sua">Huỷ</button>`}
          <button class="btn btn-primary" type="submit" style="flex:1">${laMoi ? "Tạo đội" : "Lưu thay đổi"}</button>
        </div>
      </div>
    </form>
    ${laMoi ? `<p style="margin-top:14px"><button class="link-btn" id="nut-dang-xuat">Đăng xuất</button></p>` : ""}
  `;

  const nutHuy = document.getElementById("huy-sua");
  if (nutHuy) nutHuy.addEventListener("click", () => { dangSuaDoi = false; trangDoiCuaToi(); });
  const nutDx = document.getElementById("nut-dang-xuat");
  if (nutDx) nutDx.addEventListener("click", () => dangXuat());

  const form = document.getElementById("form-doi");
  const thongBao = document.getElementById("thong-bao-doi");

  // Số điện thoại nằm ở chỗ riêng tư nên phải đọc riêng
  if (!laMoi) {
    try { form.soDienThoai.value = await layLienHeDoi(nguoiDung.uid); }
    catch (err) { thongBao.innerHTML = `<div class="notice notice-warn">${escapeHtml(loiTiengViet(err))}</div>`; }
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const du = {
      ten: form.ten.value.trim(),
      khuVuc: form.khuVuc.value,
      sanQuen: form.sanQuen.value.trim(),
      loaiSan: [...form.querySelectorAll("input[name=loaiSan]:checked")].map((c) => c.value),
      trinhDo: form.trinhDo.value,
      doiTruong: form.doiTruong.value.trim(),
    };
    const sdt = form.soDienThoai.value.replace(/[\s.\-]/g, "");

    const loi = {};
    if (du.ten.length < 2) loi.ten = "Tên đội cần ít nhất 2 ký tự.";
    if (!du.khuVuc) loi.khuVuc = "Chọn khu vực.";
    if (!du.sanQuen) loi.sanQuen = "Nhập sân thường dùng.";
    if (du.loaiSan.length === 0) loi.loaiSan = "Chọn ít nhất một loại sân.";
    if (!du.trinhDo) loi.trinhDo = "Chọn trình độ.";
    if (!du.doiTruong) loi.doiTruong = "Nhập tên người liên hệ.";
    if (!/^(\+84|0)\d{9,10}$/.test(sdt)) loi.soDienThoai = "Số điện thoại chưa đúng (VD: 0901234567).";

    form.querySelectorAll(".field").forEach((f) => {
      const o = f.querySelector("input, select");
      const msg = loi[o.name] || "";
      f.classList.toggle("invalid", !!msg);
      f.querySelector(".error").textContent = msg;
    });
    if (Object.keys(loi).length) return;

    const nut = form.querySelector("button[type=submit]");
    nut.disabled = true;
    nut.textContent = "Đang lưu...";
    try {
      await luuDoi(nguoiDung.uid, du, sdt, laMoi);
      doiCuaToi = await layDoi(nguoiDung.uid); // đọc lại từ máy chủ để chắc chắn đã lưu
      dangSuaDoi = false;
      capNhatMenuTaiKhoan();
      trangDoiCuaToi();
    } catch (err) {
      thongBao.innerHTML = `<div class="notice notice-warn">${escapeHtml(loiTiengViet(err))}</div>`;
      nut.disabled = false;
      nut.textContent = laMoi ? "Tạo đội" : "Lưu thay đổi";
    }
  });
}

// ---------- 3. Hồ sơ đội + Trận đấu + Kèo của tôi ----------
async function veHoSoDoi() {
  const hash = location.hash;
  const doi = doiCuaToi;

  app.innerHTML = `
    <h1>Đội bóng của tôi</h1>
    <div class="team-card">
      <div class="team-avatar">${escapeHtml(doi.ten[0].toUpperCase())}</div>
      <div style="flex:1">
        <h2 style="font-size:1.15rem;margin:0">${escapeHtml(doi.ten)}</h2>
        <div class="team-meta">📍 ${escapeHtml(doi.khuVuc)} · ${escapeHtml(doi.sanQuen)}</div>
        <div class="team-meta">${doi.loaiSan.map(tenLoaiSan).join(", ")} · ${escapeHtml(tenTrinhDo(doi.trinhDo))}</div>
        <div class="team-meta">👤 ${escapeHtml(doi.doiTruong)}</div>
      </div>
    </div>
    <div class="btn-row" style="margin-top:10px">
      <button class="btn btn-outline" id="sua-doi">✏️ Sửa hồ sơ</button>
      <button class="btn btn-outline" id="nut-dang-xuat">Đăng xuất</button>
    </div>
    <p class="team-meta">✅ Hồ sơ đội đã lưu trên Firebase · ${escapeHtml(nguoiDung.email || "")}</p>
    <div id="noi-dung-doi">${dangTai()}</div>
  `;
  document.getElementById("sua-doi").addEventListener("click", () => { dangSuaDoi = true; trangDoiCuaToi(); });
  document.getElementById("nut-dang-xuat").addEventListener("click", () => dangXuat());

  let tatCa, keoDaGui, danhGiaNhan;
  try {
    // Kèo đội mình đăng/được chốt + kèo đã gửi yêu cầu + đánh giá nhận được
    const [cuaDoi, yeuCau, dgNhan] = await Promise.all([
      layKeoCuaDoi(nguoiDung.uid), layYeuCauDaGui(nguoiDung.uid), layDanhGiaNhanDuoc(nguoiDung.uid),
    ]);
    tatCa = cuaDoi;
    danhGiaNhan = dgNhan.sort((a, b) => (b.taoLuc?.seconds || 0) - (a.taoLuc?.seconds || 0));
    keoDaGui = (await Promise.all(yeuCau.map(async (y) => {
      const k = await layKeo(y.keoId);
      return k ? { ...k, ycTrangThai: y.trangThai } : null;
    }))).filter(Boolean);
  } catch (err) {
    console.error(err);
    if (vanOTrang(hash)) document.getElementById("noi-dung-doi").innerHTML = loiHtml(err);
    return;
  }
  if (!vanOTrang(hash)) return;

  const toi = idDoiToi();
  const daChot = (k) => (k.trangThai === "da-chot" || k.trangThai === "da-da") && laKeoCuaToi(k);

  // Trận sắp tới: đã chốt, từ hôm nay trở đi, chưa hoàn thành
  const sapToi = sapXepTheoGio(tatCa.filter((k) => daChot(k) && k.trangThai === "da-chot" && k.ngay >= homNay()));
  // Trận đã đá: đã hoàn thành, hoặc đã chốt mà qua ngày
  const daDa = sapXepTheoGio(tatCa.filter((k) => daChot(k) && !sapToi.includes(k))).reverse();
  const canDanhGia = daDa.filter(canToiDanhGia).length + sapToi.filter(canToiDanhGia).length;
  const diem = tinhDiem(danhGiaNhan);

  // Kèo đang xử lý (chưa thành trận)
  const nhom = {
    "da-dang": {
      ten: "Kèo đã đăng",
      ds: sapXepTheoGio(tatCa.filter((k) => k.doiDang === toi && keoConMo(k))),
      rong: `Bạn chưa có kèo nào đang mở. <a href="#dang-keo">Đăng kèo</a>`,
    },
    "da-gui": {
      ten: "Yêu cầu đã gửi",
      ds: sapXepTheoGio(keoDaGui.filter((k) => keoConMo(k) && k.ycTrangThai === "cho")),
      rong: `Bạn chưa gửi yêu cầu nào đang chờ. <a href="#tim-keo">Tìm kèo</a>`,
    },
    "khong-thanh": {
      ten: "Đã huỷ / không thành",
      ds: sapXepTheoGio([...tatCa, ...keoDaGui.filter((k) => !tatCa.some((x) => x.id === k.id))]
        .filter((k) => !daChot(k) && (!keoConMo(k) || k.ycTrangThai === "tu-choi"))).reverse(),
      rong: "Không có kèo nào bị huỷ hay không thành.",
    },
  };
  if (!nhom[tabDangChon]) tabDangChon = "da-dang";

  document.getElementById("noi-dung-doi").innerHTML = `
    <div class="team-stats">
      <div><b>${sapToi.length}</b><span>Trận sắp tới</span></div>
      <div><b>${daDa.length}</b><span>Trận đã đá</span></div>
      <div><b>${diem ? `⭐ ${diem.tb.toFixed(1)}` : "–"}</b><span>${diem ? `${diem.so} đánh giá` : "Chưa có đánh giá"}</span></div>
    </div>
    ${canDanhGia ? `<div class="notice notice-warn">✍️ Bạn có ${canDanhGia} trận chưa bấm Hoàn thành & đánh giá. Mở trận (có nhãn ✍️) để đánh giá.</div>` : ""}

    <section class="section">
      <div class="section-head"><h2>👥 Thành viên đội</h2></div>
      <div id="vung-thanh-vien">${dangTai("Đang tải thành viên...")}</div>
    </section>

    <section class="section">
      <div class="section-head"><h2>📋 Yêu cầu gia nhập đội</h2></div>
      <div id="vung-yeu-cau-thanh-vien">${dangTai("Đang tải yêu cầu...")}</div>
      <p class="team-meta" style="margin-top:8px">Vào đội người khác: mở trang chi tiết kèo, hoặc gửi yêu cầu từ trang hồ sơ đội bên dưới.</p>
    </section>

    <section class="section">
      <div class="section-head"><h2>🚪 Đội đã tham gia</h2></div>
      <div id="vung-doi-da-tham-gia">${dangTai("Đang tải...")}</div>
    </section>

    <section class="section">
      <div class="section-head"><h2>📅 Trận sắp tới (${sapToi.length})</h2></div>
      ${danhSachHtml(sapToi, `Chưa có trận nào được chốt. <a href="#tim-keo">Tìm kèo</a> hoặc <a href="#dang-keo">đăng kèo</a>.`)}
    </section>

    <section class="section">
      <div class="section-head"><h2>🏁 Trận đã đá (${daDa.length})</h2></div>
      ${danhSachHtml(daDa, "Đội bạn chưa đá trận nào qua Kèo Sân.")}
    </section>

    <section class="section">
      <div class="section-head"><h2>💬 Đánh giá đội bạn nhận được</h2></div>
      ${danhGiaNhan.length === 0
        ? `<div class="empty">Chưa có đánh giá. Sau mỗi trận, đội đối thủ sẽ chấm lối chơi của đội bạn.</div>`
        : `${diemHtml(diem)}<div class="reviews">${danhGiaNhan.slice(0, 10).map((dg) =>
            theDanhGiaHtml(dg, `<b>${escapeHtml(dg.tuDoiTen)}</b> · ${escapeHtml(thoiGianTruoc(dg.taoLuc))}`)).join("")}</div>`}
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Kèo đang xử lý</h2>
        <a href="#dang-keo">➕ Đăng kèo</a>
      </div>
      <div id="keo-cua-toi"></div>
    </section>`;

  function veTab() {
    document.getElementById("keo-cua-toi").innerHTML = `
      <div class="tabs" role="tablist">
        ${Object.entries(nhom).map(([id, n]) => `
          <button class="tab ${id === tabDangChon ? "active" : ""}" data-tab="${id}" role="tab" aria-selected="${id === tabDangChon}">
            ${n.ten}<span class="count">${n.ds.length}</span>
          </button>`).join("")}
      </div>
      ${danhSachHtml(nhom[tabDangChon].ds, nhom[tabDangChon].rong)}`;
    document.querySelectorAll("#keo-cua-toi .tab").forEach((nut) => {
      nut.addEventListener("click", () => { tabDangChon = nut.dataset.tab; veTab(); });
    });
  }
  veTab();

  // ----- Thành viên đội -----
  function veThanhVien() {
    const vung = document.getElementById("vung-thanh-vien");
    if (!vung) return;
    const members = doi.members || [];
    const laDoiTruong = doi.ownerUid === nguoiDung.uid;
    if (members.length === 0) {
      vung.innerHTML = `<div class="empty">Đội chưa có thành viên nào ngoài đội trưởng.</div>`;
      return;
    }
    vung.innerHTML = members.map((m) => `
      <div class="team-card" style="margin-bottom:8px">
        <div class="team-avatar sm">${escapeHtml((m.tenHienThi || "?")[0].toUpperCase())}</div>
        <div style="flex:1;min-width:0">
          <b>${escapeHtml(m.tenHienThi)}</b>
          ${m.uid === nguoiDung.uid ? `<span class="chip">Bạn</span>` : ""}
          <div class="team-meta">Vào đội ${m.lucVao ? thoiGianTruoc(m.lucVao) : ""}</div>
        </div>
        ${m.uid === nguoiDung.uid || (laDoiTruong && m.uid !== doi.ownerUid) ? `
          <button class="btn btn-sm btn-outline" data-doi-ten-tv="${escapeHtml(m.uid)}">Đổi tên</button>
        ` : ""}
        ${laDoiTruong && m.uid !== doi.ownerUid ? `
          <button class="btn btn-sm btn-danger" data-xoa-tv="${escapeHtml(m.uid)}">Xóa</button>
        ` : ""}
      </div>
    `).join("");

    // Đổi tên hiển thị: chính mình, hoặc đội trưởng sửa tên thành viên trong đội mình
    vung.querySelectorAll("[data-doi-ten-tv]").forEach((nut) => nut.addEventListener("click", async () => {
      const m = members.find((x) => x.uid === nut.dataset.doiTenTv);
      const tenMoi = prompt(
        m.uid === nguoiDung.uid ? "Tên hiển thị của bạn trong đội:" : `Tên hiển thị của thành viên "${m.tenHienThi}" trong đội:`,
        m.tenHienThi);
      if (!tenMoi || tenMoi.trim() === m.tenHienThi || tenMoi.trim().length < 1 || tenMoi.trim().length > 40) return;
      try {
        await doiTenThanhVien(doi.id, m.uid, tenMoi.trim());
        doiCuaToi = await layDoi(nguoiDung.uid);
        veHoSoDoi();
      } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
    }));

    // Đội trưởng xóa thành viên
    vung.querySelectorAll("[data-xoa-tv]").forEach((nut) => nut.addEventListener("click", async () => {
      if (!confirm("Xóa thành viên này khỏi đội?")) return;
      try {
        await xoaThanhVien(doi.id, nut.dataset.xoaTv);
        doiCuaToi = await layDoi(nguoiDung.uid);
        veHoSoDoi();
      } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
    }));
  }
  veThanhVien();

  // ----- Yêu cầu gia nhập (đội trưởng duyệt) -----
  async function taiVaVeYeuCau() {
    const vung = document.getElementById("vung-yeu-cau-thanh-vien");
    if (!vung) return;
    try {
      const ds = await layYeuCauDoi(doi.id);
      if (!vanOTrang(hash)) return;
      if (ds.length === 0) {
        vung.innerHTML = `<div class="empty">Không có yêu cầu nào đang chờ.</div>`;
        return;
      }
      vung.innerHTML = ds.map((y) => `
        <div class="request">
          <div class="team-avatar sm">👤</div>
          <div class="request-body">
            <b>${escapeHtml(y.doiTen || y.requestUid)}</b>
            <span class="team-meta">${thoiGianTruoc(y.taoLuc)}${y.loiNhan ? ` · “${escapeHtml(y.loiNhan)}”` : ""}</span>
            <div class="btn-row">
              <button class="btn btn-primary btn-sm" data-chap-nhan-tv="${escapeHtml(y.requestUid)}">Chấp nhận</button>
              <button class="btn btn-outline btn-sm" data-tu-choi-tv="${escapeHtml(y.requestUid)}">Từ chối</button>
            </div>
          </div>
        </div>
      `).join("");

      vung.querySelectorAll("[data-chap-nhan-tv]").forEach((nut) => nut.addEventListener("click", async () => {
        try {
          await chapNhanThanhVien(doi.id, nut.dataset.chapNhanTv);
          doiCuaToi = await layDoi(nguoiDung.uid);
          veHoSoDoi();
        } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
      }));
      vung.querySelectorAll("[data-tu-choi-tv]").forEach((nut) => nut.addEventListener("click", async () => {
        if (!confirm("Từ chối yêu cầu này?")) return;
        try {
          await tuChoiThanhVien(doi.id, nut.dataset.tuChoiTv);
          taiVaVeYeuCau();
        } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
      }));
    } catch (err) {
      console.error(err);
      if (vanOTrang(hash)) vung.innerHTML = loiHtml(err);
    }
  }
  taiVaVeYeuCau();

  // ----- Các đội đã tham gia (với vai trò thành viên) -----
  async function taiVaVeDaThamGia() {
    const vung = document.getElementById("vung-doi-da-tham-gia");
    if (!vung) return;
    try {
      const ds = await layDoiDaThamGia(nguoiDung.uid);
      if (!vanOTrang(hash)) return;
      if (ds.length === 0) {
        vung.innerHTML = `<div class="empty">Bạn chưa là thành viên của đội nào khác.</div>`;
        return;
      }
      vung.innerHTML = ds.map((d) => {
        const thanhVienCuaToi = (d.members || []).find((m) => m.uid === nguoiDung.uid);
        return `
        <div class="team-card" style="margin-bottom:8px">
          <div class="team-avatar">${escapeHtml(d.ten[0].toUpperCase())}</div>
          <div style="flex:1">
            <b>${escapeHtml(d.ten)}</b>
            <div class="team-meta">📍 ${escapeHtml(d.khuVuc)} · ${escapeHtml(d.sanQuen)}</div>
            <div class="team-meta">Tên của bạn trong đội: <b>${escapeHtml(thanhVienCuaToi?.tenHienThi || "")}</b></div>
          </div>
          <button class="btn btn-outline btn-sm" data-roi-doi="${escapeHtml(d.id)}">Rời đội</button>
          <button class="btn btn-outline btn-sm" data-doi-ten-doi="${escapeHtml(d.id)}" data-ten-hien-thi="${escapeHtml(thanhVienCuaToi?.tenHienThi || "")}">Đổi tên</button>
        </div>`;
      }).join("");

      vung.querySelectorAll("[data-roi-doi]").forEach((nut) => nut.addEventListener("click", async () => {
        if (!confirm("Rời đội này?")) return;
        try {
          await xoaThanhVien(nut.dataset.roiDoi, nguoiDung.uid);
          taiVaVeDaThamGia();
        } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
      }));
      vung.querySelectorAll("[data-doi-ten-doi]").forEach((nut) => nut.addEventListener("click", async () => {
        const tenMoi = prompt("Tên hiển thị trong đội:", nut.dataset.tenHienThi);
        if (!tenMoi || tenMoi.trim() === nut.dataset.tenHienThi || tenMoi.trim().length < 1 || tenMoi.trim().length > 40) return;
        try {
          await doiTenThanhVien(nut.dataset.doiTenDoi, nguoiDung.uid, tenMoi.trim());
          taiVaVeDaThamGia();
        } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
      }));
    } catch (err) {
      console.error(err);
      if (vanOTrang(hash)) vung.innerHTML = loiHtml(err);
    }
  }
  taiVaVeDaThamGia();
}

// -------------------------------------------------------------
// VỊ TRÍ SÂN (GPS / link Google Maps) — dùng chung cho Đăng kèo và Danh bạ sân
// -------------------------------------------------------------

// Chỉ nhận link của Google Maps, để không ai chèn link lừa đảo vào kèo
const MAU_LINK_BAN_DO = /^https:\/\/(www\.google\.com\/maps|maps\.google\.com|maps\.app\.goo\.gl|goo\.gl\/maps)\S*$/;

// Tìm toạ độ trong link Google Maps hoặc chuỗi "10.03, 105.78"
function timToaDo(chuoi) {
  const mau = [
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|query|destination|ll)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/,
    /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/,
  ];
  for (const m of mau) {
    const kq = chuoi.match(m);
    if (kq) {
      const viDo = Number(kq[1]), kinhDo = Number(kq[2]);
      if (Math.abs(viDo) <= 90 && Math.abs(kinhDo) <= 180) return { viDo, kinhDo };
    }
  }
  return null;
}

// Link mở Google Maps chỉ đường tới sân (null nếu không có vị trí)
function linkChiDuong(x) {
  if (typeof x.viDo === "number" && typeof x.kinhDo === "number")
    return `https://www.google.com/maps/dir/?api=1&destination=${x.viDo},${x.kinhDo}`;
  if (x.linkBanDo && MAU_LINK_BAN_DO.test(x.linkBanDo)) return x.linkBanDo;
  return null;
}

function nutChiDuongHtml(x, chu) {
  const link = linkChiDuong(x);
  if (!link) return "";
  return `<a class="btn btn-map" href="${escapeHtml(link)}" target="_blank" rel="noopener">${icon("pin")} ${chu || "Chỉ đường tới sân"}</a>`;
}

// Ô nhập vị trí trong form
function oViTriHtml(gt) {
  gt = gt || {};
  return `
    <fieldset class="field span-2 vi-tri">
      <legend>Vị trí sân trên bản đồ <span class="hint">(không bắt buộc, giúp đội bạn tới đúng sân)</span></legend>
      <div class="vi-tri-steps">
        <button type="button" class="btn btn-map" data-tim-maps>${icon("search")} <span data-chu-tim>Tìm sân trên Google Maps</span></button>
        <button type="button" class="btn btn-outline" data-dan-link>${icon("paste")} Dán link vừa sao chép</button>
      </div>
      <div class="vi-tri-huong-dan" data-huong-dan hidden>
        Google Maps đã mở. Bấm vào đúng sân → <b>Chia sẻ</b> → <b>Sao chép đường liên kết</b>, rồi quay lại đây bấm <b>Dán link vừa sao chép</b>.
      </div>
      <div class="vi-tri-row">
        <input type="url" name="linkBanDo" inputmode="url" maxlength="500" autocomplete="off"
          placeholder="Link Google Maps của sân" value="${escapeHtml(gt.linkBanDo || "")}" />
        <button type="button" class="btn btn-outline" data-lay-gps>${icon("gps")} Lấy vị trí hiện tại</button>
      </div>
      <input type="hidden" name="viDo" value="${gt.viDo ?? ""}" />
      <input type="hidden" name="kinhDo" value="${gt.kinhDo ?? ""}" />
      <div class="vi-tri-kq" data-kq aria-live="polite"></div>
      <span class="hint">Đang đứng ở sân? Bấm "Lấy vị trí hiện tại" là nhanh nhất.</span>
      <span class="error"></span>
    </fieldset>`;
}

// Lấy link Google Maps nằm trong 1 đoạn chữ (Google hay chép kèm tên sân phía trước)
function tachLinkBanDo(chu) {
  const tim = String(chu || "").match(/https:\/\/(?:www\.google\.com\/maps|maps\.google\.com|maps\.app\.goo\.gl|goo\.gl\/maps)\S*/);
  return tim ? tim[0] : null;
}

// Gắn xử lý cho ô vị trí trong 1 form.
// layTuKhoa(): trả về chữ để tìm trên Google Maps (tên sân + khu vực)
function ganViTri(form, layTuKhoa) {
  const o = form.querySelector(".vi-tri");
  if (!o) return;
  const viDo = o.querySelector("[name=viDo]");
  const kinhDo = o.querySelector("[name=kinhDo]");
  const link = o.querySelector("[name=linkBanDo]");
  const kq = o.querySelector("[data-kq]");
  const nutGps = o.querySelector("[data-lay-gps]");
  const nutTim = o.querySelector("[data-tim-maps]");
  const nutDan = o.querySelector("[data-dan-link]");
  const huongDan = o.querySelector("[data-huong-dan]");
  const tuKhoa = () => (layTuKhoa ? layTuKhoa() : "").trim();

  // Chữ trên nút tìm đổi theo tên sân đang nhập
  function capNhatNutTim() {
    const t = tuKhoa();
    o.querySelector("[data-chu-tim]").textContent = t
      ? `Tìm "${t.length > 28 ? t.slice(0, 28) + "…" : t}" trên Google Maps`
      : "Tìm sân trên Google Maps";
  }
  form.addEventListener("input", (e) => { if (e.target !== link) capNhatNutTim(); });
  form.addEventListener("change", capNhatNutTim);
  capNhatNutTim();

  nutTim.addEventListener("click", () => {
    const t = tuKhoa();
    if (!t) return ve("Nhập tên sân trước, rồi bấm tìm.");
    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t + ", Cần Thơ")}`;
    window.open(url, "_blank", "noopener");
    huongDan.hidden = false;
  });

  nutDan.addEventListener("click", async () => {
    let chu = "";
    try {
      chu = await navigator.clipboard.readText();
    } catch (e) {
      return ve("Trình duyệt không cho đọc bộ nhớ tạm. Hãy nhấn giữ vào ô link bên dưới và chọn Dán.");
    }
    const lk = tachLinkBanDo(chu);
    if (!lk) return ve("Bộ nhớ tạm chưa có link Google Maps. Trong Google Maps, bấm Chia sẻ → Sao chép đường liên kết rồi thử lại.");
    link.value = lk;
    link.dispatchEvent(new Event("input"));
    huongDan.hidden = true;
  });

  function ve(thongBaoLoi) {
    const coToaDo = viDo.value !== "" && kinhDo.value !== "";
    const x = { viDo: coToaDo ? Number(viDo.value) : null, kinhDo: coToaDo ? Number(kinhDo.value) : null, linkBanDo: link.value.trim() };
    const lk = linkChiDuong(x);
    if (thongBaoLoi) { kq.innerHTML = `<span class="vi-tri-loi">${escapeHtml(thongBaoLoi)}</span>`; return; }
    if (!lk) { kq.innerHTML = ""; return; }
    kq.innerHTML = `
      <span class="vi-tri-ok">${icon("pin")} ${coToaDo ? `Đã có toạ độ ${x.viDo.toFixed(5)}, ${x.kinhDo.toFixed(5)}` : "Đã có link bản đồ"}</span>
      <a href="${escapeHtml(lk)}" target="_blank" rel="noopener">Xem thử</a>
      <button type="button" class="link-btn" data-xoa-vi-tri>Xoá vị trí</button>`;
    kq.querySelector("[data-xoa-vi-tri]").addEventListener("click", () => {
      viDo.value = ""; kinhDo.value = ""; link.value = ""; ve();
    });
  }

  nutGps.addEventListener("click", () => {
    if (!navigator.geolocation) return ve("Trình duyệt này không hỗ trợ lấy vị trí. Hãy dán link Google Maps.");
    nutGps.disabled = true;
    kq.innerHTML = `<span class="team-meta">Đang lấy vị trí... (trình duyệt có thể hỏi bạn cho phép)</span>`;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        viDo.value = pos.coords.latitude.toFixed(6);
        kinhDo.value = pos.coords.longitude.toFixed(6);
        nutGps.disabled = false;
        ve();
      },
      (err) => {
        nutGps.disabled = false;
        ve(err.code === 1
          ? "Bạn đã chặn quyền vị trí. Hãy cho phép trong cài đặt trình duyệt, hoặc dán link Google Maps."
          : "Không lấy được vị trí. Thử lại ở chỗ thoáng, hoặc dán link Google Maps.");
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });

  link.addEventListener("input", () => {
    const lk = tachLinkBanDo(link.value);
    if (lk && lk !== link.value.trim()) link.value = lk; // dán cả "Tên sân + link" → giữ lại link
    const toaDo = timToaDo(link.value);
    if (toaDo) { viDo.value = toaDo.viDo; kinhDo.value = toaDo.kinhDo; }
    else if (link.value.trim()) { viDo.value = ""; kinhDo.value = ""; } // link mới không có toạ độ → bỏ toạ độ cũ
    if (link.value.trim()) huongDan.hidden = true;
    ve();
  });

  ve();
}

// Đọc vị trí từ form → { viDo, kinhDo, linkBanDo } hoặc { loi }
function docViTri(form) {
  const v = form.querySelector("[name=viDo]").value;
  const k = form.querySelector("[name=kinhDo]").value;
  const linkBanDo = form.querySelector("[name=linkBanDo]").value.trim();
  if (linkBanDo && !MAU_LINK_BAN_DO.test(linkBanDo))
    return { loi: "Chỉ nhận link Google Maps (bắt đầu bằng https://maps.app.goo.gl/ hoặc https://www.google.com/maps)." };
  return {
    viDo: v !== "" ? Number(v) : null,
    kinhDo: k !== "" ? Number(k) : null,
    linkBanDo,
  };
}

// -------------------------------------------------------------
// DANH BẠ SÂN BÓNG — ai cũng xem; admin thêm / sửa / xoá
// -------------------------------------------------------------
const locSan = { khuVuc: "", tim: "" };

async function trangSanBong() {
  const hash = location.hash;
  app.innerHTML = `
    <div class="admin-head">
      <h1>Sân bóng Cần Thơ</h1>
      ${laAdminToi ? `<button class="btn btn-primary" id="them-san">+ Thêm sân</button>` : ""}
    </div>
    <p class="team-meta" style="margin-top:-6px">Số điện thoại đặt sân và vị trí các sân trong khu vực. Gọi trực tiếp cho sân để đặt giờ.</p>
    <div id="form-san-vung"></div>
    <form class="filters filters-2" id="loc-san" onsubmit="return false" autocomplete="off">
      <div class="field">
        <label for="ls-khu-vuc">Khu vực</label>
        <select id="ls-khu-vuc" name="khuVuc">${optionsHtml(DS_KHU_VUC, locSan.khuVuc, "Tất cả")}</select>
      </div>
      <div class="field">
        <label for="ls-tim">Tìm theo tên</label>
        <input id="ls-tim" name="tim" type="search" placeholder="VD: Hùng Vương" value="${escapeHtml(locSan.tim)}" />
      </div>
    </form>
    <div id="ds-san">${dangTai()}</div>`;

  let dsSan = [];
  function veDs() {
    const tim = locSan.tim.trim().toLowerCase();
    const ds = dsSan.filter((s) =>
      (!locSan.khuVuc || s.khuVuc === locSan.khuVuc) &&
      (!tim || s.ten.toLowerCase().includes(tim) || (s.diaChi || "").toLowerCase().includes(tim)));
    const vung = document.getElementById("ds-san");
    if (dsSan.length === 0) {
      vung.innerHTML = `<div class="empty">Chưa có sân nào trong danh bạ.${laAdminToi ? " Bấm <b>+ Thêm sân</b> để bắt đầu." : " Admin sẽ cập nhật sớm."}</div>`;
      return;
    }
    vung.innerHTML = ds.length === 0
      ? `<div class="empty">Không có sân khớp bộ lọc.</div>`
      : `<div class="grid">${ds.map(theSanHtml).join("")}</div>`;
    if (laAdminToi) {
      vung.querySelectorAll("[data-sua-san]").forEach((n) => n.addEventListener("click", () =>
        moFormSan(dsSan.find((s) => s.id === n.dataset.suaSan))));
      vung.querySelectorAll("[data-xoa-san]").forEach((n) => n.addEventListener("click", () => hoiXoaSan(n)));
    }
  }

  function theSanHtml(s) {
    const soGoi = (s.soDienThoai || "").replace(/[^\d+]/g, "");
    return `
      <article class="pitch-card">
        <div class="pitch-head">
          <h3>${escapeHtml(s.ten)}</h3>
          <span class="chip">${escapeHtml(s.khuVuc)}</span>
        </div>
        ${s.diaChi ? `<div class="match-place">${icon("pin")}${escapeHtml(s.diaChi)}</div>` : ""}
        <div class="chips">${(s.loaiSan || []).map((l) => `<span class="chip chip-pitch">${escapeHtml(tenLoaiSan(l))}</span>`).join("")}</div>
        ${s.ghiChu ? `<p class="pitch-note">${escapeHtml(s.ghiChu)}</p>` : ""}
        <div class="btn-row pitch-actions">
          <a class="btn btn-cone" href="tel:${escapeHtml(soGoi)}">${icon("phone")} ${escapeHtml(s.soDienThoai)}</a>
          ${nutChiDuongHtml(s, "Chỉ đường")}
        </div>
        ${laAdminToi ? `
          <div class="btn-row admin-row" data-vung-xoa>
            <button class="link-btn" data-sua-san="${escapeHtml(s.id)}">Sửa</button>
            <button class="link-btn danger" data-xoa-san="${escapeHtml(s.id)}" data-ten="${escapeHtml(s.ten)}">Xoá</button>
          </div>` : ""}
      </article>`;
  }

  function hoiXoaSan(nut) {
    const vung = nut.closest("[data-vung-xoa]");
    vung.innerHTML = `
      <span class="team-meta" style="flex-basis:100%">Xoá "${escapeHtml(nut.dataset.ten)}" khỏi danh bạ? Không khôi phục được.</span>
      <button class="btn btn-outline" data-khong>Không</button>
      <button class="btn btn-danger" data-co>Xoá sân</button>`;
    vung.querySelector("[data-khong]").addEventListener("click", veDs);
    const co = vung.querySelector("[data-co]");
    co.addEventListener("click", async () => {
      co.disabled = true;
      try { await xoaSan(nut.dataset.xoaSan); await taiLai(); }
      catch (err) { vung.innerHTML = loiHtml(err); }
    });
  }

  // Form thêm / sửa sân (chỉ admin)
  function moFormSan(s) {
    const laMoi = !s;
    s = s || { ten: "", khuVuc: "", diaChi: "", soDienThoai: "", loaiSan: [], ghiChu: "" };
    const vung = document.getElementById("form-san-vung");
    vung.innerHTML = `
      <form class="form-card" id="form-san" novalidate style="margin-bottom:16px">
        <h2 style="margin-bottom:12px">${laMoi ? "Thêm sân" : "Sửa sân"}</h2>
        <div class="form-grid">
          <div class="field span-2">
            <label for="s-ten">Tên sân *</label>
            <input id="s-ten" name="ten" maxlength="80" value="${escapeHtml(s.ten)}" required />
            <span class="error"></span>
          </div>
          <div class="field">
            <label for="s-khu-vuc">Khu vực *</label>
            <select id="s-khu-vuc" name="khuVuc">${optionsHtml(DS_KHU_VUC, s.khuVuc, "Chọn khu vực")}</select>
            <span class="error"></span>
          </div>
          <div class="field">
            <label for="s-sdt">Số điện thoại đặt sân *</label>
            <input id="s-sdt" name="soDienThoai" type="tel" inputmode="tel" maxlength="15" value="${escapeHtml(s.soDienThoai)}" placeholder="VD: 0292 3xxx xxx" />
            <span class="error"></span>
          </div>
          <div class="field span-2">
            <label for="s-dia-chi">Địa chỉ</label>
            <input id="s-dia-chi" name="diaChi" maxlength="150" value="${escapeHtml(s.diaChi)}" />
            <span class="error"></span>
          </div>
          <fieldset class="field span-2">
            <legend>Loại sân có ở đây *</legend>
            <div class="check-row">
              ${DS_LOAI_SAN.map((l) => `<label class="check"><input type="checkbox" name="loaiSan" value="${l.id}" ${(s.loaiSan || []).includes(l.id) ? "checked" : ""} /> ${l.ten}</label>`).join("")}
            </div>
            <span class="error"></span>
          </fieldset>
          <div class="field span-2">
            <label for="s-ghi-chu">Ghi chú</label>
            <input id="s-ghi-chu" name="ghiChu" maxlength="200" value="${escapeHtml(s.ghiChu)}" placeholder="VD: Mở cửa 5h–23h, có bãi giữ xe" />
            <span class="error"></span>
          </div>
          ${oViTriHtml(s)}
          <div class="span-2" id="thong-bao-san" aria-live="polite"></div>
          <div class="span-2 btn-row">
            <button type="button" class="btn btn-outline" id="huy-san">Huỷ</button>
            <button type="submit" class="btn btn-primary" style="flex:1">${laMoi ? "Thêm vào danh bạ" : "Lưu thay đổi"}</button>
          </div>
        </div>
      </form>`;
    const form = document.getElementById("form-san");
    ganViTri(form, () => [form.ten.value.trim(), form.diaChi.value.trim() || form.khuVuc.value].filter(Boolean).join(", "));
    form.querySelector("#huy-san").addEventListener("click", () => (vung.innerHTML = ""));
    form.ten.focus();
    vung.scrollIntoView({ behavior: "smooth", block: "start" });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const du = {
        ten: form.ten.value.trim(),
        khuVuc: form.khuVuc.value,
        soDienThoai: form.soDienThoai.value.trim(),
        diaChi: form.diaChi.value.trim(),
        ghiChu: form.ghiChu.value.trim(),
        loaiSan: [...form.querySelectorAll("input[name=loaiSan]:checked")].map((c) => c.value),
      };
      const vt = docViTri(form);
      const loi = {};
      if (du.ten.length < 2) loi.ten = "Nhập tên sân.";
      if (!du.khuVuc) loi.khuVuc = "Chọn khu vực.";
      if (!/^(\+84|0)\d{8,10}$/.test(du.soDienThoai.replace(/[\s.\-]/g, ""))) loi.soDienThoai = "Số điện thoại chưa đúng.";
      if (du.loaiSan.length === 0) loi.loaiSan = "Chọn ít nhất một loại sân.";
      if (vt.loi) loi.linkBanDo = vt.loi;
      hienLoiForm(form, loi);
      if (Object.keys(loi).length) return;

      const nut = form.querySelector("button[type=submit]");
      nut.disabled = true;
      nut.textContent = "Đang lưu...";
      try {
        await luuSan(laMoi ? null : s.id, { ...du, ...vt }, nguoiDung.uid);
        vung.innerHTML = `<div class="notice notice-ok">Đã ${laMoi ? "thêm" : "lưu"} sân "${escapeHtml(du.ten)}".</div>`;
        await taiLai();
      } catch (err) {
        console.error(err);
        document.getElementById("thong-bao-san").innerHTML = loiHtml(err);
        nut.disabled = false;
        nut.textContent = laMoi ? "Thêm vào danh bạ" : "Lưu thay đổi";
      }
    });
  }

  async function taiLai() {
    try {
      dsSan = await laySanBong();
      if (vanOTrang(hash)) veDs();
    } catch (err) {
      console.error(err);
      if (vanOTrang(hash)) document.getElementById("ds-san").innerHTML = loiHtml(err);
    }
  }

  document.getElementById("loc-san").addEventListener("input", (e) => {
    locSan[e.target.name] = e.target.value;
    veDs();
  });
  const nutThem = document.getElementById("them-san");
  if (nutThem) nutThem.addEventListener("click", () => moFormSan(null));
  await taiLai();
}

// Hiện lỗi dưới từng ô của form (dùng chung)
function hienLoiForm(form, loi) {
  form.querySelectorAll(".field").forEach((f) => {
    const o = f.querySelector("input:not([type=hidden]), select, textarea");
    if (!o) return;
    const msg = loi[o.name] || "";
    f.classList.toggle("invalid", !!msg);
    const err = f.querySelector(".error");
    if (err) err.textContent = msg;
  });
}

// ---- Quản trị (Admin) ----
// Chỉ hiện với tài khoản admin. Nhưng thứ bảo vệ số liệu thật sự là
// Security Rules: người không phải admin có mở #admin cũng bị Firestore từ chối.
function chuoiNgay(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// "2026-12-01" → "T3, 01/12" (nhãn ngắn cho biểu đồ)
function nhanNgayNgan(chuoi) {
  const [y, m, d] = chuoi.split("-").map(Number);
  const thu = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"][new Date(y, m - 1, d).getDay()];
  return `${thu}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

async function trangAdmin() {
  if (!nguoiDung || !laAdminToi) {
    app.innerHTML = `
      <h1>Quản trị</h1>
      <div class="empty">Trang này chỉ dành cho tài khoản admin.
        ${!nguoiDung ? `<p><a class="btn btn-primary" href="#doi-cua-toi">Đăng nhập</a></p>` : ""}</div>`;
    return;
  }

  // 7 ngày gần nhất, tính theo giờ của máy bạn
  const homNayD = new Date();
  const dauNgay = new Date(homNayD.getFullYear(), homNayD.getMonth(), homNayD.getDate());
  const cacNgay = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(dauNgay);
    d.setDate(d.getDate() - i);
    cacNgay.push(chuoiNgay(d));
  }

  app.innerHTML = `
    <div class="admin-head">
      <h1>Quản trị</h1>
      <button class="btn btn-outline" id="tai-lai">↻ Làm mới</button>
    </div>
    <div id="admin-body"><div class="empty">Đang đếm số liệu...</div></div>
    <section class="panel" id="admin-bao-cao"></section>
    <section class="panel" id="admin-binh-luan"></section>
    <section class="panel" id="admin-thong-bao"></section>`;
  document.getElementById("tai-lai").addEventListener("click", () => trangAdmin());
  veAdminBaoCao();
  veAdminBinhLuan();
  veAdminThongBao();

  let tk;
  try {
    tk = await layThongKe(cacNgay, dauNgay);
  } catch (err) {
    console.error(err);
    if (location.hash !== "#admin") return;
    document.getElementById("admin-body").innerHTML =
      `<p>Không lấy được số liệu:</p>${loiHtml(err)}`;
    return;
  }
  if (location.hash !== "#admin") return; // người dùng đã chuyển trang trong lúc chờ

  const maxNgay = Math.max(1, ...tk.truyCapTheoNgay.map((x) => x.so));
  const gioCapNhat = new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });

  document.getElementById("admin-body").innerHTML = `
    <div class="stats">
      <div class="stat">
        <div class="stat-label">Lượt truy cập hôm nay</div>
        <div class="stat-value">${tk.truyCapHomNay.toLocaleString("vi-VN")}</div>
        <div class="stat-sub">Tổng từ trước tới nay: ${tk.tongTruyCap.toLocaleString("vi-VN")}</div>
      </div>
      <div class="stat">
        <div class="stat-label">Đội bóng đã đăng ký</div>
        <div class="stat-value">${tk.tongDoi.toLocaleString("vi-VN")}</div>
        <div class="stat-sub">Mới hôm nay: +${tk.doiMoi}</div>
      </div>
      <div class="stat">
        <div class="stat-label">Trận đã chốt hôm nay</div>
        <div class="stat-value">${tk.matchHomNay}</div>
        <div class="stat-sub">Kèo được chấp nhận từ 00:00</div>
      </div>
      <div class="stat">
        <div class="stat-label">Kèo đang tìm đối thủ</div>
        <div class="stat-value">${tk.dangTim}</div>
        <div class="stat-sub">Đang chờ xác nhận: ${tk.choXacNhan} · chỉ tính kèo chưa qua ngày</div>
      </div>
    </div>

    <section class="panel">
      <h2>Lượt truy cập 7 ngày qua</h2>
      <div class="bars" role="table" aria-label="Lượt truy cập theo ngày">
        ${tk.truyCapTheoNgay.map((x, i) => `
          <div class="bar-row ${i === 6 ? "today" : ""}" role="row" title="${escapeHtml(dinhDangNgay(x.ngay))}: ${x.so} lượt">
            <span class="d" role="cell">${i === 6 ? "Hôm nay" : nhanNgayNgan(x.ngay)}</span>
            <div class="bar-track" aria-hidden="true"><div class="bar-fill" style="width:${(x.so / maxNgay) * 100}%"></div></div>
            <span class="v" role="cell">${x.so}</span>
          </div>`).join("")}
      </div>
    </section>
    <p class="team-meta">Cập nhật lúc ${gioCapNhat}. Mỗi trình duyệt được tính tối đa 1 lượt / ngày (theo phiên mở web).</p>

    <!-- QUẢN LÝ DANH MỤC -->
    <section class="panel" style="margin-top:24px">
      <h2>⚙️ Quản lý danh mục</h2>
      <p class="team-meta">Thêm, sửa, xoá các danh sách dùng trong form đăng kèo. Chỉ admin có quyền thay đổi.</p>
      <div id="settings-body"><div class="empty">Đang tải danh mục...</div></div>
    </section>
  `;

  // ----- Quản lý danh mục -----
  let settings = null;
  try {
    settings = await layCaiDat();
    if (!settings) {
      // Lần đầu: tạo settings từ data.js
      settings = {
        khuVuc: KHU_VUC.map((ten) => ({ id: ten.toLowerCase().replace(/\s+/g, "-").replace(/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/g, c => c.normalize("NFD").replace(/[̀-ͯ]/g, "")), ten })),
        loaiSan: LOAI_SAN.map((x) => ({ id: x.id, ten: x.ten })),
        trinhDo: TRINH_DO.map((x) => ({ id: x.id, ten: x.ten })),
        nhanDanhGia: NHAN_DANH_GIA.map((x) => ({ id: x.id, ten: x.ten, tot: x.tot })),
      };
      await luuCaiDat(settings);
    }
    if (location.hash !== "#admin") return;
    veSettings(settings);
  } catch (err) {
    console.error(err);
    document.getElementById("settings-body").innerHTML = loiHtml(err);
  }

  function veSettings(data) {
    const vung = document.getElementById("settings-body");
    if (!vung) return;
    const cacTab = [
      { id: "khuVuc", ten: "Khu vực" },
      { id: "loaiSan", ten: "Loại sân" },
      { id: "trinhDo", ten: "Trình độ" },
      { id: "nhanDanhGia", ten: "Nhãn đánh giá" },
    ];
    vung.innerHTML = `
      <div class="tabs" style="margin-bottom:12px">
        ${cacTab.map((t, i) => `<button class="tab ${i === 0 ? "active" : ""}" data-tab-settings="${t.id}">${t.ten}<span class="count">${(data[t.id] || []).length}</span></button>`).join("")}
      </div>
      <div id="settings-list"></div>
      <div style="margin-top:16px">
        <div class="field" style="margin-bottom:8px">
          <label for="settings-new">Thêm mục mới</label>
          <input id="settings-new" type="text" placeholder="Nhập tên mới" maxlength="50" />
        </div>
        <button class="btn btn-primary" id="settings-add">+ Thêm vào danh sách đang chọn</button>
      </div>
    `;

    let tabDangChon = "khuVuc";
    function veDanhSach() {
      const ds = data[tabDangChon] || [];
      const o = document.getElementById("settings-list");
      if (!o) return;
      if (ds.length === 0) {
        o.innerHTML = `<div class="empty">Danh sách trống.</div>`;
        return;
      }
      o.innerHTML = ds.map((item, idx) => `
        <div class="settings-row" style="display:flex;align-items:center;gap:8px;padding:8px;border:1px solid var(--line);border-radius:6px;margin-bottom:6px">
          <span style="flex:1">${escapeHtml(item.ten)}</span>
          <span class="team-meta" style="font-size:0.75rem">${escapeHtml(item.id)}</span>
          <button class="btn btn-sm btn-outline" data-sua="${escapeHtml(item.id)}" title="Sửa tên">✏️</button>
          <button class="btn btn-sm btn-outline" data-len="${escapeHtml(item.id)}" ${idx === 0 ? "disabled" : ""} title="Lên">↑</button>
          <button class="btn btn-sm btn-outline" data-xuong="${escapeHtml(item.id)}" ${idx === ds.length - 1 ? "disabled" : ""} title="Xuống">↓</button>
          <button class="btn btn-sm btn-danger" data-xoa="${escapeHtml(item.id)}" title="Xoá">🗑</button>
        </div>
      `).join("");

      // Gắn sự kiện
      o.querySelectorAll("[data-sua]").forEach((nut) => nut.addEventListener("click", async () => {
        const id = nut.dataset.sua;
        const item = ds.find((x) => x.id === id);
        const tenMoi = prompt("Tên mới:", item.ten);
        if (!tenMoi || tenMoi.trim() === item.ten) return;
        try {
          await suaDanhMuc(tabDangChon, id, tenMoi.trim());
          settings = await layCaiDat();
          veSettings(settings);
          // Giữ lại tab đang chọn
          document.querySelector(`[data-tab-settings="${tabDangChon}"]`)?.click();
        } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
      }));

      o.querySelectorAll("[data-len]").forEach((nut) => nut.addEventListener("click", async () => {
        const idx2 = ds.findIndex((x) => x.id === nut.dataset.len);
        if (idx2 > 0) {
          await doiThuTu(tabDangChon, nut.dataset.len, idx2 - 1);
          settings = await layCaiDat();
          veSettings(settings);
          document.querySelector(`[data-tab-settings="${tabDangChon}"]`)?.click();
        }
      }));

      o.querySelectorAll("[data-xuong]").forEach((nut) => nut.addEventListener("click", async () => {
        const idx2 = ds.findIndex((x) => x.id === nut.dataset.xuong);
        if (idx2 < ds.length - 1) {
          await doiThuTu(tabDangChon, nut.dataset.xuong, idx2 + 1);
          settings = await layCaiDat();
          veSettings(settings);
          document.querySelector(`[data-tab-settings="${tabDangChon}"]`)?.click();
        }
      }));

      o.querySelectorAll("[data-xoa]").forEach((nut) => nut.addEventListener("click", async () => {
        if (!confirm("Xóa mục này?")) return;
        try {
          await xoaDanhMuc(tabDangChon, nut.dataset.xoa);
          settings = await layCaiDat();
          veSettings(settings);
          document.querySelector(`[data-tab-settings="${tabDangChon}"]`)?.click();
        } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
      }));
    }

    // Tabs
    vung.querySelectorAll("[data-tab-settings]").forEach((nut) => nut.addEventListener("click", () => {
      tabDangChon = nut.dataset.tabSettings;
      vung.querySelectorAll("[data-tab-settings]").forEach((n) => n.classList.toggle("active", n === nut));
      veDanhSach();
    }));

    // Thêm mới
    const nutThem = document.getElementById("settings-add");
    const oNhap = document.getElementById("settings-new");
    nutThem.addEventListener("click", async () => {
      const ten = oNhap.value.trim();
      if (!ten) { alert("Nhập tên mục mới."); return; }
      // Tạo id duy nhất
      const id = ten.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || Date.now().toString();
      try {
        await themDanhMuc(tabDangChon, { id, ten });
        oNhap.value = "";
        settings = await layCaiDat();
        veSettings(settings);
        document.querySelector(`[data-tab-settings="${tabDangChon}"]`)?.click();
      } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
    });

    veDanhSach();
  }
}

// -------------------------------------------------------------
// 4b. TÌM ĐỒNG ĐỘI — kèo luyện tập, ai rảnh bấm "Tôi đá được"
// -------------------------------------------------------------
let moFormDongDoi = false; // form tạo kèo luyện tập đang mở hay không

// Tên hiển thị khi bấm đá: tên đội → tên trên tài khoản → email
function tenGoiToi() {
  if (doiCuaToi && doiCuaToi.ten) return doiCuaToi.ten;
  if (nguoiDung && nguoiDung.ten) return nguoiDung.ten;
  return nguoiDung && nguoiDung.email ? nguoiDung.email.split("@")[0] : "Người chơi";
}

async function trangTimDongDoi() {
  const hash = "#tim-dong-doi";
  app.innerHTML = `
    <h1>Tìm đồng đội</h1>
    <p class="page-sub">Rủ nhau đá luyện tập: tạo kèo, ai rảnh bấm "Tôi đá được", chủ kèo xem ai tham gia.</p>
    <div class="btn-row" id="dd-hanh-dong"></div>
    <div id="dd-form"></div>
    <div id="dd-danh-sach">${dangTai("Đang tải...")}</div>`;

  veNutDongDoi();
  veFormDongDoi(); // vẽ lại form nếu trước đó đang mở

  try {
    const ds = (await layDongDoiSapToi(homNay())).sort((a, b) =>
      (a.ngay + a.gio).localeCompare(b.ngay + b.gio));
    if (!vanOTrang(hash)) return;
    veDanhSachDongDoi(ds);
  } catch (err) {
    console.error(err);
    if (!vanOTrang(hash)) return;
    document.getElementById("dd-danh-sach").innerHTML = loiHtml(err);
  }
}

// Nút trên cùng: tạo kèo (đã đăng nhập) hoặc mời đăng nhập
function veNutDongDoi() {
  const o = document.getElementById("dd-hanh-dong");
  if (!o) return;
  if (!nguoiDung) {
    o.innerHTML = `<a class="btn btn-primary" href="#doi-cua-toi">Đăng nhập để tạo kèo &amp; bấm đá</a>`;
    return;
  }
  o.innerHTML = `<button class="btn btn-primary" id="dd-nut-form">${moFormDongDoi ? "✕ Đóng form" : "⚽ Tạo kèo luyện tập"}</button>`;
  document.getElementById("dd-nut-form").addEventListener("click", () => {
    moFormDongDoi = !moFormDongDoi;
    veNutDongDoi();
    veFormDongDoi(); // vẽ / xoá form tạo kèo theo trạng thái nút
  });
}

function veFormDongDoi() {
  const o = document.getElementById("dd-form");
  if (!o) return;
  if (!moFormDongDoi || !nguoiDung) { o.innerHTML = ""; return; }
  o.innerHTML = `
    <form class="form-card" id="dd-form-el" style="margin-top:14px;">
      <div class="form-grid">
        <div class="field">
          <label for="dd-ngay">Ngày đá *</label>
          <input id="dd-ngay" name="ngay" type="date" min="${homNay()}" value="${homNay()}" required />
        </div>
        <div class="field">
          <label for="dd-gio">Giờ đá *</label>
          <input id="dd-gio" name="gio" type="time" required />
        </div>
        <div class="field">
          <label for="dd-cho">Địa điểm (sân / khu vực) *</label>
          <input id="dd-cho" name="choO" maxlength="80" placeholder="VD: Sân Đề Thám, Ninh Kiều" required />
        </div>
        <div class="field">
          <label for="dd-can">Cần bao nhiêu người?</label>
          <input id="dd-can" name="canBaoNhieu" type="number" min="0" max="30" value="0" />
          <span class="hint">Để 0 nếu không ghi rõ</span>
        </div>
        <div class="field span-2">
          <label for="dd-mota">Nội dung *</label>
          <textarea id="dd-mota" name="moTa" maxlength="300" rows="3"
            placeholder="VD: Cần thêm 3–4 người đá tập thế lực thứ 7, ai rảnh tham gia nhé!" required></textarea>
        </div>
        <div class="span-2 btn-row">
          <button type="submit" class="btn btn-cone">Đăng kèo luyện tập</button>
        </div>
      </div>
    </form>`;
  document.getElementById("dd-form-el").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const nut = f.querySelector("button[type=submit]");
    nut.disabled = true;
    try {
      await taoDongDoi({
        ngay: f.ngay.value,
        gio: f.gio.value,
        choO: f.choO.value.trim(),
        canBaoNhieu: Math.max(0, Math.min(30, Number(f.canBaoNhieu.value) || 0)),
        moTa: f.moTa.value.trim(),
      }, tenGoiToi());
      moFormDongDoi = false;
      trangTimDongDoi(); // vẽ lại cả trang, danh sách sẽ có kèo mới
    } catch (err) {
      console.error(err);
      f.insertAdjacentHTML("afterbegin", loiHtml(err));
      nut.disabled = false;
    }
  });
}

function theDongDoiHtml(d) {
  const cacPhieu = Object.entries(d.votes || {}); // [uid, {ten, luc}]
  const daBam = !!nguoiDung && nguoiDung.uid in (d.votes || {});
  const laChu = !!nguoiDung && d.chuDao === nguoiDung.uid;
  const can = d.canBaoNhieu > 0
    ? `<span class="chip chip-req">Cần ~${d.canBaoNhieu} người</span>` : "";
  return `
    <article class="match-card">
      <div class="dd-head">
        <div class="mc-time"><b>${escapeHtml(d.gio)}</b><span>${escapeHtml(nhanNgay(d.ngay))}</span></div>
        <div class="dd-body">
          <div class="chips">${can}</div>
          <p class="dd-mota">${escapeHtml(d.moTa)}</p>
          <p class="match-place">📍 ${escapeHtml(d.choO)} · Chủ kèo: <b>${escapeHtml(d.tenChuDao)}</b></p>
          <div class="dd-actions">
            ${nguoiDung
              ? `<button class="btn btn-sm ${daBam ? "btn-outline" : "btn-cone"}"
                   data-vote="${escapeHtml(d.id)}" data-dabam="${daBam ? 1 : 0}">${daBam ? "✓ Đã bấm đá — bỏ?" : "Tôi đá được!"}</button>`
              : `<a class="btn btn-sm btn-ghost" href="#doi-cua-toi">Đăng nhập để bấm đá</a>`}
            <span class="dd-count">${cacPhieu.length} người${d.canBaoNhieu > 0 ? ` / cần ~${d.canBaoNhieu}` : ""}</span>
            ${laChu || laAdminToi
              ? `<button class="btn btn-sm btn-danger" data-xoa="${escapeHtml(d.id)}">Xóa</button>` : ""}
          </div>
          ${cacPhieu.length
            ? `<div class="chips dd-voters">${cacPhieu
                .map(([, v]) => `<span class="chip chip-vote">⚽ ${escapeHtml(v.ten)}</span>`).join("")}</div>`
            : ""}
        </div>
      </div>
    </article>`;
}

function veDanhSachDongDoi(ds) {
  const o = document.getElementById("dd-danh-sach");
  if (!o) return;
  o.innerHTML = ds.length
    ? `<div class="grid">${ds.map(theDongDoiHtml).join("")}</div>`
    : `<div class="empty">Chưa có kèo luyện tập nào. Hãy là người tạo kèo đầu tiên!</div>`;

  // Một listener duy nhất cho mọi nút trong danh sách
  o.onclick = async (e) => {
    const nut = e.target.closest("[data-vote]");
    if (nut) {
      nut.disabled = true;
      try {
        if (nut.dataset.dabam === "1") await boBinhChonDongDoi(nut.dataset.vote);
        else await binhChonDongDoi(nut.dataset.vote, tenGoiToi());
        trangTimDongDoi(); // vẽ lại để thấy phiếu mới
      } catch (err) {
        console.error(err);
        nut.disabled = false;
        alert("Không bấm được: " + loiTiengViet(err));
      }
      return;
    }
    const xoa = e.target.closest("[data-xoa]");
    if (xoa) {
      if (!confirm("Xóa kèo luyện tập này?")) return;
      try {
        await xoaDongDoi(xoa.dataset.xoa);
        trangTimDongDoi();
      } catch (err) {
        console.error(err);
        alert("Không xóa được: " + loiTiengViet(err));
      }
    }
  };
}

// -------------------------------------------------------------
// 4c. TÌM ĐỘI BÓNG — tìm đội theo tên/khu vực rồi xin gia nhập
// -------------------------------------------------------------
const locDoiBong = { khuVuc: "", trinhDo: "", tim: "" };

async function trangTimDoiBong() {
  const hash = location.hash;
  if (!nguoiDung) {
    app.innerHTML = `<h1>Tìm đội bóng</h1><div class="empty"><p>Đăng nhập để xem danh sách đội và xin gia nhập.</p><a class="btn btn-primary" href="#doi-cua-toi">Đăng nhập</a></div>`;
    return;
  }
  app.innerHTML = `
    <h1>Tìm đội bóng</h1>
    <p class="page-sub">Tìm đội ở Cần Thơ rồi bấm <b>Xin vào đội</b>. Đội trưởng duyệt xong, bạn đăng/gửi kèo dưới tên đội đó được.</p>
    <form class="filters" id="form-loc-doi" onsubmit="return false" autocomplete="off">
      <div class="field">
        <label for="ld-tim">Tìm theo tên đội</label>
        <input id="ld-tim" name="tim" type="search" placeholder="VD: FC Bến Ninh Kiều" value="${escapeHtml(locDoiBong.tim)}" />
      </div>
      <div class="field">
        <label for="ld-khu-vuc">Khu vực</label>
        <select id="ld-khu-vuc" name="khuVuc">${optionsHtml(DS_KHU_VUC, locDoiBong.khuVuc, "Tất cả")}</select>
      </div>
      <div class="field">
        <label for="ld-trinh-do">Trình độ</label>
        <select id="ld-trinh-do" name="trinhDo">${optionsHtml(DS_TRINH_DO, locDoiBong.trinhDo, "Tất cả")}</select>
      </div>
    </form>
    <div id="ds-doi-bong">${dangTai("Đang tải danh sách đội...")}</div>`;

  let dsDoi = null;
  let yeuCauDaGui = {};
  let doiDaThamGia = new Set();

  function theDoiBongHtml(d) {
    const laDoiCuaToi = d.id === nguoiDung.uid;
    const members = d.members || [];
    const laThanhVien = members.some((m) => m.uid === nguoiDung.uid);
    const soThanhVien = 1 + members.filter((m) => m.uid !== d.ownerUid).length;
    const yc = yeuCauDaGui[d.id];
    let nutHtml;
    if (laDoiCuaToi) {
      nutHtml = `<span class="chip chip-pitch">Đội của bạn</span>`;
    } else if (laThanhVien) {
      nutHtml = `<span class="chip chip-gps">✓ Đã là thành viên</span>`;
    } else if (yc && yc.trangThai === "cho") {
      nutHtml = `<button class="btn btn-sm btn-outline" data-rut-yeu-cau="${escapeHtml(d.id)}">⏳ Đang chờ — rút yêu cầu</button>`;
    } else if (yc && yc.trangThai === "tu-choi") {
      nutHtml = `<button class="btn btn-sm btn-cone" data-xin-doi="${escapeHtml(d.id)}" data-ten="${escapeHtml(d.ten)}">Xin vào đội (gửi lại)</button>`;
    } else {
      nutHtml = `<button class="btn btn-sm btn-cone" data-xin-doi="${escapeHtml(d.id)}" data-ten="${escapeHtml(d.ten)}">Xin vào đội</button>`;
    }
    return `
      <article class="pitch-card">
        <div class="pitch-head">
          <h3>${escapeHtml(d.ten)}</h3>
          <span class="chip">${escapeHtml(d.khuVuc || "")}</span>
        </div>
        <div class="match-place">${icon("pin")}${escapeHtml(d.sanQuen || "")}</div>
        <div class="chips">${(d.loaiSan || []).map((l) => `<span class="chip chip-pitch">${escapeHtml(tenLoaiSan(l))}</span>`).join("")}
          <span class="chip">${escapeHtml(tenTrinhDo(d.trinhDo))}</span>
          <span class="chip">${soThanhVien} thành viên</span></div>
        <div class="match-place">👤 Đội trưởng: ${escapeHtml(d.doiTruong || "")}${members.length ? `<br />Thành viên: ${members.map((m) => escapeHtml(m.tenHienThi)).join(", ")}` : ""}</div>
        <div class="btn-row" style="margin-top:8px">${nutHtml}</div>
        ${laAdminToi && !laDoiCuaToi ? `
          <div class="btn-row admin-row" data-vung-xoa>
            <button class="link-btn danger" data-xoa-doi="${escapeHtml(d.id)}" data-ten="${escapeHtml(d.ten)}">Xoá đội</button>
          </div>` : ""}
      </article>`;
  }

  function hoiXoaDoi(nut) {
    const id = nut.dataset.xoaDoi;
    const vung = nut.closest("[data-vung-xoa]");
    vung.innerHTML = `
      <span class="team-meta" style="flex-basis:100%">Xoá hồ sơ đội "${escapeHtml(nut.dataset.ten)}"? Danh sách thành viên và số điện thoại sẽ mất, mọi kèo sắp tới của đội bị huỷ. Không khôi phục được.</span>
      <button class="btn btn-outline" data-khong>Không</button>
      <button class="btn btn-danger" data-co>Xoá đội</button>`;
    vung.querySelector("[data-khong]").addEventListener("click", veKetQua);
    const co = vung.querySelector("[data-co]");
    co.addEventListener("click", async () => {
      co.disabled = true;
      try {
        await xoaDoi(id, homNay());
        dsDoi = dsDoi.filter((d) => d.id !== id);
        veKetQua();
      } catch (err) {
        console.error(err);
        vung.innerHTML = loiHtml(err);
      }
    });
  }

  function veKetQua() {
    if (!dsDoi) return;
    const tim = locDoiBong.tim.trim().toLowerCase();
    const ds = dsDoi.filter((d) =>
      (!locDoiBong.khuVuc || d.khuVuc === locDoiBong.khuVuc) &&
      (!locDoiBong.trinhDo || d.trinhDo === locDoiBong.trinhDo) &&
      (!tim || (d.ten || "").toLowerCase().includes(tim)));
    const vung = document.getElementById("ds-doi-bong");
    if (!vung) return;
    vung.innerHTML = ds.length === 0
      ? `<div class="empty">Không có đội nào khớp. Thử bỏ bớt bộ lọc.</div>`
      : `<div class="grid">${ds.map(theDoiBongHtml).join("")}</div>`;

    vung.querySelectorAll("[data-xoa-doi]").forEach((nut) => nut.addEventListener("click", () => hoiXoaDoi(nut)));
    // Xin vào đội
    vung.querySelectorAll("[data-xin-doi]").forEach((nut) => nut.addEventListener("click", async () => {
      const loiNhan = prompt(`Lời nhắn khi xin vào đội "${nut.dataset.ten}" (không bắt buộc):`, "Tôi muốn tham gia đội này.");
      nut.disabled = true;
      nut.textContent = "Đang gửi...";
      try {
        await guiYeuCauThanhVien(nut.dataset.xinDoi, nguoiDung.uid, loiNhan || "");
        yeuCauDaGui[nut.dataset.xinDoi] = { trangThai: "cho" };
        veKetQua();
      } catch (err) {
        alert("Lỗi: " + loiTiengViet(err));
        nut.disabled = false;
        nut.textContent = "Xin vào đội";
      }
    }));
    // Rút yêu cầu
    vung.querySelectorAll("[data-rut-yeu-cau]").forEach((nut) => nut.addEventListener("click", async () => {
      if (!confirm("Rút yêu cầu gia nhập đội này?")) return;
      try {
        await rutYeuCauThanhVien(nut.dataset.rutYeuCau, nguoiDung.uid);
        delete yeuCauDaGui[nut.dataset.rutYeuCau];
        veKetQua();
      } catch (err) { alert("Lỗi: " + loiTiengViet(err)); }
    }));
  }

  document.getElementById("form-loc-doi").addEventListener("input", (e) => {
    locDoiBong[e.target.name] = e.target.value;
    veKetQua();
  });

  try {
    const [ds, dangGui, daThamGia] = await Promise.all([
      layDanhSachDoi(),
      layYeuCauThanhVienDaGui(nguoiDung.uid),
      layDoiDaThamGia(nguoiDung.uid),
    ]);
    if (!vanOTrang(hash)) return;
    dsDoi = ds;
    yeuCauDaGui = dangGui || {};
    doiDaThamGia = new Set(daThamGia.map((d) => d.id));
    veKetQua();
  } catch (err) {
    console.error(err);
    if (vanOTrang(hash)) document.getElementById("ds-doi-bong").innerHTML = loiHtml(err);
  }
}

const SO_DONG_MOI_LAN = 50;
let thongBaoTesting = { noiDung: THONG_BAO_TESTING, hien: true };

async function taiThongBaoTesting() {
  try {
    thongBaoTesting = (await layThongBaoTesting()) || thongBaoTesting;
  } catch (err) {
    console.warn("Không tải được thông báo, dùng mặc định:", err);
  }
}

function veThongBaoTesting() {
  const khoa = "keosan_dong_thong_bao";
  const o = document.getElementById("thong-bao-testing");
  let daDong = false;
  try { daDong = localStorage.getItem(khoa) === thongBaoTesting.noiDung; } catch (e) { daDong = false; }
  o.hidden = !thongBaoTesting.hien || !thongBaoTesting.noiDung || daDong;
  if (o.hidden) return;
  o.innerHTML = `
    <p>${escapeHtml(thongBaoTesting.noiDung)} <a href="#ho-tro">Gửi phản hồi</a></p>
    <button type="button" aria-label="Đóng thông báo">✕</button>`;
  o.querySelector("button").addEventListener("click", () => {
    o.hidden = true;
    try { localStorage.setItem(khoa, thongBaoTesting.noiDung); } catch (e) { console.warn(e); }
  });
}

function tenLoaiBaoCao(id) { return (LOAI_BAO_CAO.find((l) => l.id === id) || { ten: id }).ten; }

function trangThaiBaoCaoHtml(id) {
  const tt = TRANG_THAI_BAO_CAO[id] || TRANG_THAI_BAO_CAO.pending;
  return `<span class="status ${tt.mau}">${tt.ten}</span>`;
}

async function nenAnh(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch (e) { throw { code: "kss/anh-hong" }; }
    const khung = document.createElement("canvas");
    for (const [canhDai, chatLuong] of [[1600, .8], [1280, .7], [1024, .6], [800, .5]]) {
      const tiLe = Math.min(1, canhDai / Math.max(img.naturalWidth, img.naturalHeight));
      khung.width = Math.max(1, Math.round(img.naturalWidth * tiLe));
      khung.height = Math.max(1, Math.round(img.naturalHeight * tiLe));
      const but = khung.getContext("2d");
      but.fillStyle = "#fff";
      but.fillRect(0, 0, khung.width, khung.height);
      but.drawImage(img, 0, 0, khung.width, khung.height);
      const duLieu = khung.toDataURL("image/jpeg", chatLuong);
      if (duLieu.length <= 700000) return duLieu;
    }
    throw { code: "kss/anh-qua-lon" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function anhBaoCaoHtml(duLieu) {
  return duLieu
    ? `<img class="bc-anh" src="${escapeHtml(duLieu)}" alt="Ảnh chụp màn hình đính kèm" />`
    : `<p class="team-meta">Không tìm thấy ảnh đính kèm.</p>`;
}

function trangHoTro() {
  app.innerHTML = `
    <h1>Hỗ trợ</h1>
    <p class="page-sub">Gặp lỗi hoặc có góp ý? Gửi cho chúng tôi, phản hồi sẽ hiện ngay tại trang này.</p>
    ${!nguoiDung
      ? `<div class="empty">Đăng nhập để gửi báo cáo và theo dõi phản hồi.
          <p><a class="btn btn-primary" href="#doi-cua-toi">Đăng nhập</a></p></div>`
      : `<form class="form-card" id="form-bao-cao" novalidate>
          <div class="form-grid">
            <div class="field span-2">
              <label for="bc-tieu-de">Tiêu đề *</label>
              <input id="bc-tieu-de" name="tieuDe" maxlength="100" placeholder="VD: Không bấm được nút Đăng kèo" />
              <span class="error"></span>
            </div>
            <div class="field span-2">
              <label for="bc-loai">Loại vấn đề *</label>
              <select id="bc-loai" name="loai">${optionsHtml(LOAI_BAO_CAO, "bug")}</select>
            </div>
            <div class="field span-2">
              <label for="bc-mo-ta">Mô tả chi tiết *</label>
              <textarea id="bc-mo-ta" name="moTa" rows="5" maxlength="2000" placeholder="Bạn đang làm gì, điều gì đã xảy ra, bạn dùng điện thoại hay máy tính?"></textarea>
              <span class="error"></span>
            </div>
            <div class="field span-2">
              <label for="bc-anh">Ảnh chụp màn hình (không bắt buộc)</label>
              <input id="bc-anh" name="anh" type="file" accept="image/*" />
              <span class="hint">1 ảnh, tự thu nhỏ trước khi gửi. Hãy che thông tin riêng tư trong ảnh.</span>
            </div>
            <div class="span-2">
              <div id="bc-thong-bao" aria-live="polite"></div>
              <button class="btn btn-primary btn-block" type="submit">Gửi báo cáo</button>
              <p class="team-meta">Báo cáo được gửi kèm tên hiển thị và email của bạn. Chỉ bạn và Admin xem được.</p>
            </div>
          </div>
        </form>
        <section class="section">
          <div class="section-head"><h2>Báo cáo của bạn</h2></div>
          <div id="bc-cua-toi">${dangTai()}</div>
        </section>`}`;
  if (!nguoiDung) return;

  veBaoCaoCuaToi();
  const form = document.getElementById("form-bao-cao");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const tb = document.getElementById("bc-thong-bao");
    const bc = { tieuDe: form.tieuDe.value.trim(), loai: form.loai.value, moTa: form.moTa.value.trim() };
    const loi = {};
    if (bc.tieuDe.length < 3) loi.tieuDe = "Tiêu đề cần ít nhất 3 ký tự.";
    if (bc.moTa.length < 10) loi.moTa = "Mô tả cần ít nhất 10 ký tự.";
    hienLoiForm(form, loi);
    tb.innerHTML = "";
    if (Object.keys(loi).length) return;

    const nut = form.querySelector("button[type=submit]");
    nut.disabled = true;
    nut.textContent = "Đang gửi...";
    try {
      const anh = form.anh.files[0] ? await nenAnh(form.anh.files[0]) : "";
      await guiBaoCao(bc, tenGoiToi().slice(0, 50), anh);
      form.reset();
      tb.innerHTML = `<div class="notice notice-ok">✅ Đã gửi báo cáo. Cảm ơn bạn đã góp ý!</div>`;
      veBaoCaoCuaToi();
    } catch (err) {
      console.error(err);
      tb.innerHTML = loiHtml(err);
    }
    nut.disabled = false;
    nut.textContent = "Gửi báo cáo";
  });
}

async function veBaoCaoCuaToi() {
  let html, ds = [];
  try {
    ds = (await layBaoCaoCuaToi(nguoiDung.uid))
      .sort((a, b) => (b.taoLuc?.seconds || 0) - (a.taoLuc?.seconds || 0));
    html = ds.length === 0
      ? `<div class="empty">Bạn chưa gửi báo cáo nào.</div>`
      : ds.map((b) => `
        <article class="bc-the">
          <div class="match-top"><b class="bc-chu">${escapeHtml(b.tieuDe)}</b>${trangThaiBaoCaoHtml(b.trangThai)}</div>
          <div class="team-meta">${escapeHtml(tenLoaiBaoCao(b.loai))} · ${escapeHtml(thoiGianTruoc(b.taoLuc))}</div>
          <p class="bc-chu">${escapeHtml(b.moTa)}</p>
          ${b.coAnh ? `<div><button type="button" class="link-btn" data-xem-anh="${escapeHtml(b.id)}">Xem ảnh đính kèm</button></div>` : ""}
          ${b.phanHoi ? `<div class="notice notice-info bc-chu"><b>Phản hồi từ Admin:</b> ${escapeHtml(b.phanHoi)}</div>` : ""}
        </article>`).join("");
  } catch (err) {
    console.error(err);
    html = loiHtml(err);
  }
  const o = document.getElementById("bc-cua-toi");
  if (!o) return;
  o.innerHTML = html;
  o.querySelectorAll("[data-xem-anh]").forEach((nut) => nut.addEventListener("click", async () => {
    nut.disabled = true;
    const vung = nut.parentElement;
    try { vung.innerHTML = anhBaoCaoHtml(await layAnhBaoCao(nut.dataset.xemAnh)); }
    catch (err) { vung.innerHTML = loiHtml(err); }
  }));
}

let locBaoCao = "";

async function veAdminBaoCao(soLuong = SO_DONG_MOI_LAN) {
  const o = document.getElementById("admin-bao-cao");
  o.innerHTML = `<h2>Báo cáo từ người dùng</h2>${dangTai()}`;
  let ds;
  try { ds = await layBaoCaoMoiNhat(soLuong); }
  catch (err) {
    console.error(err);
    o.innerHTML = `<h2>Báo cáo từ người dùng</h2>${loiHtml(err)}`;
    return;
  }
  const dem = (tt) => ds.filter((b) => !tt || b.trangThai === tt).length;

  function ve() {
    const loc = ds.filter((b) => !locBaoCao || b.trangThai === locBaoCao);
    const cacTab = [["", "Tất cả"], ...Object.entries(TRANG_THAI_BAO_CAO).map(([id, t]) => [id, t.ten])];
    o.innerHTML = `
      <h2>Báo cáo từ người dùng</h2>
      <div class="tabs">${cacTab.map(([id, ten]) =>
        `<button class="tab ${id === locBaoCao ? "active" : ""}" data-loc="${id}">${ten}<span class="count">${dem(id)}</span></button>`).join("")}</div>
      ${loc.length === 0 ? `<div class="empty">Không có báo cáo nào.</div>` : loc.map((b) => `
        <details class="bc-the" data-bc="${escapeHtml(b.id)}">
          <summary>
            <span class="match-top"><b class="bc-chu">${escapeHtml(b.tieuDe)}</b>${trangThaiBaoCaoHtml(b.trangThai)}</span>
            <span class="team-meta bc-chu">${escapeHtml(tenLoaiBaoCao(b.loai))} · ${escapeHtml(b.tenNguoiGui)} · ${escapeHtml(thoiGianTruoc(b.taoLuc))}</span>
          </summary>
          <div data-chi-tiet></div>
        </details>`).join("")}
      ${ds.length === soLuong ? `<button class="btn btn-outline btn-block" data-them>Xem thêm</button>` : ""}`;
    o.querySelectorAll("[data-loc]").forEach((nut) =>
      nut.addEventListener("click", () => { locBaoCao = nut.dataset.loc; ve(); }));
    o.querySelectorAll("[data-bc]").forEach((the) => the.addEventListener("toggle", () => {
      if (the.open) moChiTiet(the, ds.find((b) => b.id === the.dataset.bc));
    }));
    o.querySelector("[data-them]")?.addEventListener("click", () => veAdminBaoCao(soLuong + SO_DONG_MOI_LAN));
  }

  async function moChiTiet(the, b) {
    const vung = the.querySelector("[data-chi-tiet]");
    if (vung.innerHTML) return;
    vung.innerHTML = dangTai();
    let anh, ghiChu;
    try {
      [anh, ghiChu] = await Promise.all([b.coAnh ? layAnhBaoCao(b.id) : "", layGhiChuNoiBo(b.id)]);
    } catch (err) {
      console.error(err);
      vung.innerHTML = loiHtml(err);
      return;
    }
    const ma = escapeHtml(b.id);
    const luc = b.taoLuc ? new Date(b.taoLuc.seconds * 1000).toLocaleString("vi-VN") : "";
    vung.innerHTML = `
      <p class="team-meta bc-chu">Người gửi: <b>${escapeHtml(b.tenNguoiGui)}</b> · ${escapeHtml(b.emailNguoiGui)} · ${escapeHtml(luc)}</p>
      <p class="bc-chu">${escapeHtml(b.moTa)}</p>
      ${b.coAnh ? anhBaoCaoHtml(anh) : ""}
      <form class="form-grid" style="margin-top:12px">
        <div class="field span-2">
          <label for="tt-${ma}">Trạng thái xử lý</label>
          <select id="tt-${ma}" name="trangThai">${optionsHtml(Object.entries(TRANG_THAI_BAO_CAO).map(([id, t]) => ({ id, ten: t.ten })), b.trangThai)}</select>
        </div>
        <div class="field">
          <label for="gc-${ma}">Ghi chú nội bộ</label>
          <textarea id="gc-${ma}" name="ghiChu" rows="3" maxlength="1000">${escapeHtml(ghiChu)}</textarea>
          <span class="hint">Chỉ Admin thấy.</span>
        </div>
        <div class="field">
          <label for="ph-${ma}">Phản hồi người dùng</label>
          <textarea id="ph-${ma}" name="phanHoi" rows="3" maxlength="1000">${escapeHtml(b.phanHoi)}</textarea>
          <span class="hint">Người gửi sẽ thấy ở trang Hỗ trợ.</span>
        </div>
        <div class="span-2">
          <div data-tb aria-live="polite"></div>
          <button class="btn btn-primary" type="submit">Lưu xử lý</button>
        </div>
      </form>`;
    const form = vung.querySelector("form");
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nut = form.querySelector("button");
      const tb = form.querySelector("[data-tb]");
      const moi = { trangThai: form.trangThai.value, phanHoi: form.phanHoi.value.trim() };
      nut.disabled = true;
      tb.innerHTML = "";
      try {
        await xuLyBaoCao(b.id, { ...moi, ghiChu: form.ghiChu.value.trim() });
        Object.assign(b, moi);
        the.querySelector(".status").outerHTML = trangThaiBaoCaoHtml(b.trangThai);
        o.querySelectorAll("[data-loc]").forEach((tab) =>
          (tab.querySelector(".count").textContent = dem(tab.dataset.loc)));
        tb.innerHTML = `<div class="notice notice-ok">✅ Đã lưu.</div>`;
      } catch (err) {
        console.error(err);
        tb.innerHTML = loiHtml(err);
      }
      nut.disabled = false;
    });
  }

  ve();
}

async function veAdminBinhLuan(soLuong = SO_DONG_MOI_LAN) {
  const o = document.getElementById("admin-binh-luan");
  o.innerHTML = `<h2>Bình luận của người dùng</h2>${dangTai()}`;
  let ds;
  try { ds = await layDanhGiaMoiNhat(soLuong); }
  catch (err) {
    console.error(err);
    o.innerHTML = `<h2>Bình luận của người dùng</h2>${loiHtml(err)}`;
    return;
  }

  function ve() {
    const coChu = ds.filter((dg) => dg.nhanXet);
    o.innerHTML = `
      <h2>Bình luận của người dùng</h2>
      <p class="team-meta">Nhận xét trong đánh giá sau trận. Xoá bình luận chỉ xoá phần chữ, số sao và nhãn vẫn giữ nguyên.</p>
      ${coChu.length === 0 ? `<div class="empty">Không có bình luận nào.</div>` : coChu.map((dg) => `
        <article class="bc-the">
          <div class="review-head">
            <span class="bc-chu"><b>${escapeHtml(dg.tuDoiTen)}</b> → <b>${escapeHtml(dg.choDoiTen)}</b> · ${escapeHtml(thoiGianTruoc(dg.taoLuc))}</span>
            <span class="stars-text">${saoChu(dg.soSao)}</span>
          </div>
          <p class="bc-chu">${escapeHtml(dg.nhanXet)}</p>
          <div class="btn-row" data-vung-xoa>
            <button class="link-btn danger" data-xoa-bl="${escapeHtml(dg.id)}">Xoá bình luận</button>
          </div>
        </article>`).join("")}
      ${ds.length === soLuong ? `<button class="btn btn-outline btn-block" data-them>Xem thêm</button>` : ""}`;
    o.querySelectorAll("[data-xoa-bl]").forEach((nut) => nut.addEventListener("click", () => hoiXoa(nut)));
    o.querySelector("[data-them]")?.addEventListener("click", () => veAdminBinhLuan(soLuong + SO_DONG_MOI_LAN));
  }

  function hoiXoa(nut) {
    const id = nut.dataset.xoaBl;
    const vung = nut.closest("[data-vung-xoa]");
    vung.innerHTML = `
      <span class="team-meta" style="flex-basis:100%">Xoá bình luận này? Không khôi phục được.</span>
      <button class="btn btn-outline" data-khong>Không</button>
      <button class="btn btn-danger" data-co>Xoá bình luận</button>`;
    vung.querySelector("[data-khong]").addEventListener("click", ve);
    const co = vung.querySelector("[data-co]");
    co.addEventListener("click", async () => {
      co.disabled = true;
      try {
        await xoaBinhLuan(id);
        ds.find((dg) => dg.id === id).nhanXet = "";
        ve();
      } catch (err) {
        console.error(err);
        vung.innerHTML = loiHtml(err);
      }
    });
  }

  ve();
}

function veAdminThongBao() {
  const o = document.getElementById("admin-thong-bao");
  o.innerHTML = `
    <h2>Thông báo đầu trang</h2>
    <form class="form-grid">
      <div class="field span-2">
        <label for="tb-noi-dung">Nội dung</label>
        <textarea id="tb-noi-dung" name="noiDung" rows="4" maxlength="500">${escapeHtml(thongBaoTesting.noiDung)}</textarea>
        <span class="hint">Đổi nội dung thì người đã đóng thông báo cũ sẽ thấy lại.</span>
      </div>
      <div class="field span-2">
        <label class="check" style="align-self:flex-start"><input type="checkbox" name="hien" ${thongBaoTesting.hien ? "checked" : ""} /> Hiện thông báo trên web</label>
      </div>
      <div class="span-2">
        <div data-tb aria-live="polite"></div>
        <button class="btn btn-primary" type="submit">Lưu thông báo</button>
      </div>
    </form>`;
  const form = o.querySelector("form");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nut = form.querySelector("button");
    const tb = form.querySelector("[data-tb]");
    const moi = { noiDung: form.noiDung.value.trim(), hien: form.hien.checked };
    nut.disabled = true;
    try {
      await luuThongBaoTesting(moi.noiDung, moi.hien);
      thongBaoTesting = moi;
      veThongBaoTesting();
      tb.innerHTML = `<div class="notice notice-ok">✅ Đã lưu.</div>`;
    } catch (err) {
      console.error(err);
      tb.innerHTML = loiHtml(err);
    }
    nut.disabled = false;
  });
}

// -------------------------------------------------------------
// 5. BỘ ĐIỀU HƯỚNG (router)
// -------------------------------------------------------------
let vuaDangId = null; // id kèo vừa đăng (để báo "Đã đăng kèo!" một lần)

function dieuHuong() {
  const ten = location.hash.slice(1); // "#keo-k1" → "keo-k1"
  let trang = "home";

  if (ten === "tim-keo") { trang = "tim-keo"; trangTimKeo(); }
  else if (ten === "dang-keo") { trang = "dang-keo"; trangDangKeo(); }
  else if (ten === "tim-dong-doi") { trang = "tim-dong-doi"; trangTimDongDoi(); }
  else if (ten === "tim-doi-bong") { trang = "tim-doi-bong"; trangTimDoiBong(); }
  else if (ten === "doi-cua-toi") { trang = "doi-cua-toi"; trangDoiCuaToi(); }
  else if (ten === "ho-tro") { trang = "ho-tro"; trangHoTro(); }
  else if (ten === "admin") { trang = "admin"; trangAdmin(); }
  else if (ten === "san-bong") { trang = "san-bong"; trangSanBong(); }
  else if (ten.startsWith("keo-")) {
    trang = "keo";
    const id = decodeURIComponent(ten.slice(4));
    trangChiTiet(id, id === vuaDangId ? "da-dang" : null);
    vuaDangId = null;
  }
  else trangChu();

  // Tô đậm mục menu đang mở (chi tiết kèo thì tô "Tìm kèo")
  const mucMenu = trang === "keo" ? "tim-keo" : trang;
  document.querySelectorAll("[data-nav]").forEach((a) =>
    a.classList.toggle("active", a.dataset.nav === mucMenu));

  window.scrollTo(0, 0);
}

// -------------------------------------------------------------
// 6. KHỞI ĐỘNG
// Chờ Firebase cho biết đã đăng nhập hay chưa, rồi mới vẽ trang.
// -------------------------------------------------------------
app.innerHTML = `<div class="empty">Đang tải...</div>`;
let daKhoiDong = false;

theoDoiDangNhap(async (user) => {
  nguoiDung = user;
  doiCuaToi = null;
  laAdminToi = false;
  dangSuaDoi = false;
  if (!daKhoiDong) demLuotTruyCap(!!user);
  // Tải settings từ Firestore trước khi vẽ trang
  if (user) {
    try {
      [doiCuaToi, laAdminToi] = await Promise.all([layDoi(user.uid), laAdmin(user.uid)]);
    } catch (err) {
      console.error(err);
      app.innerHTML = `<div class="notice notice-warn">Không đọc được hồ sơ đội: ${escapeHtml(loiTiengViet(err))}</div>`;
      return;
    }
  }
  // Tải settings trước, sau đó mới vẽ trang
  await Promise.all([taiSettings(), taiThongBaoTesting()]);
  veThongBaoTesting();
  capNhatMenuTaiKhoan();
  dieuHuong();
  if (!daKhoiDong) {
    daKhoiDong = true;
    window.addEventListener("hashchange", dieuHuong);
  }
});

// Ghi 1 lượt truy cập, tối đa 1 lần / phiên trình duyệt / ngày.
// Lỗi (mất mạng, rules chưa dán...) thì bỏ qua, không làm hỏng trang.
function demLuotTruyCap(daDangNhap) {
  const ngay = homNay();
  const khoa = "keosan_da_dem_" + ngay;
  try {
    if (sessionStorage.getItem(khoa)) return;
    sessionStorage.setItem(khoa, "1");
  } catch (e) { /* trình duyệt chặn sessionStorage → vẫn đếm */ }
  ghiLuotTruyCap(ngay, daDangNhap).catch((err) => console.warn("Không ghi được lượt truy cập:", err));
}

// Đổi chữ ở mục menu cuối: "Đăng nhập" hoặc tên đội; hiện mục Quản trị nếu là admin
function capNhatMenuTaiKhoan() {
  document.querySelectorAll("[data-nav=admin]").forEach((a) => (a.hidden = !laAdminToi));
  const nhan = !nguoiDung ? "Đăng nhập" : doiCuaToi ? doiCuaToi.ten : "Tạo đội";
  document.querySelectorAll("[data-nav=doi-cua-toi] .nav-label").forEach((el) => (el.textContent = nhan));
}

