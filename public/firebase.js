// =============================================================
//  firebase.js — MỌI việc nói chuyện với Firebase nằm ở file này.
//  app.js chỉ gọi các hàm bên dưới, không gọi Firebase trực tiếp.
//  Nhờ vậy sau này đổi backend chỉ cần sửa file này.
// =============================================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged,
  createUserWithEmailAndPassword, signInWithEmailAndPassword,
  GoogleAuthProvider, signInWithPopup, sendPasswordResetEmail, signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, serverTimestamp,
  collection, addDoc, query, where, getCountFromServer, Timestamp,
  getDocs, orderBy, limit, updateDoc, runTransaction, deleteDoc, writeBatch,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const fbApp = initializeApp(firebaseConfig);
const auth = getAuth(fbApp);
const db = getFirestore(fbApp);

// ---------- Đăng nhập ----------

// Gọi hàm "khiThayDoi(user)" mỗi khi người dùng đăng nhập / đăng xuất.
// user = null nghĩa là chưa đăng nhập.
export function theoDoiDangNhap(khiThayDoi) {
  return onAuthStateChanged(auth, (u) =>
    khiThayDoi(u ? { uid: u.uid, email: u.email, ten: u.displayName } : null));
}

export function dangKyEmail(email, matKhau) {
  return createUserWithEmailAndPassword(auth, email, matKhau);
}
export function dangNhapEmail(email, matKhau) {
  return signInWithEmailAndPassword(auth, email, matKhau);
}
export function dangNhapGoogle() {
  return signInWithPopup(auth, new GoogleAuthProvider());
}
export function guiEmailDatLaiMatKhau(email) {
  return sendPasswordResetEmail(auth, email);
}
export function dangXuat() {
  return signOut(auth);
}

// ---------- Hồ sơ đội ----------
// Cấu trúc trên Firestore:
//   teams/{uid}                  → thông tin công khai của đội (ai đăng nhập cũng xem được)
//   teams/{uid}/private/lienHe   → số điện thoại (chỉ chủ đội đọc được; bước 5 mở cho đội đã chốt kèo)
// Mỗi tài khoản có đúng 1 đội, nên dùng luôn uid làm id của đội.

