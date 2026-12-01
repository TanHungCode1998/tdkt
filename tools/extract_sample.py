#!/usr/bin/env python3
"""Tách dữ liệu và tệp đính kèm từ file mẫu hdtdkt.tanhung.html.

File mẫu là một Claude Artifact đã tải về: dữ liệu nằm trong window.__DATA,
window.__CFG, ảnh trong window.__MAP, PDF trong <script id="pdfdata">.

Cách dùng:
    python3 -I tools/extract_sample.py <duong-dan-file-mau.html> [thu-muc-ra]

Kết quả (mặc định ra ./data):
    data/seed/<bang>.csv      một file CSV cho mỗi bảng (qd, sk, vb, ck, tt, bm)
    data/seed/cfg.json        nội dung hướng dẫn (quytrinh, cumkhoi)
    data/seed/seed.json       toàn bộ dữ liệu ở dạng JSON
    data/files/pdf/<id>.pdf   PDF đính kèm, đặt tên theo id bản ghi
    data/files/img/<id>.<ext> ảnh minh họa, đặt tên theo id bản ghi

Trong CSV, cột fileId/anhId được thay bằng tên tệp (vd "p2062-2026.pdf").
Script nạp dữ liệu Apps Script (apps-script/Setup.gs) sẽ đổi tên tệp này
thành ID tệp trên Google Drive sau khi tệp được tải lên.
"""
import base64
import csv
import json
import re
import sys
from pathlib import Path

# Thứ tự cột chuẩn của từng bảng. Phải khớp với SCHEMA trong apps-script/Schema.gs.
COLUMNS = {
    "qd": ["id", "cap", "so", "ngay", "nam", "coQuan", "hinhThuc", "trichYeu", "link", "fileId"],
    "sk": ["id", "so", "ngay", "coQuan", "trichYeu", "danhSach", "link", "fileId"],
    "vb": ["id", "loai", "so", "ngay", "coQuan", "trichYeu", "hieuLuc", "tinhTrang", "ghiChu", "link", "fileId", "thuTu"],
    "ck": ["id", "loai", "so", "ngay", "coQuan", "trichYeu", "link", "fileId"],
    "tt": ["id", "loai", "tieuDe", "nguon", "ngay", "noiBat", "tomTat", "link", "anhId", "fileId"],
    "bm": ["id", "ten", "nhom", "canCu", "ghiChu", "link", "fileId", "thuTu"],
}

DATAURI = re.compile(r"^data:([a-z]+/[a-z0-9.+-]+);base64,(.*)$", re.S)
EXT = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg", "image/gif": "gif"}


def grab_json(src: str, marker: str):
    i = src.find(marker)
    if i < 0:
        raise SystemExit(f"Không tìm thấy {marker!r} trong file mẫu")
    return json.JSONDecoder().raw_decode(src[i + len(marker):])[0]


def main():
    if len(sys.argv) < 2:
        raise SystemExit(__doc__)
    src = Path(sys.argv[1]).read_text(encoding="utf-8")
    out = Path(sys.argv[2] if len(sys.argv) > 2 else "data")
    seed_dir, pdf_dir, img_dir = out / "seed", out / "files" / "pdf", out / "files" / "img"
    for d in (seed_dir, pdf_dir, img_dir):
        d.mkdir(parents=True, exist_ok=True)

    data = grab_json(src, "window.__DATA=")
    cfg = grab_json(src, "window.__CFG=")
    images = grab_json(src, "window.__MAP=")
    m = re.search(r'<script type="application/json" id="pdfdata">', src)
    pdfs = json.JSONDecoder().raw_decode(src[m.end():])[0] if m else {}

    seed = {}
    n_pdf = n_img = 0
    for table, cols in COLUMNS.items():
        rows = []
        for rec in data.get(table, []):
            row = {c: rec.get(c, "") for c in cols}
            for key in ("fileId", "anhId"):
                ref = rec.get(key) or ""
                if not ref:
                    continue
                if ref in pdfs:
                    name = f"{rec['id']}.pdf" if key == "fileId" else f"{rec['id']}-anh.pdf"
                    (pdf_dir / name).write_bytes(base64.b64decode(pdfs[ref]))
                    n_pdf += 1
                    row[key] = name
                elif images.get(ref):
                    mm = DATAURI.match(images[ref])
                    if not mm:
                        row[key] = ""
                        continue
                    name = f"{rec['id']}.{EXT.get(mm.group(1), 'bin')}"
                    (img_dir / name).write_bytes(base64.b64decode(mm.group(2)))
                    n_img += 1
                    row[key] = name
                else:
                    row[key] = ""  # tệp không có trong bản tải về
            rows.append(row)
        seed[table] = rows
        with (seed_dir / f"{table}.csv").open("w", encoding="utf-8", newline="") as f:
            w = csv.DictWriter(f, fieldnames=cols)
            w.writeheader()
            w.writerows(rows)

    # Logo và banner dùng cho giao diện React (giai đoạn 4).
    brand_dir = out / "files" / "brand"
    brand_dir.mkdir(parents=True, exist_ok=True)
    for name, pat in (("logo", r'<img class="logo" src="(data:[^"]+)"'),
                      ("banner", r'<div class="banner"><img src="(data:[^"]+)"')):
        bm = re.search(pat, src)
        mm = DATAURI.match(bm.group(1)) if bm else None
        if mm:
            (brand_dir / f"{name}.{EXT.get(mm.group(1), 'bin')}").write_bytes(base64.b64decode(mm.group(2)))

    (seed_dir / "cfg.json").write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    (seed_dir / "seed.json").write_text(json.dumps({**seed, "cfg": cfg}, ensure_ascii=False, indent=2), encoding="utf-8")

    print("Số bản ghi:", {k: len(v) for k, v in seed.items()})
    print(f"PDF: {n_pdf}, ảnh: {n_img}, ra thư mục: {out}")


if __name__ == "__main__":
    main()
