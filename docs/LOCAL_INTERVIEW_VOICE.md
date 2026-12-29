# Yerel Türkçe görüşme ile analiz doldurma

## Windows'ta çalıştırma

1. Proje ana dizininde `npm install` çalıştırın.
2. `start-server.bat` dosyasını açın veya terminalde `npm run dev` çalıştırın.
3. Tarayıcıdan `http://localhost:5000` adresine gidin.

## Kısa kullanım

1. Bir öğrenci açıp **Öğrenci Analizi** penceresine girin.
2. **Görüşme ile doldur** sekmesini seçin.
3. İlk kullanımda **Modeli indir ve hazırla** düğmesine basın. Sabitlenen Whisper Tiny q8 model dosyaları ve yerel WASM çalışma zamanı toplamda yaklaşık 65–75 MB ağ aktarımı oluşturabilir. Model tarayıcı önbelleğinde tutulur.
4. Katılımcı bilgilendirme kutusunu işaretleyin. Öğrenci yanıtı ve danışman notu için ayrı ayrı **Sesle yaz** düğmesini kullanın. Her kayıt en fazla 25 saniyedir; yeni kayıt mevcut metne eklenir.
5. Öğrenci yanıtını kontrol edip **Forma aktar** ile yalnızca seçili alanı güncelleyin.
6. Danışman notunu öğrenciye hitap eden metne dönüştürün, gerekiyorsa düzenleyin ve **Rapora ekle** ile onaylayın. **Özel not** rapora/PDF'e eklenmez.
7. Kalıcı kayıt için mevcut **Analizi Kaydet** düğmesini kullanın.

Ses tarayıcıdan sunucuya gönderilmez ve kalıcı olarak saklanmaz. Mikrofon/model kullanılamazsa elle giriş çalışmaya devam eder. Model `onnx-community/whisper-tiny` deposunun `ff4177021cc41f7db950912b73ea4fdf7d01d8e7` revizyonuna ve q8 ağırlıklarına sabitlenmiştir.