export async function layDoi(uid) {
  const snap = await getDoc(doc(db, "teams", uid));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function layLienHeDoi(uid) {
  const snap = await getDoc(doc(db, "teams", uid, "private", "lienHe"));
  return snap.exists() ? snap.data().soDienThoai : "";
}

// laMoi = true khi tạo lần đầu (để ghi thời điểm tạo)
export async function luuDoi(uid, thongTin, soDienThoai, laMoi) {
  const duLieu = {
    ten: thongTin.ten,
    khuVuc: thongTin.khuVuc,
    sanQuen: thongTin.sanQuen,
    loaiSan: thongTin.loaiSan,
    trinhDo: thongTin.trinhDo,
    doiTruong: thongTin.doiTruong,
    ownerUid: uid,
    capNhatLuc: serverTimestamp(),
  };
  if (laMoi) duLieu.taoLuc = serverTimestamp();
  await setDoc(doc(db, "teams", uid), duLieu, { merge: true });
  await setDoc(doc(db, "teams", uid, "private", "lienHe"), { soDienThoai });
}

export async function xoaDoi(uid, tuNgay) {
  const keoSapToi = (await layKeoCuaDoi(uid)).filter((k) =>
    k.ngay >= tuNgay && ["dang-tim", "cho-xac-nhan", "da-chot"].includes(k.trangThai));
  const lo = writeBatch(db);
  keoSapToi.forEach((k) =>
    lo.update(doc(db, "matches", k.id), { trangThai: "da-huy", capNhatLuc: serverTimestamp() }));
  lo.delete(doc(db, "teams", uid, "private", "lienHe"));
  lo.delete(doc(db, "teams", uid));
  return lo.commit();
}

// ---------- Lượt truy cập ----------
// Mỗi lần có người mở web (tối đa 1 lần / phiên trình duyệt / ngày)
// ta ghi 1 document nhỏ vào collection "visits". Không lưu email hay thông tin cá nhân.
export function ghiLuotTruyCap(ngay, daDangNhap) {
  return addDoc(collection(db, "visits"), {
    ngay,                 // "YYYY-MM-DD" theo giờ của người xem
    luc: serverTimestamp(),
    daDangNhap: !!daDangNhap,
  });
}

// ---------- Tìm đồng đội ----------
// dongDoi/{id}: kèo luyện tập — rủ mọi người đá cùng.
//   { chuDao, tenChuDao, ngay, gio, choO, canBaoNhieu, moTa,
//     votes: { [uid]: { ten, luc } }, taoLuc }
// Mỗi tài khoản bấm "Tôi đá được" tối đa 1 phiếu (key = uid), bỏ được bất cứ lúc nào.
// Phiếu lưu ngay trên document nên xem danh sách KHÔNG tốn thêm lượt đọc Firestore.

export async function taoDongDoi(t, tenNguoiTao) {
  const ref = await addDoc(collection(db, "dongDoi"), {
    chuDao: auth.currentUser.uid,
    tenChuDao: tenNguoiTao,
    ngay: t.ngay,
    gio: t.gio,
    choO: t.choO,
    canBaoNhieu: t.canBaoNhieu, // số người cần (0 = không ghi rõ)
    moTa: t.moTa,
    votes: {},
    taoLuc: serverTimestamp(),
  });
  return ref.id;
}

// Các kèo từ ngày trở đi (tối đa 100), sắp theo ngày
export async function layDongDoiSapToi(tuNgay) {
  const q = query(collection(db, "dongDoi"),
    where("ngay", ">=", tuNgay), orderBy("ngay"), limit(100));
  return (await getDocs(q)).docs.map((snap) => {
    const d = snap.data();
    return { id: snap.id, ...d, votes: d.votes || {} };
  });
}

// Bấm "Tôi đá được". Dùng transaction để 2 người bấm cùng lúc
// không làm mất phiếu của nhau.
export async function binhChonDongDoi(id, ten) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, "dongDoi", id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("Kèo này vừa bị xóa.");
    const votes = snap.data().votes || {};
    votes[auth.currentUser.uid] = { ten, luc: serverTimestamp() };
    tx.update(ref, { votes });
  });
}

// Bỏ phiếu của mình
export async function boBinhChonDongDoi(id) {
  await runTransaction(db, async (tx) => {
    const ref = doc(db, "dongDoi", id);
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const votes = snap.data().votes || {};
    delete votes[auth.currentUser.uid];
    tx.update(ref, { votes });
  });
}

// Chủ kèo (hoặc admin) xóa kèo luyện tập
export async function xoaDongDoi(id) {
  await deleteDoc(doc(db, "dongDoi", id));
}

// ---------- Admin ----------
// Một tài khoản là admin khi có document admins/{uid}.
// Document này chỉ tạo được bằng tay trong Firebase Console (rules chặn ghi từ web).
export async function laAdmin(uid) {
  try {
    return (await getDoc(doc(db, "admins", uid))).exists();
  } catch (e) {
    return false;
  }
}

// Đếm số document khớp điều kiện mà không phải tải hết về (rẻ và nhanh)
async function dem(q) {
  return (await getCountFromServer(q)).data().count;
}

