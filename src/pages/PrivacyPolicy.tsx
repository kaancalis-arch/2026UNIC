import LegalDocumentLayout from '../components/LegalDocumentLayout';

const PrivacyPolicy = () => (
  <LegalDocumentLayout
    title="Gizlilik Politikası"
    description="Bu politika, UNIC eğitim danışmanlığı platformunu kullanırken kişisel verilerin nasıl işlendiğini ve korunduğunu açıklar."
  >
    <section>
      <h2>1. Kapsam ve veri sorumlusu</h2>
      <p>
        Bu Gizlilik Politikası; UNIC web uygulaması, kullanıcı hesapları ve platform üzerinden sunulan
        öğrenci danışmanlığı hizmetleri için geçerlidir. Gizlilikle ilgili sorularınız için
        <a href="mailto:unic.storage.01@gmail.com"> unic.storage.01@gmail.com</a> adresinden bizimle iletişime geçebilirsiniz.
      </p>
    </section>

    <section>
      <h2>2. İşlenen bilgiler</h2>
      <p>Hizmetin sunulması için aşağıdaki bilgi kategorileri işlenebilir:</p>
      <ul>
        <li>Ad, soyad, e-posta adresi, kullanıcı rolü ve hesap doğrulama bilgileri,</li>
        <li>Öğrenci profili, eğitim geçmişi, başvuru, vize ve danışmanlık süreci bilgileri,</li>
        <li>Kullanıcının yüklediği belgeler, notlar, raporlar ve dosya bilgileri,</li>
        <li>Güvenlik, hata ayıklama ve denetim amacıyla tarih, işlem türü, IP adresi ve cihaz/tarayıcı bilgileri.</li>
      </ul>
      <p>Parolalar tarafımızca düz metin olarak görüntülenmez veya saklanmaz.</p>
    </section>

    <section>
      <h2>3. Verileri kullanma amaçlarımız</h2>
      <ul>
        <li>Hesap oluşturmak, kimlik doğrulamak ve rol tabanlı erişim sağlamak,</li>
        <li>Eğitim danışmanlığı, üniversite araştırması ve başvuru süreçlerini yürütmek,</li>
        <li>Belgeleri güvenli biçimde saklamak, görüntülemek, paylaşmak ve silmek,</li>
        <li>Hizmet güvenliğini, sürekliliğini ve kötüye kullanım önlemlerini sağlamak,</li>
        <li>Yasal yükümlülükleri yerine getirmek ve kullanıcı taleplerini yanıtlamak.</li>
      </ul>
    </section>

    <section>
      <h2>4. Google API verileri ve Google Drive</h2>
      <p>
        UNIC, yetkilendirilmiş Google Drive hesabına yalnız platform üzerinden yönetilen öğrenci
        belgelerini belirlenen klasörlerde oluşturmak, düzenlemek veya silmek amacıyla erişir.
        Google verileri reklam, kullanıcı profilleme veya genel amaçlı yapay zekâ modeli eğitimi için kullanılmaz.
      </p>
      <p>
        UNIC'in Google API'lerinden aldığı bilgileri kullanması ve başka uygulamalara aktarması,
        Sınırlı Kullanım gereklilikleri dahil olmak üzere
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">
          Google API Hizmetleri Kullanıcı Verileri Politikası
        </a>
        ile uyumludur.
      </p>
    </section>

    <section>
      <h2>5. Hizmet sağlayıcılar ve veri aktarımı</h2>
      <p>
        Veriler; barındırma, kimlik doğrulama, dosya saklama ve platform özelliklerinin çalıştırılması
        için Supabase, Google Drive, Vercel ve yalnız ilgili özelliğin kullanılması hâlinde yapay zekâ
        hizmet sağlayıcıları gibi teknik hizmet sağlayıcılar tarafından işlenebilir. Bu sağlayıcılara
        yalnız hizmetin gerektirdiği ölçüde veri aktarılır ve veriler satılmaz.
      </p>
    </section>

    <section>
      <h2>6. Saklama ve güvenlik</h2>
      <p>
        Bilgiler, hizmet ve yasal yükümlülükler için gerekli süre boyunca saklanır. Yetkilendirme,
        erişim kontrolleri, özel dosya alanları, işlem kayıtları ve aktarım şifrelemesi gibi makul
        teknik ve idari tedbirler uygulanır. İnternet üzerinden hiçbir aktarım yönteminin tamamen
        risksiz olmadığı unutulmamalıdır.
      </p>
    </section>

    <section>
      <h2>7. Haklarınız ve silme talepleri</h2>
      <p>
        Geçerli mevzuat kapsamında verilerinize erişme, düzeltme, silme, işlemeyi kısıtlama veya
        itiraz etme talebinde bulunabilirsiniz. Talebinizi hesabınızla ilişkili e-posta adresinden
        <a href="mailto:unic.storage.01@gmail.com"> unic.storage.01@gmail.com</a> adresine iletebilirsiniz.
        Kimliğinizi ve talep yetkinizi doğrulamamız gerekebilir.
      </p>
    </section>

    <section>
      <h2>8. Politika değişiklikleri</h2>
      <p>
        Bu politika hizmetteki veya mevzuattaki değişikliklere göre güncellenebilir. Güncel sürüm,
        bu sayfada yeni güncelleme tarihiyle yayımlanır.
      </p>
    </section>
  </LegalDocumentLayout>
);

export default PrivacyPolicy;
