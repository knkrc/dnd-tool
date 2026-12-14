# Pazar analizi: Claude Code üzerinde çalışan D&D araçları

Tarih: 14 Aralık 2026

Kapsam: Claude Code eklentileri ve skill'leri, D&D MCP sunucuları, bağımsız açık kaynak yapay zeka DM projeleri ve ticari yapay zeka DM ürünleri.

Yöntem: GitHub araması ve API (yıldız, lisans, son push tarihi), projelerin README sayfaları, ürün siteleri ve Claude Code eklenti dizini.

> Özellikler projelerin kendi sayfalarında yazanlardır; hiçbiri kurulup denenmedi. "Belirtilmemiş" ya da "?", sayfada geçmediği anlamına gelir; özelliğin olmadığı anlamına gelmez. Yıldız sayıları ve tarihler 14.12.2026 itibarıyladır.

## Kısa sonuç

- Bu fikir daha önce yapılmış ve alan 2026'da hızla kalabalıklaştı: en az dört ciddi Claude Code tabanlı RPG projesi, sekizden fazla D&D MCP sunucusu ve onlarca bağımsız yapay zeka DM var.
- En yakın rakip **neuralinitiative/claude-dnd-skill** (190 yıldız, AGPL-3.0, iki gün önce güncellendi). Claude Code eklentisi olarak tam bir 5e DM: web ekranı, ses efektleri, PDF içe aktarma, kampanyalar arasında taşınan karakterler.
- İkinci güçlü örnek **Sstobo/Claude-Code-Game-Master** (166 yıldız, CC BY-NC-SA 4.0). Kitaplardan dünya kurmaya odaklı; 10 alt ajan, 8 skill, yaklaşık 20 bash aracı.
- Ticari referans **Friends & Fables**: 5e kurallı, 6 oyunculu, savaş haritalı web ürünü; ücretsiz katman ve aylık 19,95 ile 39,95 USD arası planlar.
- Boşluklar (ayrıntısı 7. bölümde): izinli lisanslı (MIT veya Apache) güçlü bir Claude Code eklentisi yok; incelenen projelerin hiçbiri Türkçeyi hedef olarak belirtmiyor; masadaki insan DM'e yardım eden mod Claude Code tarafında zayıf; DM davranışını otomatik testle (eval) ölçtüğünü belirten proje yok.

## 1. Doğrudan rakipler: Claude Code eklentileri ve harness'lar

### 1.1 neuralinitiative/claude-dnd-skill ("dm" eklentisi)

