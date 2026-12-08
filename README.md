# STUDYPEDIA AI Commerce — Starter v2

## Alur
1. Pembeli memilih layanan, format output, dan menulis brief.
2. `create-order` menyimpan pesanan dan membuat invoice QiosPay.
3. `qiospay-webhook` memverifikasi signature + nominal, mengubah status menjadi paid, lalu memasukkan job ke queue.
4. `process-job` mengambil job, meminta AI menyusun konten, membuat file PPTX/DOCX/PDF/XLSX, menyimpan file privat di Supabase Storage, lalu mengirim link melalui Resend dan WhatsApp Cloud API.
5. Admin memantau dan dapat melihat status.

## Setup
1. Buat project Supabase.
2. Jalankan `supabase-schema.sql` di SQL Editor project yang benar.
3. Isi seluruh environment variables di Netlify berdasarkan `.env.example`.
4. Pastikan domain pengirim email sudah diverifikasi di Resend.
5. Setup WhatsApp Cloud API di Meta: token permanen, Phone Number ID, template/permission yang sesuai. Pesan di luar customer service window mungkin wajib memakai template yang telah disetujui.
6. Cocokkan format signature dan payload webhook QiosPay dengan dokumentasi/dashboard merchant. Kode ini memakai header `x-qiospay-signature` format `t=...,v1=...`; jika format aktual berbeda, sesuaikan sebelum live.
7. Deploy ke Netlify.

## Worker job
Netlify Functions tidak menjalankan worker latar belakang terus-menerus. Panggil `POST /api/process-job` secara terjadwal (misalnya setiap menit) menggunakan scheduler eksternal yang mendukung header `x-job-secret`; set `JOB_SECRET`. Untuk produksi ramai, pindahkan queue ke worker/queue persisten. Jangan mengandalkan webhook untuk membuat file dalam request yang sama.

## Environment variables wajib
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STORE_PUBLIC_URL`, `OPENAI_API_KEY`, `QIOSPAY_API_KEY`, `QIOSPAY_WEBHOOK_SECRET`, `RESEND_API_KEY`, `STORE_FROM_EMAIL`, `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `ADMIN_API_TOKEN`, `JOB_SECRET`.

## Batasan rilis ini — jangan aktifkan layanan yang belum disiapkan
- Rilis ini menghasilkan PPTX, DOCX, PDF, dan XLSX.
- `image` dan `bundle` masih ditolak oleh generator; layanan tersebut belum boleh dijual/diaktifkan sampai modul gambar dan bundling ditambahkan.
- Pembuatan konten AI bukan jaminan bebas kesalahan. Tambahkan pemeriksaan kualitas/review dan kebijakan revisi sebelum menerima pesanan komersial.
- Email/WhatsApp memerlukan konfigurasi akun dan persetujuan pelanggan. Kegagalan salah satu kanal dicatat, tidak boleh mengubah status file selesai menjadi gagal.
- Verifikasi webhook harus diuji dengan payload asli QiosPay sandbox sebelum transaksi live.
- Tambahkan scheduler untuk menjalankan queue; jika tidak ada scheduler, pesanan paid akan tetap queued.
