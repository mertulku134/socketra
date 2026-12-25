# Socketra

Socketra, kendi sunucunda çalıştırabileceğin bir Socket.IO sunucusudur. Uygulaman Redis üzerinden yayın yapabilir, özel kanallara erişimi kendi API’nle yönetebilir ve bağlı istemcileri panelden izleyebilirsin.

[**Kurulum**](#kurulum) · [English](README.md) · [Sunucu yönetimi](OPERATIONS.md) · [ISC lisansı](LICENSE)

## Ekran görüntüleri

Bu görüntüler yerel bir kurulumda örnek verilerle alındı.

### Genel bakış

Projelerinin durumunu, açık bağlantı sayılarını, mesaj toplamlarını ve son mesaj zamanlarını tek ekranda karşılaştır.

![Socketra panelinde dört projenin durumu, açık bağlantıları ve mesaj sayıları](docs/screenshots/dashboard.jpg)

### Proje detayı

Bir projenin son 24 saatteki bağlantı trafiğini incele. Kanal aboneliklerini ve Redis olaylarını canlı izle.

![Sipariş Takibi projesinin 24 saatlik bağlantı grafiği ve canlı olay günlüğü](docs/screenshots/project-detail.jpg)

## Kurulum

Git, Docker ve `--wait` destekleyen Docker Compose v2 kurulu olmalı. Aşağıdaki seçeneklerden işletim sistemine uygun olanı kullan.

### Linux ve macOS

Kurulum betiği Docker kullanır. Sunucuya ayrıca Node.js kurman gerekmez. Son komuttaki e-posta adresini kendininkiyle değiştir.

```sh
git clone https://github.com/mertulku134/socketra.git
cd socketra
sh scripts/quick-setup.sh
docker compose exec app node scripts/account.js admin adin@example.org
```

### Windows

Docker Desktop’ı Linux konteynerleriyle başlat. Node.js 22+ kurduktan sonra PowerShell’de aşağıdaki komutları çalıştır.

```powershell
git clone https://github.com/mertulku134/socketra.git
cd socketra
node scripts/setup.js
docker compose up -d --build --wait
docker compose exec app node scripts/account.js admin adin@example.org
```

### İlk giriş ve doğrulama

Kurulum betiği rastgele parolaları ve imzalama anahtarını `.env` dosyasına yazar. Var olan dosyanın üzerine yazmaz. Veritabanı tabloları uygulama başlarken oluşturulur. Yönetici parolasını terminalde gördüğünde kaydet.

Proje klasöründe `docker compose ps` çalıştır. Üç servisin de durumu **healthy** olmalı. [Hazırlık kontrolü](http://localhost:3000/ready) sayfasında `{"ready":true}` yanıtını görmelisin. Sorun olursa `docker compose logs --tail=100 app mysql redis` komutuyla kayıtları inceleyebilirsin.

1. [Paneli aç](http://localhost:3000) ve giriş yap.
2. **Yeni proje** düğmesiyle bir proje oluştur.
3. **Kurulum** sekmesinden projenin bağlantı örneğini al. İstemci uygulamanda `npm install socket.io-client` çalıştır.
4. Tarayıcı uygulaman farklı bir adreste çalışıyorsa **Yönetim → CORS Ayarları** bölümüne tam adresini ekle. Örnek olarak `http://localhost:5173` kullanabilirsin.
5. **İzleme** sekmesinde mesajları ve bağlantıları takip et. Laravel, Node.js, React Native ve web örnekleri için `/docs` sayfasına git.

Herkese açık kayıt yoktur. Başka bir kullanıcı eklemek için `docker compose exec app node scripts/account.js member ekip@example.org` çalıştır.

## Kendi alan adında çalıştırma

İlk kurulumda `sh scripts/quick-setup.sh https://push.example.org` kullan. Mevcut bir kurulumda `.env` içindeki `APP_URL` değerini değiştir. Alan adını sunucuna yönlendir ve WebSocket destekleyen bir HTTPS ters proxy kur. [Örnek yapılandırma ve yedekleme](OPERATIONS.md) bölümüne bak.

Panel varsayılan olarak sadece sunucunun yerel adresine bağlanır. Alan adı kullanmadan denemek için kendi bilgisayarından `ssh -L 3000:127.0.0.1:3000 kullanici@sunucu` ile tünel açıp localhost adresini kullanabilirsin.

## Kanal erişimi

- `public-` ile başlayan kanallar herkese açıktır. Örnek token kimlik doğrulaması sağlamaz.
- Özel kanallar için `.env` içine `AUTH_ORIGINS=https://api.example.org` yaz ve `docker compose up -d --wait` çalıştır. Projenin **Ayarlar** sekmesine tam yetkilendirme adresini gir. Örnek olarak `https://api.example.org/socketra/auth` kullanabilirsin.
- İstemci kendi uygulamandan aldığı kullanıcı token’ıyla bağlanır. Abonelik isteği geldiğinde Socketra, API’ne kullanıcı token’ı, socket kimliği ve kanal adıyla POST isteği gönderir. API yalnızca izin verdiği istekler için HTTP 200 dönmeli.
- Projenin `app_key` anahtarını sadece güvendiğin sunucu kodunda kullan. Redis ve MySQL portlarını internete açma.

Bu sürüm tek uygulama süreciyle çalışır. Mesaj içeriklerini arşivlemez. Geçmiş mesajları kendi uygulamanda sakla.