// Lấy toàn bộ số liệu cho trang Admin.
// cacNgay: mảng 7 chuỗi "YYYY-MM-DD" (cũ → mới, phần tử cuối là hôm nay)
// dauNgay: đối tượng Date lúc 00:00 hôm nay (giờ của máy admin)
export async function layThongKe(cacNgay, dauNgay) {
  const homNay = cacNgay[cacNgay.length - 1];
  const visits = collection(db, "visits");
  const teams = collection(db, "teams");
  const matches = collection(db, "matches");
  const tuDauNgay = Timestamp.fromDate(dauNgay);

  const [theoNgay, tongTruyCap, tongDoi, doiMoi, matchHomNay, dangTim, choXacNhan] = await Promise.all([
    Promise.all(cacNgay.map((n) => dem(query(visits, where("ngay", "==", n))))),
    dem(visits),
    dem(teams),
    dem(query(teams, where("taoLuc", ">=", tuDauNgay))),
    // "chotLuc" = lúc kèo được chốt. Sẽ được ghi ở bước 3–5 khi chủ kèo bấm Chấp nhận.
    dem(query(matches, where("chotLuc", ">=", tuDauNgay))),
    // Chỉ đếm kèo chưa qua ngày. Hai truy vấn này cần "composite index":
    // lần đầu chạy, Firebase báo lỗi kèm đường link tạo index (trang Admin sẽ hiện link đó).
    dem(query(matches, where("trangThai", "==", "dang-tim"), where("ngay", ">=", homNay))),
    dem(query(matches, where("trangThai", "==", "cho-xac-nhan"), where("ngay", ">=", homNay))),
  ]);

  return {
    truyCapTheoNgay: cacNgay.map((ngay, i) => ({ ngay, so: theoNgay[i] })),
    truyCapHomNay: theoNgay[theoNgay.length - 1],
    tongTruyCap, tongDoi, doiMoi, matchHomNay, dangTim, choXacNhan,
  };
}

// ---------- Kèo (collection "matches") ----------
// Mỗi kèo lưu kèm tên/trình độ của đội đăng (doiTen, doiTrinhDo, doiTruong)
// để xem danh sách không phải đọc thêm hồ sơ đội. Rules kiểm tra các giá trị này
// phải khớp đúng hồ sơ đội, nên không ai giả mạo tên đội khác được.
// KHÔNG lưu số điện thoại trong kèo: ai cũng xem được danh sách kèo.

function docThanhKeo(snap) {
  return { id: snap.id, ...snap.data() };
}

export async function dangKeo(uid, doi, du) {
  const ref = await addDoc(collection(db, "matches"), {
    doiDang: uid,
    doiTen: doi.ten,
    doiTrinhDo: doi.trinhDo,
    doiTruong: doi.doiTruong,
    ngay: du.ngay, gio: du.gio,
    khuVuc: du.khuVuc, san: du.san,
    loaiSan: du.loaiSan, trinhDo: du.trinhDo,
    phi: du.phi, soDoiCan: du.soDoiCan,
    ghiChu: du.ghiChu,
    // Vị trí sân (không bắt buộc): toạ độ GPS và/hoặc link Google Maps
    viDo: du.viDo ?? null,
    kinhDo: du.kinhDo ?? null,
    linkBanDo: du.linkBanDo || "",
    // Sân chọn từ danh bạ (rỗng nếu tự nhập)
    sanId: du.sanId || "",
    diaChiSan: du.diaChiSan || "",
    trangThai: "dang-tim",
    doiNhan: null,
    soYeuCauCho: 0, // số đội đang chờ trả lời (bước 4)
    taoLuc: serverTimestamp(),
  });
  return ref.id;
}

// Kèo từ hôm nay trở đi (tối đa 200 kèo gần nhất), sắp theo ngày
export async function layKeoSapToi(tuNgay) {
  const q = query(collection(db, "matches"),
    where("ngay", ">=", tuNgay), orderBy("ngay"), limit(200));
  return (await getDocs(q)).docs.map(docThanhKeo);
}

export async function layKeo(id) {
  const snap = await getDoc(doc(db, "matches", id));
  return snap.exists() ? docThanhKeo(snap) : null;
}

// Mọi kèo liên quan tới một đội: đội đó đăng, hoặc đội đó được chốt
export async function layKeoCuaDoi(uid) {
  const [daDang, duocChot] = await Promise.all([
    getDocs(query(collection(db, "matches"), where("doiDang", "==", uid))),
    getDocs(query(collection(db, "matches"), where("doiNhan", "==", uid))),
  ]);
  return [...daDang.docs, ...duocChot.docs].map(docThanhKeo);
}

export function huyKeo(id) {
  return updateDoc(doc(db, "matches", id), { trangThai: "da-huy", capNhatLuc: serverTimestamp() });
}

