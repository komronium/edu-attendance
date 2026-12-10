package oxu

import (
	"context"
	"strings"
	"testing"

	"golang.org/x/net/html"
)

// lmsModules and lmsDashboard copy the structure of the site's pages as of December 2026.
const lmsModules = `<div class="lms-dash"><div class="stat-grid"><div class="stat-card"><div class="stat-value">2</div><div class="stat-label">Jami modullar</div></div></div>
<div class="mm-grid">
<div class="mm-card" data-name="x"><div class="mm-cover"><span class="mm-status mm-s-faol">Faol</span></div>
 <div class="mm-body"><div class="mm-title">Kiberxavfsizlik asoslari (S1-ATT-24) (5-semestr)</div>
 <div class="mm-sub">Kiberxavfsizlik asoslari · Aniq fanlar va raqamli texnologiyalar kafedrasi</div>
 <div class="mm-mz"><div class="mm-mz-bar"><span class="s2" style="width:100%"></span></div>
  <div class="mm-mz-matn"> <span><b>6/6</b> mavzu talabalarga ochiq</span> </div></div>
 <div class="mm-chips"><span class="mm-chip">🎓 6 kredit</span><span class="mm-chip">⏱ 180 soat</span><span class="mm-chip stud" data-mid="1552">👥 0 talaba</span></div>
 <div class="mm-actions"><a class="mm-act mm-act-topics" href="/lms/topics/mavzular.asp?modul_id=1552">Mavzular</a>
  <a class="mm-act mm-act-grade" href="/lms/modules/gradebook.asp?modul_id=1552">Jurnal</a></div></div></div>
<div class="mm-card" data-name="y"><div class="mm-cover"><span class="ph">📖</span><span class="mm-status mm-s-draft">Qoralama</span></div>
 <div class="mm-body"><div class="mm-title">Kiberxavfsizlik asoslari (kechki) K1-ATT-25 4-semestr</div>
 <div class="mm-sub">Kiberxavfsizlik asoslari · Aniq fanlar va raqamli texnologiyalar kafedrasi</div>
 <div class="mm-mz"><div class="mm-mz-matn"> <span><b>0/1</b> mavzu talabalarga ochiq</span> <span class="c0">✎ 1 qoralama</span>
  <span class="ogoh" title="Kafedra mudiri belgilagach">⚠ mavzular soni belgilanmagan</span></div></div>
 <div class="mm-chips"><span class="mm-chip">🎓 6 kredit</span><span class="mm-chip">⏱ 180 soat</span><span class="mm-chip stud">👥 12 talaba</span></div>
 <div class="mm-actions"><a class="mm-act" href="https://evil.example/x?modul_id=9">Mavzular</a></div></div></div>
</div></div>`

const lmsDashboard = `<div class="lms-dash"><div class="stat-grid">
<a class="stat-card" href="/lms/modules/modullar.asp"><div class="stat-value">2</div><div class="stat-label">Jami kurslar · 1 faol</div></a>
<div class="stat-card"><div class="stat-value">0</div><div class="stat-label">Jami talabalar</div></div>
<a class="stat-card" href="/lms/modules/pending_submissions.asp"><div class="stat-value">3</div><div class="stat-label">Tekshirilmagan topshiriq</div></a>
<a class="stat-card" href="/lms/modules/chat_teacher.asp"><div class="stat-value">1</div><div class="stat-label">O'qilmagan xabarlar</div></a>
<div class="stat-card"><div class="stat-value">0</div><div class="stat-label">Yozilish so'rovlari</div></div>
<div class="stat-card"><div class="stat-value">0%</div><div class="stat-label">O'rtacha o'zlashtirish</div></div>
</div></div>`

const lmsTopics = `<div class="mz-reja">Modulda 6 ta mavzu bo'ladi (kafedra mudiri belgilagan) · yaratilgan: 2</div>
<div class="mavzu-card th-2" data-th="2"><div class="mavzu-num">1</div><div class="mavzu-info">
 <a href="resurslar.asp?topic_id=8861" class="mavzu-title">1-mavzu. Kiberxavfsizlikning asosiy tushunchalari</a>
 <span class="mz-holat mz-h-2">Tasdiqlangan</span><div class="mavzu-meta"><span class="chip">5 ta resurs</span></div></div></div>
<div class="mavzu-card th-0" data-th="0"><div class="mavzu-num">2</div><div class="mavzu-info">
 <a href="resurslar.asp?topic_id=8862" class="mavzu-title">2-mavzu. Kriptografiya</a>
 <span class="mz-holat mz-h-0">Qoralama</span><div class="mavzu-meta"><span class="chip">Resurs yo'q — yuborishdan oldin qo'shing</span></div></div></div>`

