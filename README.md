# Công Cụ Gợi Ý Nối Từ Tiếng Trung (Chinese Word Chain Suggester)

Ứng dụng web chạy trên trình duyệt (hoặc localhost) giúp hỗ trợ tìm kiếm và gợi ý nối từ tiếng Trung thông minh chuẩn hóa theo cả hai hệ thống: **Hán tự giản thể** và **Pinyin chuẩn âm tiết cuối**.

## 🚀 Hướng dẫn cài đặt và khởi chạy

Để cài đặt và khởi chạy ứng dụng trên máy tính cá nhân của bạn, hãy làm theo các bước đơn giản sau:

### 1. Cài đặt các thư viện phụ thuộc (Dependencies)
Mở cửa sổ terminal tại thư mục gốc của dự án này và chạy lệnh:
```bash
npm install
```

### 2. Khởi chạy máy chủ phát triển (Development Server)
Chạy lệnh bên dưới để mở giao diện web trực quan:
```bash
npm run dev
```
Mặc định ứng dụng sẽ khởi chạy tại cổng kết nối được hiển thị trong terminal (thông thường là `http://localhost:3000`).

---

## 📁 Vị trí đặt File dữ liệu gốc

File dữ liệu chuẩn của bạn cần được đặt đúng tại liên kết sau:
```text
public/data/cedict_web_clean_vi.json
```

### Định dạng dữ liệu mẫu được hỗ trợ:
Hệ thống được thiết kế **mềm dẻo và linh hoạt**, tự động nhận diện các biến số khác nhau của tiêu đề cột. Bạn có thể sử dụng bất kỳ cặp khóa nào sau đây:

**Dạng 1 (Tiếng Việt gốc kèm Hanzi/Pinyin):**
```json
[
  {
    "Tiếng Hán": "生活",
    "Pinyin chuẩn": "shēng huó",
    "Tiếng Việt": "cuộc sống"
  }
]
```

**Dạng 2 (Dữ liệu giản lược tiếng Anh/Việt thường dùng):**
```json
[
  {
    "hanzi": "生活",
    "pinyin": "shēng huó",
    "meaningVi": "cuộc sống"
  }
]
```

*Nếu bạn muốn thay đổi toàn bộ từ điển mới, chỉ cần ghi đè hoặc thay thế nội dung file JSON tương ứng tại thư mục `public/data/cedict_web_clean_vi.json` này.*

---

## 🛠️ Tính năng chính và Cơ chế hoạt động

1. **Bộ lọc làm sạch tự động (Data Cleaning & Deduplication):**
   - Loại bỏ các từ chứa ký tự Latin hoặc chữ số.
   - Ưu tiên chọn lọc từ có độ dài từ 2 đến 4 từ.
   - Loại bỏ các từ chưa được dịch nghĩa (như 'chưa dịch' hoặc rỗng).
   - Khử trùng lặp chữ Hán: nếu trùng, hệ thống giữ lại dòng có nghĩa tiếng Việt dài và đầy đủ nhất.

2. **Lập chỉ mục hiệu năng cao (O(1) Memory Indexing):**
   - Lập tức chia tách và tra cứu gốc từ, pinyin theo hashmap ngay sau khi tải trang giúp việc đưa ra gợi ý diễn ra trong vài mili-giây, kể cả với dữ liệu cực khủng (100,000+ từ).

3. **Chế độ Hán tự:**
   - Nối từ tiếp theo dựa vào việc so khớp ký tự cuối cùng của từ trước.
   - Ví dụ: `学生` (sinh) &rarr; `生活` (hoạt) &rarr; `活动`...

4. **Chế độ Pinyin:**
   - Kết nối âm cuối của pinyin từ trước với âm đầu của pinyin từ sau (đã bóc tách thanh điệu, chữ hoa và khoảng trắng thừa).
   - Ví dụ: `xué shēng` (âm cuối là `sheng`) &rarr; `shēng huó` (âm đầu là `sheng`).

5. **Giao diện đa hành động:**
   - Hỗ trợ đổi gợi ý xoay vòng, nạp nhanh, hủy bước nối từ (`Undo`), làm trống hoàn toàn bệ phóng, sao chép định dạng nhanh và tra cứu nhanh từ vựng tùy chọn.