// ---------- Yêu cầu nhận kèo (collection "requests") ----------
// Mỗi yêu cầu có id = "<idKèo>_<uidĐộiGửi>", nên một đội chỉ gửi được
// 1 yêu cầu cho 1 kèo. Lưu kèm chuKeo (uid chủ kèo) để chủ kèo đọc được.
//
// Gửi / rút yêu cầu dùng "transaction": đọc kèo → ghi yêu cầu → cập nhật
// bộ đếm soYeuCauCho và trạng thái kèo, TẤT CẢ cùng lúc. Nếu một bước lỗi
// thì không bước nào được ghi, nên số liệu không bao giờ bị lệch.

function idYeuCau(keoId, uid) { return `${keoId}_${uid}`; }

export async function guiYeuCau(keoId, uid, doi, loiNhan) {
  const keoRef = doc(db, "matches", keoId);
  const ycRef = doc(db, "requests", idYeuCau(keoId, uid));
  await runTransaction(db, async (tx) => {
    const keoSnap = await tx.get(keoRef);
    const ycSnap = await tx.get(ycRef);
    if (!keoSnap.exists()) throw { code: "kss/khong-co-keo" };
    const keo = keoSnap.data();
    if (keo.doiDang === uid) throw { code: "kss/keo-cua-minh" };
    if (!["dang-tim", "cho-xac-nhan"].includes(keo.trangThai)) throw { code: "kss/keo-da-dong" };
    if (ycSnap.exists()) throw { code: "kss/da-gui" };

    tx.set(ycRef, {
      keoId,
      chuKeo: keo.doiDang,
      doiGui: uid,
      doiTen: doi.ten,
      doiTrinhDo: doi.trinhDo,
      doiTruong: doi.doiTruong,
      loiNhan,
      trangThai: "cho",
      taoLuc: serverTimestamp(),
    });
    tx.update(keoRef, {
      soYeuCauCho: (keo.soYeuCauCho || 0) + 1,
      trangThai: "cho-xac-nhan",
    });
  });
}

export async function rutYeuCau(keoId, uid) {
  const keoRef = doc(db, "matches", keoId);
  const ycRef = doc(db, "requests", idYeuCau(keoId, uid));
  await runTransaction(db, async (tx) => {
    const keoSnap = await tx.get(keoRef);
    const ycSnap = await tx.get(ycRef);
    if (!ycSnap.exists()) return; // đã rút rồi
    const keo = keoSnap.data();
    if (!["dang-tim", "cho-xac-nhan"].includes(keo.trangThai)) throw { code: "kss/keo-da-dong" };
    const conLai = Math.max(0, (keo.soYeuCauCho || 0) - 1);
    tx.delete(ycRef);
    tx.update(keoRef, {
      soYeuCauCho: conLai,
      trangThai: conLai > 0 ? "cho-xac-nhan" : "dang-tim",
    });
  });
}