const lmsResources = `<table class="table"><thead><tr><th>N</th><th>Resurs nomi</th><th>Turi</th><th>Tartib</th><th>Holat</th><th></th></tr></thead>
<tbody><tr><td>1</td><td>1-mavzu videosi</td><td><span class="badge">Video dars</span><span class="badge">HLS tayyor</span></td><td>1</td><td>Aktiv</td><td></td></tr>
<tr><td>2</td><td>1-mavzu taqdimoti</td><td><span class="badge">Word, PPT, PDF Hujjat</span></td><td>2</td><td>Aktiv</td><td></td></tr></tbody></table>`

const lmsNoVideo = `<table class="table"><thead><tr><th>N</th><th>Resurs nomi</th><th>Turi</th></tr></thead>
<tbody><tr><td>1</td><td>Video haqida matn</td><td><span class="badge">Word, PPT, PDF Hujjat</span></td></tr></tbody></table>`

func TestParseTopics(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(lmsTopics))
	plan, list := parseTopics(doc)
	if plan != "6" || len(list) != 2 {
		t.Fatalf("%q %+v", plan, list)
	}
	if a := list[0]; a.N != "1" || a.State != "approved" || a.Resources != 5 || a.id != "8861" {
		t.Fatalf("first: %+v", a)
	}
	if b := list[1]; b.State != "draft" || b.Resources != 0 {
		t.Fatalf("second: %+v", b)
	}
	doc, _ = html.Parse(strings.NewReader(`<div class="mz-reja">Mavzular soni belgilanmagan</div>`))
	if plan, list := parseTopics(doc); plan != "" || len(list) != 0 {
		t.Fatalf("unset plan: %q %+v", plan, list)
	}
}

func TestParseVideo(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(lmsResources))
	if v, r := parseVideo(doc); !v || !r {
		t.Fatalf("video %v ready %v", v, r)
	}
	doc, _ = html.Parse(strings.NewReader(lmsNoVideo))
	if v, _ := parseVideo(doc); v {
		t.Fatal("a resource named after a video counted as one")
	}
}

func TestParseModules(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(lmsModules))
	list, ok := parseModules(doc)
	if !ok || len(list) != 2 {
		t.Fatalf("%v %+v", ok, list)
	}
	a := list[0]
	if a.ID != "1552" || a.Title != "Kiberxavfsizlik asoslari (S1-ATT-24) (5-semestr)" || a.Status != "Faol" || a.State != "faol" ||
		a.Open != "6" || a.Topics != "6" || a.Credits != "6" || a.Hours != "180" || a.Students != "0" || a.Warning != "" || len(a.Notes) != 0 {
		t.Fatalf("active: %+v", a)
	}
	b := list[1]
	if b.State != "draft" || b.Status != "Qoralama" || b.Open != "0" || b.Topics != "1" || b.Students != "12" ||
		b.Warning != "mavzular soni belgilanmagan" || len(b.Notes) != 1 || b.Notes[0] != "1 qoralama" {
		t.Fatalf("draft: %+v", b)
	}
	if b.ID != "" {
		t.Fatalf("an off-site link gave an id: %q", b.ID)
	}
}

func TestParseModulesRejectsOtherPages(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(`<div class="lms-dash">sahifa o'zgardi</div>`))
	if _, ok := parseModules(doc); ok {
		t.Fatal("a page without the module grid was accepted")
	}
	doc, _ = html.Parse(strings.NewReader(`<div class="mm-grid"></div>`))
	if list, ok := parseModules(doc); !ok || len(list) != 0 {
		t.Fatalf("an empty grid: %v %+v", ok, list)
	}
}

func TestParseDashboard(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(lmsDashboard))
	d := parseDashboard(doc)
	if d.Pending != "3" || d.Unread != "1" || d.Requests != "0" || d.Progress != "0%" {
		t.Fatalf("%+v", d)
	}
}

func TestLMSFailureKeepsTheOldValue(t *testing.T) {
	routes := fullSite()
	delete(routes, lmsDashboardPage)
	c, _ := site(t, routes)
	prev := &Data{LMS: &LMS{Pending: "7"}}
	d, warnings, err := c.Sync(context.Background(), "123456", prev)
	if err != nil {
		t.Fatal(err)
	}
	if len(warnings) != 1 || !strings.HasPrefix(warnings[0], "LMS") {
		t.Fatalf("warnings: %v", warnings)
	}
	if d.LMS == nil || d.LMS.Pending != "7" {
		t.Fatalf("lms: %+v", d.LMS)
	}
	if _, ok := d.Fetched["lms"]; ok {
		t.Fatal("a failed section got a fresh time")
	}
}
