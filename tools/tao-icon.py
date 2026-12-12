# Tạo icon PNG cho PWA Kèo Sân — không cần thư viện ngoài (zlib + struct).
# Icon: nền xanh đậm #0c3323, vòng tròn sân + vạch giữa + vòng tròn giữa (theo logo-mark).
import math, struct, zlib, sys, os

BG = (12, 51, 35)        # #0c3323 — màu chủ đạo của web
FG = (255, 255, 255)     # nét trắng

def ve(size):
    # Cảnh trắng trong suốt quanh glyph để icon "maskable" an toàn
    px = [[BG for _ in range(size)] for _ in range(size)]
    cx = cy = size / 2
    r_vong = size * 0.38          # vòng tròn sân (ngoài cùng)
    r_giua = size * 0.135         # vòng tròn trung tâm
    day = max(2, round(size * 0.045))  # độ dày nét
    for y in range(size):
        for x in range(size):
            d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
            # Vòng tròn sân: dày nét
            if abs(d - r_vong) <= day / 2:
                px[y][x] = FG
            # Vạch giữa dọc: chỉ vẽ bên trong vòng (theo logo)
            elif abs(x + 0.5 - cx) <= day / 2 and d <= r_vong - day:
                px[y][x] = FG
            # Đĩa tròn trung tâm (đặc, như logo)
            elif d <= r_giua:
                px[y][x] = FG
    return px

def ghi_png(du_lieu_px, size, duong_dan):
    du_lieu = b"".join(
        b"\x00" + b"".join(bytes(p) for p in hang) for hang in du_lieu_px
    )
    def chunk(loai, du):
        c = loai + du
        return struct.pack(">I", len(du)) + c + struct.pack(">I", zlib.crc32(c))
    with open(duong_dan, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(du_lieu, 9)))
        f.write(chunk(b"IEND", b""))

if __name__ == "__main__":
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    for s in (192, 512):
        ghi_png(ve(s), s, os.path.join(out, f"icon-{s}.png"))
        print("Da tao", os.path.join(out, f"icon-{s}.png"))