// Yêu cầu của đội mình cho 1 kèo (null nếu chưa gửi)
export async function layYeuCauCuaToi(keoId, uid) {
  const snap = await getDoc(doc(db, "requests", idYeuCau(keoId, uid)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Chủ kèo: danh sách đội đã gửi yêu cầu cho kèo của mình
export async function layYeuCauCuaKeo(keoId, chuKeoUid) {
  const q = query(collection(db, "requests"),
    where("keoId", "==", keoId), where("chuKeo", "==", chuKeoUid));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Mọi yêu cầu đội mình đã gửi (cho tab "Yêu cầu đã gửi")
export async function layYeuCauDaGui(uid) {
  const q = query(collection(db, "requests"), where("doiGui", "==", uid));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ---------- Chốt kèo (bước 5) ----------
// Chấp nhận 1 đội:
//   - kèo → "da-chot", ghi doiNhan (uid đội được chọn), doiNhanTen, chotLuc
//   - yêu cầu được chọn → "chap-nhan"; các yêu cầu đang chờ khác → "tu-choi"
//   - tạo 2 document ketNoi/{A}_{B} và ketNoi/{B}_{A}: đây là "giấy phép"
//     để hai đội đọc số điện thoại của nhau (xem firestore.rules)
// Tất cả nằm trong 1 transaction: hoặc xong hết, hoặc không có gì thay đổi.
export async function chapNhanYeuCau(keoId, chuKeoUid, doiDuocChonUid) {
  // Lấy danh sách yêu cầu trước (transaction chỉ đọc được từng document theo id)
  const dsYeuCau = await layYeuCauCuaKeo(keoId, chuKeoUid);
  const dangCho = dsYeuCau.filter((y) => y.trangThai === "cho");

  const keoRef = doc(db, "matches", keoId);
  await runTransaction(db, async (tx) => {
    const keoSnap = await tx.get(keoRef);
    const ycSnaps = await Promise.all(dangCho.map((y) => tx.get(doc(db, "requests", y.id))));
    const keo = keoSnap.data();
    if (!["dang-tim", "cho-xac-nhan"].includes(keo.trangThai)) throw { code: "kss/keo-da-dong" };

    const ycChon = ycSnaps.find((s) => s.exists() && s.data().doiGui === doiDuocChonUid);
    if (!ycChon || ycChon.data().trangThai !== "cho") throw { code: "kss/yc-khong-con" };

    tx.update(keoRef, {
      trangThai: "da-chot",
      doiNhan: doiDuocChonUid,
      doiNhanTen: ycChon.data().doiTen,
      chotLuc: serverTimestamp(),
      soYeuCauCho: 0,
    });
    for (const s of ycSnaps) {
      if (!s.exists() || s.data().trangThai !== "cho") continue;
      tx.update(s.ref, {
        trangThai: s.data().doiGui === doiDuocChonUid ? "chap-nhan" : "tu-choi",
        traLoiLuc: serverTimestamp(),
      });
    }
    tx.set(doc(db, "ketNoi", `${chuKeoUid}_${doiDuocChonUid}`), { keoId, a: chuKeoUid, b: doiDuocChonUid });
    tx.set(doc(db, "ketNoi", `${doiDuocChonUid}_${chuKeoUid}`), { keoId, a: doiDuocChonUid, b: chuKeoUid });
  });
}

// Từ chối 1 đội: yêu cầu → "tu-choi", bộ đếm giảm 1, trạng thái kèo tính lại
export async function tuChoiYeuCau(keoId, doiGuiUid) {
  const keoRef = doc(db, "matches", keoId);
  const ycRef = doc(db, "requests", `${keoId}_${doiGuiUid}`);
  await runTransaction(db, async (tx) => {
    const keoSnap = await tx.get(keoRef);
    const ycSnap = await tx.get(ycRef);
    const keo = keoSnap.data();
    if (!["dang-tim", "cho-xac-nhan"].includes(keo.trangThai)) throw { code: "kss/keo-da-dong" };
    if (!ycSnap.exists() || ycSnap.data().trangThai !== "cho") throw { code: "kss/yc-khong-con" };
    const conLai = Math.max(0, (keo.soYeuCauCho || 0) - 1);
    tx.update(ycRef, { trangThai: "tu-choi", traLoiLuc: serverTimestamp() });
    tx.update(keoRef, { soYeuCauCho: conLai, trangThai: conLai > 0 ? "cho-xac-nhan" : "dang-tim" });
  });
}

// ---------- Hoàn thành trận & đánh giá ----------
// Mỗi đội đánh giá đội kia đúng 1 lần cho mỗi trận:
//   danhGia/{idKèo}_{uidNgườiĐánhGiá}
// Bấm "Hoàn thành" sẽ (trong cùng 1 transaction):
//   - tạo document đánh giá
//   - đánh dấu kèo: trangThai = "da-da", chuKeoXong / doiNhanXong = true
export async function hoanThanhTran(keoId, uid, doiCuaToi, danhGia) {
  const keoRef = doc(db, "matches", keoId);
  const dgRef = doc(db, "danhGia", `${keoId}_${uid}`);
  await runTransaction(db, async (tx) => {
    const keoSnap = await tx.get(keoRef);
    const dgSnap = await tx.get(dgRef);
    const k = keoSnap.data();
    if (!["da-chot", "da-da"].includes(k.trangThai)) throw { code: "kss/chua-chot" };
    const laChu = k.doiDang === uid;
    if (!laChu && k.doiNhan !== uid) throw { code: "kss/khong-phai-doi" };
    if (dgSnap.exists() || (laChu ? k.chuKeoXong : k.doiNhanXong)) throw { code: "kss/da-danh-gia" };

    tx.set(dgRef, {
      keoId,
      tuDoi: uid,
      tuDoiTen: doiCuaToi.ten,
      choDoi: laChu ? k.doiNhan : k.doiDang,
      choDoiTen: laChu ? k.doiNhanTen : k.doiTen,
      soSao: danhGia.soSao,
      tags: danhGia.tags,
      nhanXet: danhGia.nhanXet,
      taoLuc: serverTimestamp(),
    });
    tx.update(keoRef, laChu
      ? { trangThai: "da-da", chuKeoXong: true }
      : { trangThai: "da-da", doiNhanXong: true });
  });
}

// Mọi đánh giá một đội đã NHẬN được (để tính điểm trung bình)
export async function layDanhGiaNhanDuoc(uid) {
  const q = query(collection(db, "danhGia"), where("choDoi", "==", uid));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Đánh giá mà đội "uid" đã viết cho 1 trận (null nếu chưa)
export async function layDanhGia(keoId, uid) {
  const snap = await getDoc(doc(db, "danhGia", `${keoId}_${uid}`));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function layDanhGiaMoiNhat(soLuong) {
  const q = query(collection(db, "danhGia"), orderBy("taoLuc", "desc"), limit(soLuong));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

export function xoaBinhLuan(danhGiaId) {
  return updateDoc(doc(db, "danhGia", danhGiaId), { nhanXet: "" });
}

export function guiBaoCao(bc, tenNguoiGui, anh) {
  const ref = doc(collection(db, "baoCao"));
  const lo = writeBatch(db);
  lo.set(ref, {
    tieuDe: bc.tieuDe,
    loai: bc.loai,
    moTa: bc.moTa,
    coAnh: !!anh,
    nguoiGui: auth.currentUser.uid,
    tenNguoiGui,
    emailNguoiGui: auth.currentUser.email || "",
    trangThai: "pending",
    phanHoi: "",
    taoLuc: serverTimestamp(),
  });
  if (anh) lo.set(doc(ref, "anh", "chupManHinh"), { duLieu: anh });
  return lo.commit();
}

export async function layBaoCaoCuaToi(uid) {
  const q = query(collection(db, "baoCao"), where("nguoiGui", "==", uid));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function layBaoCaoMoiNhat(soLuong) {
  const q = query(collection(db, "baoCao"), orderBy("taoLuc", "desc"), limit(soLuong));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function layAnhBaoCao(id) {
  const snap = await getDoc(doc(db, "baoCao", id, "anh", "chupManHinh"));
  return snap.exists() ? snap.data().duLieu : "";
}

export async function layGhiChuNoiBo(id) {
  const snap = await getDoc(doc(db, "baoCao", id, "noiBo", "ghiChu"));
  return snap.exists() ? snap.data().noiDung : "";
}

export function xuLyBaoCao(id, { trangThai, phanHoi, ghiChu }) {
  const lo = writeBatch(db);
  lo.update(doc(db, "baoCao", id), { trangThai, phanHoi, capNhatLuc: serverTimestamp() });
  lo.set(doc(db, "baoCao", id, "noiBo", "ghiChu"), {
    noiDung: ghiChu, capNhatBoi: auth.currentUser.uid, capNhatLuc: serverTimestamp(),
  });
  return lo.commit();
}

export async function layThongBaoTesting() {
  const snap = await getDoc(doc(db, "settings", "thongBao"));
  return snap.exists() ? snap.data() : null;
}

export function luuThongBaoTesting(noiDung, hien) {
  return setDoc(doc(db, "settings", "thongBao"), { noiDung, hien });
}

// ---------- Danh bạ sân bóng (collection "sanBong") ----------
// Ai cũng xem được; chỉ admin thêm / sửa / xoá (xem firestore.rules).
export async function laySanBong() {
  const snap = await getDocs(query(collection(db, "sanBong"), orderBy("ten"), limit(300)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// id = null → thêm sân mới; có id → sửa sân đó
export async function luuSan(id, san, uid) {
  const duLieu = {
    ten: san.ten, khuVuc: san.khuVuc, diaChi: san.diaChi,
    soDienThoai: san.soDienThoai, loaiSan: san.loaiSan, ghiChu: san.ghiChu,
    viDo: san.viDo ?? null, kinhDo: san.kinhDo ?? null, linkBanDo: san.linkBanDo || "",
    capNhatBoi: uid, capNhatLuc: serverTimestamp(),
  };
  if (id) await setDoc(doc(db, "sanBong", id), duLieu);
  else await addDoc(collection(db, "sanBong"), duLieu);
}

export function xoaSan(id) {
  return deleteDoc(doc(db, "sanBong", id));
}

// ---------- Cài đặt (Settings) ----------
// Lưu danh sách: khuVuc, loaiSan, trinhDo, nhanDanhGia
// Cấu trúc: settings/{loai} → { id, ten, ... }
export async function layCaiDat() {
  const snap = await getDoc(doc(db, "settings", "data"));
  if (!snap.exists()) return null;
  return snap.data();
}

export async function luuCaiDat(data) {
  await setDoc(doc(db, "settings", "data"), data, { merge: true });
}

// Thêm mục vào danh sách
export async function themDanhMuc(loai, item) {
  const data = await layCaiDat() || {};
  if (!data[loai]) data[loai] = [];
  data[loai].push({ id: item.id || Date.now().toString(), ten: item.ten });
  await luuCaiDat(data);
}

// Xóa mục khỏi danh sách
export async function xoaDanhMuc(loai, id) {
  const data = await layCaiDat() || {};
  if (data[loai]) {
    data[loai] = data[loai].filter((x) => x.id !== id);
  }
  await luuCaiDat(data);
}

// Sửa tên mục
export async function suaDanhMuc(loai, id, newTen) {
  const data = await layCaiDat() || {};
  if (data[loai]) {
    const item = data[loai].find((x) => x.id === id);
    if (item) item.ten = newTen;
  }
  await luuCaiDat(data);
}

// Đổi thứ tự mục
export async function doiThuTu(loai, id, indexMoi) {
  const data = await layCaiDat() || {};
  if (data[loai]) {
    const viTriCu = data[loai].findIndex((x) => x.id === id);
    if (viTriCu >= 0 && viTriCu !== indexMoi) {
      const item = data[loai].splice(viTriCu, 1)[0];
      data[loai].splice(indexMoi, 0, item);
    }
  }
  await luuCaiDat(data);
}

// ---------- Thành viên đội (teamRequests) ----------
// Yêu cầu gia nhập đội: { targetUid, requestUid, doiTen, trangThai, taoLuc, loiNhan }
// targetUid = uid đội trưởng, requestUid = uid người gửi yêu cầu

export async function guiYeuCauThanhVien(teamId, requestUid, loiNhan) {
  const reqRef = doc(db, "teamRequests", `${teamId}_${requestUid}`);
  await setDoc(reqRef, {
    targetUid: teamId,
    requestUid,
    trangThai: "cho",
    loiNhan: loiNhan || "",
    taoLuc: serverTimestamp(),
  });
}

export async function rutYeuCauThanhVien(teamId, requestUid) {
  await deleteDoc(doc(db, "teamRequests", `${teamId}_${requestUid}`));
}

export async function layYeuCauThanhVienCuaToi(teamId, requestUid) {
  const snap = await getDoc(doc(db, "teamRequests", `${teamId}_${requestUid}`));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function layYeuCauDoi(teamId) {
  const q = query(collection(db, "teamRequests"), where("targetUid", "==", teamId), where("trangThai", "==", "cho"));
  return (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function chapNhanThanhVien(teamId, requestUid) {
  const teamRef = doc(db, "teams", teamId);
  const reqRef = doc(db, "teamRequests", `${teamId}_${requestUid}`);
  await runTransaction(db, async (tx) => {
    const teamSnap = await tx.get(teamRef);
    const reqSnap = await tx.get(reqRef);
    if (!teamSnap.exists() || !reqSnap.exists()) throw { code: "kss/khong-co-du-lieu" };
    const team = teamSnap.data();
    const members = team.members || [];
    if (!members.some((m) => m.uid === requestUid)) {
      // Đọc tên hiển thị từ đội của người yêu cầu
      const doiSnap = await tx.get(doc(db, "teams", requestUid));
      const doiTen = doiSnap.exists() ? doiSnap.data().ten : "Thành viên";
      members.push({ uid: requestUid, tenHienThi: doiTen, lucVao: Timestamp.now() });
      tx.update(teamRef, { members });
    }
    tx.update(reqRef, { trangThai: "chap-nhan" });
  });
}

export async function tuChoiThanhVien(teamId, requestUid) {
  await updateDoc(doc(db, "teamRequests", `${teamId}_${requestUid}`), { trangThai: "tu-choi" });
}

export async function xoaThanhVien(teamId, uid) {
  const teamRef = doc(db, "teams", teamId);
  const reqRef = doc(db, "teamRequests", `${teamId}_${uid}`);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(teamRef);
    if (!snap.exists()) return;
    const reqSnap = await tx.get(reqRef);
    const members = (snap.data().members || []).filter((m) => m.uid !== uid);
    tx.update(teamRef, { members });
    // Đánh dấu yêu cầu gia nhập là đã rời đội (để Firestore hết chấp nhận quyền thành viên)
    if (reqSnap.exists()) tx.update(reqRef, { trangThai: "da-roi" });
  });
}

export async function doiTenThanhVien(teamId, uid, tenMoi) {
  const teamRef = doc(db, "teams", teamId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(teamRef);
    if (!snap.exists()) return;
    const members = snap.data().members || [];
    const m = members.find((x) => x.uid === uid);
    if (m) m.tenHienThi = tenMoi;
    tx.update(teamRef, { members });
  });
}

// Lấy danh sách đội mình là thành viên (không phải đội trưởng)
export async function layDoiDaThamGia(uid) {
  // Tìm trong teams: members chứa uid
  const snap = await getDocs(collection(db, "teams"));
  const keQua = [];
  for (const d of snap.docs) {
    const data = d.data();
    const members = data.members || [];
    if (d.id !== uid && members.some((m) => m.uid === uid)) {
      keQua.push({ id: d.id, ...data });
    }
  }
  return keQua;
}

// Mọi đội bóng (cho trang Tìm đội bóng). Cần đăng nhập (rules: teams chỉ đọc khi đã đăng nhập).
export async function layDanhSachDoi() {
  const snap = await getDocs(query(collection(db, "teams"), limit(200)));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Mọi yêu cầu gia nhập đội tôi đã gửi (để biết đội nào đang chờ duyệt)
export async function layYeuCauThanhVienDaGui(uid) {
  const q = query(collection(db, "teamRequests"), where("requestUid", "==", uid));
  const ds = (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
  const theoTeam = {};
  ds.forEach((y) => (theoTeam[y.targetUid] = y));
  return theoTeam;
}

// Kiểm tra xem tài khoản đã gửi yêu cầu vào đội nào chưa
export async function xemYeuCauVaoDoi(uid, teamId) {
  const snap = await getDoc(doc(db, "teamRequests", `${teamId}_${uid}`));
  if (!snap.exists()) return null;
  const d = snap.data();
  const trangThaiMap = {
    cho: "đang chờ",
    "chap-nhan": "đã chấp nhận",
    "tu-choi": "bị từ chối",
  };
  return {
    trangThai: trangThaiMap[d.trangThai] || d.trangThai,
    loiNhan: d.loiNhan || "",
  };
}
