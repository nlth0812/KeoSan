// =============================================================
//  data.js — CÁC DANH SÁCH LỰA CHỌN của Kèo Sân
//  Muốn thêm khu vực, đổi tên trình độ... thì sửa ở file này.
//  Lưu ý: nếu đổi "id" của trình độ / loại sân, phải sửa cả firestore.rules.
// =============================================================

// Hàm nhỏ: tạo ngày "cách hôm nay n ngày" dạng YYYY-MM-DD (theo giờ máy người xem)
function ngaySau(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// ---------- Danh sách lựa chọn (dùng cho bộ lọc và form) ----------
// Khu vực ở Cần Thơ (theo tên quận / huyện quen gọi khi hẹn đá).
// Muốn thêm khu vực thì thêm tên vào danh sách này.
const KHU_VUC = [
  "Ninh Kiều", "Bình Thủy", "Cái Răng", "Ô Môn", "Thốt Nốt",
  "Phong Điền", "Cờ Đỏ", "Thới Lai", "Vĩnh Thạnh",
];

const LOAI_SAN = [
  { id: "5", ten: "Sân 5" },
  { id: "7", ten: "Sân 7" },
  { id: "11", ten: "Sân 11" },
];

const TRINH_DO = [
  { id: "moi", ten: "Mới chơi" },
  { id: "trung-binh", ten: "Trung bình" },
  { id: "kha", ten: "Khá" },
  { id: "manh", ten: "Mạnh" },
];

// Các trạng thái của một kèo. "mau" là tên lớp CSS để tô màu nhãn.
const TRANG_THAI = {
  "dang-tim":     { ten: "Đang tìm đối thủ",    mau: "st-open" },
  "cho-xac-nhan": { ten: "Đang chờ xác nhận",   mau: "st-pending" },
  "da-chot":      { ten: "Đã chốt",             mau: "st-confirmed" },
  "da-da":        { ten: "Đã đá",               mau: "st-done" },
  "da-huy":       { ten: "Đã hủy",              mau: "st-cancel" },
};

// Ghi chú: dữ liệu đội bóng và kèo giờ nằm trên Firestore
// (collection "teams" và "matches"), xem firebase.js.

// Nhãn đánh giá lối chơi đội bạn (sau trận).
// Lưu ý: nếu thêm/sửa "id", phải sửa cả danh sách trong firestore.rules.
const NHAN_DANH_GIA = [
  { id: "fair-play",     ten: "Fair-play",            tot: true },
  { id: "dung-gio",      ten: "Đúng giờ",             tot: true },
  { id: "vui-ve",        ten: "Vui vẻ, hoà đồng",     tot: true },
  { id: "ky-thuat",      ten: "Đá kỹ thuật",          tot: true },
  { id: "dung-trinh-do", ten: "Đúng trình độ đã đăng", tot: true },
  { id: "den-tre",       ten: "Đến trễ",              tot: false },
  { id: "tho-bao",       ten: "Chơi thô bạo",         tot: false },
  { id: "hay-cai",       ten: "Hay cãi, nóng tính",   tot: false },
  { id: "sai-trinh-do",  ten: "Không đúng trình độ",  tot: false },
];

const LOAI_BAO_CAO = [
  { id: "bug", ten: "Lỗi (Bug)" },
  { id: "ui-ux", ten: "Giao diện (UI/UX)" },
  { id: "performance", ten: "Chậm, giật (Performance)" },
  { id: "feature-request", ten: "Đề xuất tính năng (Feature Request)" },
  { id: "other", ten: "Khác (Other)" },
];

const TRANG_THAI_BAO_CAO = {
  "pending":     { ten: "Chờ xử lý (Pending)",      mau: "st-pending" },
  "in-progress": { ten: "Đang xử lý (In Progress)", mau: "st-confirmed" },
  "resolved":    { ten: "Đã xử lý (Resolved)",      mau: "st-open" },
};

const THONG_BAO_TESTING = "Ứng dụng hiện đang trong giai đoạn Testing và vẫn có thể tồn tại một số lỗi hoặc chức năng chưa hoàn thiện. Nếu gặp bất kỳ vấn đề nào trong quá trình sử dụng, vui lòng gửi phản hồi tại mục Hỗ trợ để chúng tôi kiểm tra và cải thiện. Cảm ơn bạn đã đồng hành!";