- **Tür:** Claude Code eklentisi. Eklenti adı `dm`, skill adı `dnd`; komutlar `/dm:dnd <alt komut>` biçiminde.
- **Durum:** 190 yıldız, AGPL-3.0, Python. Oluşturma 10.04.2026, son push 12.12.2026.
- **Kurulum:** `/plugin marketplace add neuralinitiative/claude-dnd-skill`, ardından `/plugin install dm@neural-initiative`. Python 3.10+ gerekiyor. İsteğe bağlı: `flask flask-cors numpy cryptography` (web ekranı), `pymupdf` (PDF içe aktarma).
- **Kurallar:** D&D 5e. Varsayılan 2014 (SRD 5.1); kampanya oluştururken 2024 (SRD 5.2) seçilebiliyor.
- **Oyun modları:** elle tur döngüsü; geri sayımla kendiliğinden ilerleyen "autorun / taxi mode"; öğretici (tutor) modu; ortak ekranlı "couch co-op".
- **Zar:** yardımcı script ile atılıyor. Gizli zarlar anlatıda görünmüyor ama ekranda görünüyor. Oyuncu bazında zar modu var (oyuncu atar ya da otomatik), telefondan değiştirilebiliyor. DM'in bir oyuncu karakteri adına sessizce zar atması engelleniyor.
- **Karakter:** rehberli oluşturma, 27 puanlık point-buy doğrulaması, türetilmiş değerler script ile hesaplanıyor; karakterler kampanyalar arasında taşınabiliyor.
- **Savaş:** otomatik inisiyatif, sıra işaretçisi, HP çubukları, ekranda zar hesabı; karakter bazında durumlar (conditions).
- **NPC:** NPC'lere ayrı konuşma tarzları; partiye katılan NPC'ler için "companion" alt ajanı (yalnızca o NPC'nin algıladıklarını görüyor); beş basamaklı tutum ölçeği.
- **Dünya ve kampanya:** üç perde ve altı vuruşluk dinamik hikaye yayı ya da içe aktarılmış yay; tipli kenarlarla ilişki grafiği; fraksiyonlar; otomatik algılanan 17 sahne türü; otomatik kayıt; oturumlar arasında dünya ilerliyor.
- **Kalıcılık:** düz Markdown, `~/.claude/dnd/` altında (`DND_CAMPAIGN_ROOT` ile değiştirilebiliyor): `state.md`, `world.md`, `npcs.md`, `session-log.md`, `characters/`.
- **Oturum özeti:** `/dm:dnd recap` ve `session-log.md`.
- **Görsel ve ses:** Flask ve SSE ile web "ekranı" (`localhost:5001`); oyuncular telefon veya tabletten giriş yapabiliyor; Chromecast, AirPlay ya da ikinci monitöre yansıtma; numpy ile üretilen 12 prosedürel ses efekti; anlatım seslendirmesi (`GEMINI_API_KEY` varsa Gemini TTS, yoksa tarayıcının ses sentezi).
- **İçe aktarma:** `/dm:dnd import` ile PDF, Markdown, DOCX ve düz metin.
- **Alt komutlar:** `new`, `import`, `load`, `save`, `end`, `abandon`, `list`, `recap`, `world`, `quests`, `arc status|advance|revise|new`, `autorun on|off`, `tutor on|off`, `data sync|status`, `update`, `path`, `graph ...`, `character new`, `autosave on|off`.
- **Not:** AGPL-3.0 lisanslı; kodundan alınan her parça projemizi de AGPL yapar. README çok uzun olduğu için bazı maddeler (point-buy, companion, tutum ölçeği, durumlar) sayfanın otomatik özetinden geliyor.

### 1.2 Sstobo/Claude-Code-Game-Master

- **Tür:** Claude Code proje harness'ı, eklenti değil. Repo klonlanıyor ve içinde `claude` çalıştırılıyor; `.claude/` altında skill'ler, ajanlar ve bash araçları var.
- **Durum:** 166 yıldız, README'ye göre CC BY-NC-SA 4.0 (ticari kullanım yasak), Python. Son push 16.08.2026.
- **Kurulum:** `git clone`, `./install.sh` (Python, uv ve jq kurar), `claude`, `/gm`.
- **Kurallar:** dünya başına özel kural seti ("World Kit"). `ruleset.json` içinde `"kit": "dnd5e"` ile kurallar D&D 5e API'sinden çekiliyor.
- **Oyun:** tek oyunculu; ilk soru "Bu dünyada kimsin?".
- **Kural uygulama:** "önce kaydet, sonra anlat" ilkesi; sınır durumlar için `rules-master` ajanı. Zar mekanizması belirtilmemiş.
- **Karakter:** `/create-character` ile tam karakter sayfası, `gm-levelup` skill'i, `gm-player.sh` (can, ilerleme, altın, envanter).
- **Savaş:** `gm-combat` skill'i ve kalıcı, kaldığı yerden devam eden `gm-combat.sh`; durumlar için `gm-condition.sh`; `monster-manual` ajanı.
- **NPC:** `gm-npc.sh` (ruh hali, amaç, ses, parti üyeliği), `npc-builder` ajanı, `gm-social` skill'i.
- **Dünya:** konum, olay örgüsü, sonuç, tehdit saati (clock), zaman, not, lore ve arama scriptleri; oyuncu yokken tetiklenen sonuçlar.
- **Kalıcılık:** kampanya başına JSON (`world-state/campaigns/<ad>/`); `gm-recall.sh` ile anlamsal hatırlama (chromadb, sentence-transformers).
- **Görsel:** OpenAI `gpt-image-2` ile sahne görselleri (`OPENAI_API_KEY` gerekli), dünya başına sabit sanat stili, oyun içi bir "kronikçi" sanatçı.
- **İçe aktarma:** `/import` ile PDF ve DOCX kitaplardan dünya kurma (`source-material/`).
- **Komutlar:** `/gm`, `/import`, `/new-game`, `/create-character`, `/enhance`, `/world-check`, `/reset`, `/setup`, `/help`.
- **Skill'ler:** `gm-combat`, `gm-spellcasting`, `gm-social`, `gm-skills`, `gm-dungeon`, `gm-conditions`, `gm-levelup`, `gm-craft`.
- **Ajanlar:** `monster-manual`, `spell-caster`, `rules-master`, `gear-master`, `loot-dropper`, `npc-builder`, `world-builder`, `dungeon-architect`, `scene-illustrator`, `create-character`.
- **Farklı fikirler:** "jenerik olmayan dünya" hattı (tür bükme, anlatı sesi, sabit sanat stili); karakter ölünce devir; dokümanların güncelliğinin git'e karşı denetlenmesi.

### 1.3 mimir-dm/mimir

- **Tür:** DM'ler için 5e kampanya yöneticisi: kendi sunucunda çalışan web uygulaması, `/mcp` uç noktası ve Claude Code eklentisi.
- **Durum:** 24 yıldız, GitHub'da lisans görünmüyor, Rust. Son push 04.12.2026.
- **Kurulum:** Rust ile derleme veya Docker. Eklenti: `/plugin marketplace add mimir-dm/mimir`, `/plugin install mimir-dm@mimir`. Alternatif: `claude mcp add --transport http ...`.
- **Özellikler:** kampanya, modül ve doküman yönetimi (backstory, read_aloud, dm_notes vb.); PC ve NPC oluşturma, envanter, seviye atlama (HP yöntemi, ASI veya feat seçimi); aranabilir 5etools tabanlı katalog; UVTT harita yükleme, token yerleştirme, biyom ön ayarlarıyla prosedürel Dungeondraft haritası; haritayı TV'de gösterme; oyuncu başına karakter bağlantısı; PDF dışa aktarma; kampanya arşivi ve macera paketi içe ve dışa aktarma.
- **Eklenti komutları:** `/mimir-campaigns`, `/create-module`, `/search-monsters`, `/generate-map`.
- **Felsefe:** karar veren DM'dir; eklenti yapay zekaya, DM'e sormadan yaratıcı karar vermemesini söylüyor.
- **Not:** token ayarlanmazsa sunucu herkese açık çalışıyor. 5etools verisi SRD dışı içerik de barındırdığı için lisans riski taşıyor.

### 1.4 karimn/agentic-rpg (Ironsworn)

- **Tür:** Claude Code marketplace'i; tek eklenti `ironsworn`: tek kişilik Ironsworn GM yardımcısı (ajan, skill'ler ve "scribe" MCP sunucusu).
- **Durum:** 0 yıldız, kod MIT, TypeScript. Son push 21.07.2026.
- **Kurulum:** `/plugin marketplace add https://github.com/karimn/agentic-rpg`, `/plugin install ironsworn`; bun ve ollama (`nomic-embed-text`) gerekiyor.
- **Özellikler:** oracle tabloları, momentum, debility ve progress track; karakter `character.json`'da, NPC'ler ve hikaye ipleri JSON dosyalarında; DuckDB'de "yaşayan lore grafiği"; `/canonize` ile dünya kanonu ve ikinci kampanyanın aynı dünyayı miras alması (`--in-world`); oturum başında kanon brifingi; sahne özetleri embedding ile aranabiliyor.
- **Neden önemli:** D&D değil ama "eklenti + ajan + paketlenmiş MCP sunucusu" mimarisinin çalışan bir örneği. Ironsworn içeriği CC BY-NC-SA.

