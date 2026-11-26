# Elfi Tokatla

"Elfi Tokatla", kendini beğenmiş bir elfin yüzüne tokat attığın çok basit bir tarayıcı oyunudur. Telefonda ve bilgisayarda çalışır; kurulum veya derleme gerekmez, `index.html` dosyasını açmak yeterlidir.

**Nasıl oynanır:** Elfin yüzüne dokun ya da tıkla, tokatla! Kafası vuruş yönünün tersine savrulur. Art arda hızlı tokat atarsan sürpriz bir şey olur. Elf, ancak uzun süre aralıksız hızlı tokat atarsan bayılır; sonra sersem sersem ayağa kalkar. Ne kadar çok tokatlarsan, elf o kadar yeni laflar bulur.

Oyun hiçbir veri saklamaz: çerez (cookie) yok, localStorage yok, ağ isteği yok.

## GitHub Pages ile yayınlama

1. GitHub'da yeni bir **herkese açık (public)** depo oluştur, örneğin `elfi-tokatla`.
2. Dosyaları yükle. İki yol var:
   - **Web arayüzü:** Depo sayfasında **Add file → Upload files** ile `index.html`, `style.css`, `game.js` ve `README.md` dosyalarını sürükle-bırak yap ve **Commit changes** de. (GitHub web arayüzü `.nojekyll` gibi gizli dosyaları kabul etmez; bu oyun için gerekli de değil, atlayabilirsin.)
   - **Git komutları:**
     ```
     git init
     git add .
     git commit -m "İlk sürüm"
     git branch -M main
     git remote add origin https://github.com/KULLANICI_ADI/elfi-tokatla.git
     git push -u origin main
     ```
3. Depoda **Settings → Pages** bölümüne git. **Source:** "Deploy from a branch", **Branch:** `main`, klasör: `/ (root)` seç ve **Save**'e bas.
4. 1-2 dakika sonra oyun şu adreste yayında olur: `https://KULLANICI_ADI.github.io/elfi-tokatla/`

(`KULLANICI_ADI` yerine kendi GitHub kullanıcı adını yaz.)

## Notlar

Karakter tamamen özgündür; mevcut hiçbir oyundan alınmamıştır. Tüm grafikler (SVG/CSS) ve sesler (Web Audio API) kodla üretilir; üçüncü taraf görsel, ses, yazı tipi veya kütüphane kullanılmaz.
