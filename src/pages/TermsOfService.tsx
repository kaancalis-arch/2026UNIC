import LegalDocumentLayout from '../components/LegalDocumentLayout';

const TermsOfService = () => (
  <LegalDocumentLayout
    title="Kullanım Koşulları"
    description="Bu koşullar, UNIC eğitim danışmanlığı platformuna erişiminizi ve platformu kullanımınızı düzenler."
  >
    <section>
      <h2>1. Koşulların kabulü</h2>
      <p>
        UNIC'e erişerek veya platformu kullanarak bu Kullanım Koşulları'nı kabul etmiş olursunuz.
        Koşulları kabul etmiyorsanız platformu kullanmamalısınız. Kurum adına kullanım hâlinde,
        kurumu bu koşullarla bağlama yetkinizin bulunduğunu beyan edersiniz.
      </p>
    </section>

    <section>
      <h2>2. Hizmetin amacı</h2>
      <p>
        UNIC; öğrenci profili, üniversite araştırması, başvuru, belge, vize ve danışmanlık süreçlerinin
        yönetilmesine yardımcı olan bir eğitim danışmanlığı platformudur. Platformdaki bilgi ve
        öneriler tek başına resmî kabul, vize veya hukuki danışmanlık garantisi oluşturmaz.
      </p>
    </section>

    <section>
      <h2>3. Hesaplar ve erişim güvenliği</h2>
      <ul>
        <li>Hesap bilgilerinizin doğru ve güncel olmasını sağlamalısınız.</li>
        <li>Parolanızı ve oturum bilgilerinizi gizli tutmak sizin sorumluluğunuzdadır.</li>
        <li>Yetkisiz erişim şüphesini gecikmeden sistem yöneticinize bildirmelisiniz.</li>
        <li>Başkasının hesabını veya size tanımlanmamış bir rolü kullanamazsınız.</li>
      </ul>
    </section>

    <section>
      <h2>4. Kabul edilebilir kullanım</h2>
      <p>Platformu kullanırken şunları yapamazsınız:</p>
      <ul>
        <li>Hukuka aykırı, yanıltıcı, zararlı veya başkalarının haklarını ihlal eden içerik yüklemek,</li>
        <li>Yetkisiz öğrenci, kullanıcı, belge veya sistem verisine erişmeye çalışmak,</li>
        <li>Güvenlik önlemlerini aşmak, hizmeti bozmak ya da otomatik yollarla kötüye kullanmak,</li>
        <li>Zararlı yazılım, kişisel verileri gereksiz biçimde içeren dosya veya izinsiz içerik paylaşmak.</li>
      </ul>
    </section>

    <section>
      <h2>5. Kullanıcı içerikleri ve belgeler</h2>
      <p>
        Yüklediğiniz içeriklerin doğruluğundan, hukuka uygunluğundan ve gerekli izinlere sahip
        olduğunuzdan siz sorumlusunuz. İçerikleriniz üzerindeki haklarınız korunur; UNIC'e yalnız
        hizmeti sunmak, güvenli biçimde saklamak ve sizin talimatlarınız doğrultusunda işlemek için
        gerekli sınırlı izin verirsiniz.
      </p>
    </section>

    <section>
      <h2>6. Üçüncü taraf hizmetleri</h2>
      <p>
        Platform; Google Drive, Supabase, Vercel veya diğer teknik hizmetlerle bağlantılı çalışabilir.
        Bu hizmetlerin kullanımı kendi koşul ve politikalarına da tabi olabilir. Üçüncü taraf
        hizmetlerinde meydana gelen kesinti veya değişiklikler bazı platform özelliklerini etkileyebilir.
      </p>
    </section>

    <section>
      <h2>7. Hizmet değişiklikleri ve erişimin sonlandırılması</h2>
      <p>
        Güvenlik, bakım, mevzuat veya hizmet geliştirme gerekçeleriyle platformun bir bölümü
        değiştirilebilir ya da geçici olarak durdurulabilir. Bu koşulların veya erişim kurallarının
        ihlali hâlinde hesap erişimi sınırlandırılabilir veya sonlandırılabilir.
      </p>
    </section>

    <section>
      <h2>8. Sorumluluğun sınırı</h2>
      <p>
        Hizmetin güvenilir ve kesintisiz sunulması için makul çaba gösterilir; ancak platform
        “olduğu gibi” sağlanır. Üniversiteler, konsolosluklar ve diğer kurumlar tarafından verilen
        kararlar UNIC'in kontrolü dışındadır. Emredici mevzuatın izin verdiği ölçüde dolaylı kayıp
        veya üçüncü taraf kararlarından sorumluluk kabul edilmez.
      </p>
    </section>

    <section>
      <h2>9. İletişim ve değişiklikler</h2>
      <p>
        Sorularınız için <a href="mailto:unic.storage.01@gmail.com">unic.storage.01@gmail.com</a>
        adresinden iletişime geçebilirsiniz. Koşullar güncellendiğinde yeni sürüm ve güncelleme tarihi
        bu sayfada yayımlanır. Güncellemeden sonra platformu kullanmaya devam etmeniz yeni koşulları
        kabul ettiğiniz anlamına gelir.
      </p>
    </section>
  </LegalDocumentLayout>
);

export default TermsOfService;