### 1.5 Diğer Claude tabanlı örnekler

- **electricsheephq/WorldOS:** 31 yıldız, Python, 14.12.2026'da güncellendi; Claude eklenti listelerinde geçiyor. Ayrıntılı incelenmedi.
- **rjroy/adventure-engine-corvran:** 3 yıldız. İnsan ve yapay zeka arasında ortak hikaye anlatımı, modüler kural sistemleri (Freeform, d20, Daggerheart, Apocrypha), kalıcı dünya durumu ve web arayüzü. d20 ve Daggerheart için ayrı Claude eklentileri listeleniyor.
- **nicmarti/skills-weaver:** aramalarda "Fransızca 5.2 kurallarına dayalı, Claude Code ile çalışan RPG motoru" olarak geçiyor; GitHub sayfası artık 404 veriyor.
- **Claude Code eklenti dizininde:** *DndPlaybook* (DndPlaybook kütüphanesinde kampanya hazırlığı: connector, kampanya ve kasaba kurma ve not içe aktarma skill'leri) ve *Archivist AI* (Archivist kampanya hafızasını okuma ve yazma: kampanyalar, karakterler, oturumlar, fraksiyonlar, konumlar, eşyalar, görevler, günlükler).
- **Küçük denemeler:** abaskett3/dungeon-master-claude, jose20david-png/Dnd-Claude-Code ("tek oyunculu"), JoernStoehler/dnd-claude-code, phieb/ttrpg-signal (Signal botu olarak DM).

## 2. MCP sunucuları

| Proje | Yıldız | Lisans | Dil | Son push | Odak |
| --- | --- | --- | --- | --- | --- |
| procload/dnd-mcp | 56 | MIT | Python | 15.03.2025 | DnD 5e API'si için kaynak, araç ve prompt'lar (başvuru) |
| AlexWorland/dndbeyond-mcp | 24 | belirtilmemiş | TypeScript | 20.02.2026 | D&D Beyond: karakter sayfaları, kampanyalar, büyüler, canavarlar |
| heffrey78/dnd-mcp | 22 | belirtilmemiş | TypeScript | 21.09.2026 | açıklama yok |
| shawnrushefsky/dmcp | 18 | MIT | TypeScript | 06.01.2026 | sistemden bağımsız DM motoru, 170 araç |
| study-flamingo/gamemaster-mcp | 16 | MIT (README) | Python | 02.07.2025 | kampanya yönetimi, yapım aşamasında |
| Mnehmos ChatRPG | 2 | tescilli | TypeScript | 30.12.2025 | 5e savaş ve uzamsal kurallar, 35 araç |
| wyatt727/dnd-mcp | ? | MIT (listeleme) | TypeScript | ? | 5e DM, "90+ araç"; GitHub sayfası 404 |
| jefftfaye-ui/Virtual-DM | 0 | belirtilmemiş | Python | 30.10.2026 | iki oyunculu DM, D&D Beyond içe aktarma |

### 2.1 shawnrushefsky/dmcp (en geniş araç seti)

- 27 kategoride 170 araç ve 6 MCP prompt'u: `dm-persona`, `game-recap`, `new-game-setup`, `continue-game`, `character-voice`, `save-game-checklist`.
- Kurallar sabit değil: ajan, ortama göre kural sistemi tasarlıyor (`set_rules`, `get_rules`, `update_rules`).
- Zar: `roll` ("2d6+3"), `check`, `contest`.
- Karakter: oluşturma, can ve durum değişimi, maliyetli ve bekleme süreli yetenekler.
- Savaş: `start_combat`, `next_turn`, savaş günlüğü, `end_combat`; süreli ve üst üste binen durum etkileri.
- NPC: ses profili, sırlar, fraksiyonlar, ilişkiler.
- Dünya: bağlantılı konumlar, takvim ve zaman, zamanlayıcılar, rastgele tablolar, görevler.
- Kalıcılık: SQLite (`data/games.db`).
- Notlar: not arama, `generate_recap` ile özet, hikayeyi dışa aktarma; ASCII dünya haritası; görsel saklama.
- Arayüz: Vue.js web arayüzü (3456 portu), Docker imajı.
- Farklı fikir: birden fazla ajanın aynı oyunda çalışması (`push_external_update`).

### 2.2 wyatt727/dnd-mcp (LobeHub listelemesine göre; GitHub sayfası 404)

- "Claude'u D&D 5e için yetkin bir DM'e çeviren" MCP sunucusu, "90+ araç".
- Deterministik zar (`dice.roll`); kural motoru yerine Claude'un D&D bilgisini kullanan kural araçları (`rules.lookup`, `rules.dcGuidance`, `rules.entitlements`).
- Karakter: durumlar, ölüm kurtarma zarları, kısa ve uzun dinlenme, büyü slotları.
- Savaş: inisiyatif (`roll`, `add`, `remove`, `sort`), hasar ve iyileşme, direnç, zafiyet ve bağışıklık.
- NPC stat block üretimi ve takibi; konum ve seyahat; görevler; "clock"lar.
- Kalıcılık: `state/` altında `saves/` (checkpoint) ve `logs/` (zar ve değişiklik günlüğü); `/rewind` ile geri alma.
- Komutlar: `/init`, `/resume-adventure`, `/save`, `/rewind`.
- Masa güvenliği araçları: X-card, lines/veils, içerik denetimi.

### 2.3 ChatRPG (Mnehmos)

- 35 araç.
  - Karakter: oluşturma, okuma, güncelleme, silme, `level_up`, `take_rest`, `manage_spell_slots`, `roll_check`.
  - Savaş: `create_encounter`, `execute_action` (saldırı, dash, dodge, disengage, grapple, shove, büyü), `advance_turn` (durum sayaçlarıyla), `roll_death_save`, `manage_condition`, `render_battlefield`, `modify_terrain`.
  - Büyü: konsantrasyon, aura, parşömen, `synthesize_spell`.
  - Uzamsal: mesafe, alan etkisi, görüş hattı, siper, hareket.
  - Dünya: konum, parti, envanter, notlar, oturum bağlamı.
  - Zar: avantaj ve dezavantaj, toplu atış.
- ASCII savaş alanı; tarayıcı web istemcisi (SSE) ve WebSocket yayını.
- Kalıcılık: JSON, `~/.config/rpg-lite-mcp/`.
- Lisans: "tescilli, kişisel ve ticari olmayan kullanım".

### 2.4 Diğerleri

- **study-flamingo/gamemaster-mcp:** FastMCP (Python 3.12+, uv). Kampanya, karakter (yetenek puanından modifier, HP ve AC, ağırlıklı ve değerli envanter, büyüler), NPC (ilişkiler, sırlar), konum, görev, savaş (inisiyatif, tur), oturum notları, macera günlüğü, zar; örnek sistem prompt'unda "Session Zero" akışı. README "yapım aşamasında" diyor.
- **procload/dnd-mcp:** DnD 5e API'sini MCP kaynakları, araçları ve prompt'ları olarak sunuyor; bir listelemeye göre D&D ifadelerini API verisine karşı doğrulayan bir aracı var. Mart 2025'ten beri güncellenmemiş.
- **jefftfaye-ui/Virtual-DM:** iki oyunculu. "Dürüst zar" ve sunucuda uygulanan kurallar (HP, büyü slotları, durumlar, savaş, ölüm zarları). Varsayılan 2014, `RULES_EDITION=2024` ile 2024 kuralları. D&D Beyond'dan karakter içe aktarma (karakter herkese açık olmalı); SRD 5.1 içeriği (yaklaşık 900 kayıt); "Map it" ile taktik harita ve sahne görseli; OpenAI sesiyle anlatım ve mikrofonla konuşma; "oturumu bitir" deyince özet; Supabase Postgres. README'deki maliyet tahmini: Opus ile iki saatlik oturum 3-5 USD, ses ve görsel için ek 1-2 USD.
- **AlexWorland/dndbeyond-mcp:** D&D Beyond karakter sayfaları, kampanyalar, büyüler ve canavarlar için MCP.

## 3. Bağımsız açık kaynak yapay zeka DM'ler

### 3.1 Sagesheep/NarrativeEngine-P

- **Durum:** 137 yıldız, MIT, TypeScript. Son push 13.12.2026.
- Kendi bilgisayarında çalışan yapay zeka DM; OpenAI uyumlu herhangi bir model ya da Ollama.
- Kurallar kullanıcının Markdown dosyalarından geliyor ("GM OS" sürümleri); isteğe bağlı "D&D 5e SRD 5.2.1" yetenek kütüphanesi.
- Zar: yedi beceri kategorisinde önceden atılmış d20 havuzları ("Dice Fairness"), `roll_dice` aracı, "Catastrophe"tan "Critical"a sonuç kademeleri.
- Karakter oluşturma sihirbazı (sorular, point-buy, gözden geçirme); envanter değişiklikleri oyuncu onayına sunuluyor.
- NPC simülasyonu: otomatik algılama ve profil, altı kişilik ekseni (-3 ile +3 arası), üç kademeli hedefler, NPC'ler arası ilişkiler, beş sanat stilinde portreler.
- Hafıza: kayıpsız sahne arşivi, yerel embedding ile iki aşamalı geri getirme, otomatik yoğunlaştırma, sabitlenmiş anılar, olgu sayfası ("Divergence Register"), zaman atlama, bilgi sınırları, geri alma.
- Görsel ve ses: ComfyUI veya OpenAI uyumlu API ile sahne görselleri, yerel Kokoro TTS, dünya haritası (yapım aşamasında).
- Arayüz dilleri: İngilizce, Korece, Rusça, Lehçe, Endonezce; kampanya metni herhangi bir dilde. Ayrı bir Android istemcisi var. (Sayfanın son dörtte biri, diller dahil, otomatik özetten geldi.)

### 3.2 Diğerleri

- **electronistu/Project_Infinity** (49 yıldız, Python): repo açıklamasına göre tarayıcıda çalışan, 5e uyumlu, gerçek zar atan, gerçek istatistik tutan ve kurallara göre oynayan yapay zeka DM.
- **nickwalton/AI-DungeonMaster** (81 yıldız): açıklama yok, incelenmedi.
- **deckofdmthings/GameMasterAI** (37 yıldız, MIT, Vue): açık kaynak yapay zeka DM sistemi; 2023'ten beri güncellenmemiş.
- **emreclh/dungeon-master-ai** (0 yıldız, Python, 10.12.2026'da açıldı): açıklamasına göre Claude API veya Ollama ile çalışan, SRD 5.1 tabanlı masaüstü RPG; ızgara savaş, çok oyunculu, insan GM modu.

## 4. Ticari ürünler

### 4.1 Friends & Fables (fables.gg)

- Tarayıcıda çalışan yapay zeka GM'i "Franz"; masaüstü, tablet ve mobil tarayıcıdan oynanıyor.
- Kurallar: "D&D 5e kurallarına dayalı taktik, sıra tabanlı savaş". SRD 5.1 (CC BY 4.0) atfı var ve WotC ile bağlantısız olduğunu belirtiyor.
- Oyun: tek kişilik ya da en fazla 6 oyunculu parti; asenkron oyun destekleniyor. Franz anlatıyor ve kuralları yönetiyor.
- Savaş: savaş haritaları üzerinde büyüler, yetenekler, canavarlar.
- Dünya kurma: lore, görev, NPC ve harita oluşturma (yapay zeka bunları hemen kullanıyor); uzun süreli hafıza; dallanan görevler ve tek seferlik maceralar; seyahat sistemi; özel bağlam ve talimatlar.
- Görsel ve ses: etkileşimli harita yapıcı; karakter, konum ve eşya görselleri; karakter sesleriyle TTS (ücretli planlarda).
- Topluluk: binlerce oyuncu yapımı herkese açık dünya; sitede "100.000+ oyuncu" iddiası.
- Fiyat (aylık): Free 0 USD (günde 25 tur, 3 oyunculu kampanya), Starter 19,95 USD, Pro 29,95 USD, Legend 39,95 USD; yıllık ödemede 2 ay ücretsiz.

### 4.2 Diğerleri

- **AI Dungeon (Latitude):** serbest hikaye anlatımı; karşılaştırma yazılarına göre 5e kurallarını kendiliğinden uygulamıyor.
- **Archivist (myarchivist.ai):** insan DM'li oyunlar için kampanya hafızası; Claude eklenti dizininde eklentisi var (bkz. 1.5).
- Aramalarda geçen ve incelenmeyenler: RoleForge (tarayıcıda tek kişilik, kural uygulayan GM), Jenova Roleplay Game Master, CharGen (hazırlık araçları), Kith Moot (5e SRD tabanlı tarayıcı RPG), mobil "AI Game Master - Dungeon RPG". "En iyi araçlar" listelerinin çoğu bu ürünlerin kendi bloglarında yayımlanıyor; tarafsız değiller.

## 5. Özellik karşılaştırması

| | dm (neuralinitiative) | Game Master (Sstobo) | Mimir | dnd-mcp (wyatt727) | dmcp | ChatRPG | NarrativeEngine-P | Friends & Fables |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Tür | CC eklentisi | CC harness | Web + MCP + CC eklentisi | MCP | MCP + web | MCP + web | Kendi sunucunda | SaaS |
| Lisans | AGPL-3.0 | CC BY-NC-SA | belirtilmemiş | MIT | MIT | Tescilli | MIT | Ticari |
| Kurallar | 5e 2014/2024 | Özel, isteğe bağlı 5e | 5e | 5e | Serbest | 5e | Kullanıcı tanımlı | 5e |
| Kodla zar | Var | ? | ? | Var | Var | Var | Var | ? |
| Savaş takibi | Var | Var | ? | Var | Var | Var (ızgara) | Var | Var (harita) |
| Kalıcı durum | Markdown | JSON + vektör DB | Sunucu | Dosya + checkpoint | SQLite | JSON | SQLite + vektör | Bulut |
| Çok oyunculu | Ortak ekran | ? | DM + oyuncu bağlantıları | ? | ? | ? | ? | 6 oyuncu |
| İnsan DM yardımcısı | ? | ? | Ana odak | ? | ? | ? | ? | ? |
| Görsel ve harita | Web ekranı | Sahne görseli | Harita üretimi | ? | ASCII harita | ASCII savaş alanı | Görsel, harita (yapımda) | Harita, görsel |
| Ses | SFX + TTS | ? | ? | ? | ? | ? | TTS | TTS |
| Kitap veya PDF içe aktarma | Var | Var | Macera paketleri | ? | ? | ? | Markdown lore | Lore yapıştırma |
| Geri alma | ? | ? | ? | `/rewind` | ? | ? | Var | ? |

CC: Claude Code. "?": sayfada belirtilmemiş.

## 6. Lisans ve hukuk notları

- **SRD:** SRD 5.1 (2014 kuralları) ve SRD 5.2 / 5.2.1 (2024 kuralları) Creative Commons Attribution 4.0 (CC-BY-4.0) ile yayımlandı; Wizards of the Coast bu lisansın geri alınamaz olduğunu söylüyor. Tek şart atıf: SRD'nin "Legal" bölümündeki atıf cümlesi değiştirilmeden eklenmeli. CC-BY çeviri gibi uyarlamalara da izin veriyor; değişiklik yapıldığı belirtilmeli.
- **SRD dışı içerik eklenemez:** diğer kitaplar, D&D Beyond içeriği, SRD'de olmayan canavarlar, büyüler ve dünya isimleri (ör. Forgotten Realms). 5etools tabanlı veriler bu tür içerik de barındırır.
- **Marka:** "Dungeons & Dragons" ve "D&D" Wizards of the Coast'un markalarıdır. Ürün adında kullanmak resmi bağlantı izlenimi verebilir; rakipler genellikle "unofficial" ibaresi ve bağlantısızlık beyanı kullanıyor.
- **Rakip kodu kopyalanmamalı:** AGPL-3.0 (neuralinitiative), CC BY-NC-SA (Sstobo), tescilli (ChatRPG). Lisans dosyası olmayan repolar varsayılan olarak "tüm hakları saklı"dır.

## 7. Boşluklar ve konumlanma fırsatları

1. **İzinli lisanslı, temiz mimarili bir Claude Code eklentisi.** En güçlü iki Claude Code projesi AGPL ve NC lisanslı. MIT veya Apache-2.0 bir eklenti katkı ve fork için daha cazip olur.
2. **Türkçe.** İncelenen projelerin hiçbiri Türkçeyi hedef olarak belirtmiyor. Türkçe anlatım, Türkçe komutlar ve İngilizce kural terimleriyle eşleşen bir terim sözlüğü belirgin bir fark yaratabilir. SRD metni İngilizce; çevirisi bize kalır (CC-BY buna izin veriyor).
3. **Kural motoru eklentiyle aynı pakette.** Claude Code eklentileri ya script'lere (dm, Game Master) ya da ayrı kurulan MCP sunucularına dayanıyor. Eklentinin `.mcp.json` ile birlikte getirdiği, testli bir zar, kural ve durum MCP sunucusu hem Claude Code'da hem diğer MCP istemcilerinde çalışabilir.
4. **Ölçülebilir kalite.** Claude Code'un `claude plugin eval` komutuyla DM davranışı (zarı uydurmama, kural doğruluğu, HP takibi) otomatik test edilebilir. İncelenen sayfaların hiçbiri böyle bir değerlendirmeden söz etmiyor.
5. **İnsan DM yardımcısı.** Claude Code tarafındaki projelerin çoğu "yapay zeka DM" odaklı. Masadaki insan DM için hızlı araçlar (inisiyatif takibi, anında NPC ve isim, kural sorgusu, oturum notu ve özeti) daha az işlenmiş; Mimir ve Archivist bu tarafta ama farklı biçimlerde.
6. **Claude Code'un yeni bileşenleri.** Output style ile DM anlatıcı sesi, SessionStart hook ile kampanya özetinin otomatik yüklenmesi, `userConfig` ile ayarlar (dil, kural sürümü), "channel" bileşeniyle Discord veya Telegram üzerinden çok oyunculu oyun (bu sonuncusu doğrulanmalı).
7. **Kampanya bir git deposu.** Oturum başına commit, alternatif zaman çizgileri için branch, geri almak için checkout. agentic-rpg kampanya klasöründe `git init` öneriyor; bunu sistemli kullanan bir proje görmedim.

## Kaynaklar

- [neuralinitiative/claude-dnd-skill](https://github.com/neuralinitiative/claude-dnd-skill)
- [Sstobo/Claude-Code-Game-Master](https://github.com/Sstobo/Claude-Code-Game-Master)
- [mimir-dm/mimir](https://github.com/mimir-dm/mimir)
- [karimn/agentic-rpg](https://github.com/karimn/agentic-rpg)
- [electricsheephq/WorldOS](https://github.com/electricsheephq/WorldOS)
- [rjroy/adventure-engine-corvran](https://github.com/rjroy/adventure-engine-corvran)
- [Claude eklenti listesi: neuralinitiative dm](https://www.claudepluginhub.com/plugins/neuralinitiative-dm)
- [wyatt727/dnd-mcp (LobeHub)](https://lobehub.com/mcp/wyatt727-dnd-mcp)
- [Mnehmos/mnehmos.chatrpg.game](https://github.com/Mnehmos/mnehmos.chatrpg.game)
- [study-flamingo/gamemaster-mcp](https://github.com/study-flamingo/gamemaster-mcp)
- [shawnrushefsky/dmcp](https://github.com/shawnrushefsky/dmcp)
- [procload/dnd-mcp](https://github.com/procload/dnd-mcp)
- [AlexWorland/dndbeyond-mcp](https://github.com/AlexWorland/dndbeyond-mcp)
- [heffrey78/dnd-mcp](https://github.com/heffrey78/dnd-mcp)
- [jefftfaye-ui/Virtual-DM](https://github.com/jefftfaye-ui/Virtual-DM)
- [Sagesheep/NarrativeEngine-P](https://github.com/Sagesheep/NarrativeEngine-P)
- [electronistu/Project_Infinity](https://github.com/electronistu/Project_Infinity)
- [nickwalton/AI-DungeonMaster](https://github.com/nickwalton/AI-DungeonMaster)
- [deckofdmthings/GameMasterAI](https://github.com/deckofdmthings/GameMasterAI)
- [emreclh/dungeon-master-ai](https://github.com/emreclh/dungeon-master-ai)
- [Friends & Fables](https://fables.gg/) ve [fiyatlar](https://fables.gg/pricing)
- [Best AI game masters compared](https://dungeon-master-website.pages.dev/blog/best-ai-game-masters-compared-2025)
- [5 AI Dungeon Master Games You Need to Play in 2026](https://www.weekend.com/post/ai-dungeon-master)
- [Best DM Tools for D&D in 2026 (Archivist)](https://www.myarchivist.ai/ai-dungeon-master/best-dm-tools-2026)
- [AlternativeTo: AI Game Master](https://alternativeto.net/browse/all/?tag=ai-game-master)
- [SRD v5.2.1 (D&D Beyond)](https://www.dndbeyond.com/srd)
- [You Can Now Publish Your Own Creations Using the New Core Rules](https://www.dndbeyond.com/posts/1949-you-can-now-publish-your-own-creations-using-the)
- [Systems Reference Document (Wizards of the Coast)](https://dnd.wizards.com/resources/systems-reference-document)
