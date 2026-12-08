impor { randomUUID } dari 'node:crypto';
impor { json, db, env, cors } dari './_lib.mjs';

const ALLOWED_TYPES = new Set(['pptx', 'docx', 'pdf', 'xlsx', 'image', 'bundle']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

fungsi clean(value) {
  kembalikan String(nilai ?? '').trim();
}

fungsi safeError(error) {
  kembalikan {
    nama: error?.nama,
    pesan: error?.pesan || String(error),
    kode: error?.code,
    detail: error?.detail,
    petunjuk: error?.petunjuk,
  };
}

ekspor fungsi asinkron handler(event) {
  const preflight = cors(event);
  jika (pra-penerbangan) kembali pra-penerbangan;

  jika (event.httpMethod !== 'POST') {
    return json(405, { error: 'Metode tidak diizinkan' });
  }

  biarkan orderId = null;

  coba {
    let payload;
    coba {
      payload = JSON.parse(event.body || '{}');
    } catch {
      return json(400, { error: 'Format data pesanan tidak valid.' });
    }

    const name = clean(payload.name);
    const email = clean(payload.email).toLowerCase();
    const phone = clean(payload.phone);
    const title = clean(payload.title);
    const deskripsi = bersih(payload.deskripsi);
    const serviceSlug = clean(payload.service_slug).toLowerCase();
    const outputType = clean(payload.kind).toLowerCase();

    jika (
      !nama ||
      !EMAIL_RE.test(email) ||
      telepon.ganti(/\D/g, '').panjang < 9 ||
      !judul ||
      deskripsi.panjang < 30 ||
      deskripsi.panjang > 6000 ||
      !ALLOWED_TYPES.has(outputType) ||
      !serviceSlug
    ) {
      return json(400, {
        error: 'Lengkapi nama, email, WhatsApp, jenis file, judul, dan deskripsi (30–6000 karakter).',
      });
    }

    // Periksa konfigurasi yang diperlukan sebelum melakukan query ke Supabase.
    const supabaseUrl = env('SUPABASE_URL');
    env('SUPABASE_SERVICE_ROLE_KEY');
    const storeUrl = env('STORE_PUBLIC_URL').replace(/\/$/, '');
    const qiospayApiKey = env('QIOSPAY_API_KEY');

    layanan let;
    coba {
      const result = await db()
        .from('services')
        .select('id,slug,name,price,is_active,output_type')
        .eq('slug', serviceSlug)
        .eq('is_active', true)
        .maybeSingle();

      jika (result.error) {
        console.error('Pencarian layanan pembuatan pesanan gagal', {
          slug: serviceSlug,
          supabaseHost: new URL(supabaseUrl).host,
          ...safeError(result.error),
        });
        return json(503, {
          error: 'Database belum dapat memeriksa layanan. Silakan coba lagi atau hubungi admin.',
        });
      }
      layanan = hasil.data;
    } tangkap (kesalahan) {
      console.error('Koneksi Supabase gagal untuk membuat pesanan', {
        slug: serviceSlug,
        supabaseHost: (() => { try { return new URL(supabaseUrl).host; } catch { return 'invalid-url'; } })(),
        ...safeError(error),
      });
      return json(503, {
        error: 'Database Koneksi gagal. Periksa konfigurasi Supabase di Netlify.',
      });
    }

    jika (!layanan) {
      console.warn('layanan pembuatan pesanan tidak ditemukan atau tidak aktif', { slug: serviceSlug });
      return json(404, { error: 'Layanan tidak ditemukan atau sedang nonaktif.' });
    }

    jika (service.output_type && service.output_type !== outputType) {
      console.warning('tipe output pesanan dibuat tidak cocok', {
        slug: serviceSlug,
        Diharapkan: service.output_type,
        diterima: outputType,
      });
      return json(400, { error: 'Jenis file tidak sesuai dengan layanan yang dipilih.' });
    }

    const amount = Number(service.price);
    jika (!Number.isSafeInteger(amount) || amount < 1000) {
      console.error('create-order invalid service price', { slug: serviceSlug, price: service.price });
      return json(500, { error: 'Harga layanan belum dikonfigurasi dengan benar.' });
    }

    orderId = `SP-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;

    const { error: insertError } = await db().from('orders').insert({
      order_id: orderId,
      customer_name: nama,
      customer_email: email,
      customer_phone: telepon,
      service_id: service.id,
      service_name: service.name,
      output_type: outputType,
      judul,
      deskripsi,
      jumlah,
      status: 'tertunda',
    });

    jika (insertError) {
      console.error('create-order order insert failed', { orderId, ...safeError(insertError) });
      return json(500, { error: 'Data pesanan gagal disimpan. Silakan coba lagi.' });
    }

    let qiospayResponse;
    coba {
      qiospayResponse = await fetch('https://my.qiospay.com/v1/invoices', {
        metode: 'POST',
        header: {
          'x-api-key': qiospayApiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order_id: orderId,
          jumlah,
          keterangan: `STUDYPEDIA ${orderId}`,
          callback_url: `${storeUrl}/api/qiospay-webhook`,
          redirect_url: `${storeUrl}/order.html?order_id=${encodeURIComponent(orderId)}`,
        }),
      });
    } tangkap (kesalahan) {
      console.error('Kesalahan jaringan QiosPay saat membuat pesanan', { orderId, ...safeError(error) });
      return json(502, { error: 'Tidak dapat menghubungi QiosPay. Silakan coba lagi.' });
    }

    const rawResponse = await qiospayResponse.text();
    biarkan responseData = {};
    coba {
      responseData = rawResponse ? JSON.parse(rawResponse) : {};
    } catch {
      console.error('create-order QiosPay mengembalikan JSON yang tidak valid', {
        orderId,
        status: qiospayResponse.status,
        respons: rawResponse.slice(0, 500),
      });
      return json(502, { error: 'Respon pembayaran tidak valid dari QiosPay.' });
    }

    jika (!qiospayResponse.ok) {
      console.error('Kesalahan API create-order QiosPay', {
        orderId,
        status: qiospayResponse.status,
        respons: rawResponse.slice(0, 500),
      });
      return json(502, { error: 'QiosPay menolak pembuatan invoice. Periksa konfigurasi akun pembayaran.' });
    }

    const invoice = responseData.data || responseData;
    jika (!invoice.pay_url || !invoice.id) {
      console.error('respons create-order QiosPay tidak memiliki kolom faktur', {
        orderId,
        responseKeys: Object.keys(invoice || {}),
      });
      return json(502, { error: 'Invoice QiosPay belum memiliki tautan pembayaran.' });
    }

    const { error: updateError } = await db()
      .from('orders')
      .update({
        qiospay_invoice_id: String(invoice.id),
        payment_url: invoice.pay_url,
        Waktu_kedaluwarsa_pembayaran: invoice.expires_at || null,
      })
      .eq('order_id', orderId);

    jika (updateError) {
      console.error('create-order gagal menyimpan detail faktur', {
        orderId,
        invoiceId: String(invoice.id),
        ...safeError(updateError),
      });
      return json(500, { error: 'Faktur telah terbentuk, tetapi data pembayaran gagal disimpan. Hubungi admin sebelum mencoba lagi.' });
    }

    console.info('pembuatan pesanan berhasil', { orderId, slug: serviceSlug, amount });
    return json(201, {
      order_id: orderId,
      jumlah,
      payment_url: invoice.pay_url,
      status: 'tertunda',
    });
  } tangkap (kesalahan) {
    console.error('create-order unexpected error', {
      orderId,
      ...safeError(error),
    });
    return json(500, { error: 'Pesanan belum dapat dibuat. Periksa fungsi log atau hubungi admin.' });
  }
        }
