package oxu

import (
	"strings"
	"testing"

	"golang.org/x/net/html"
)

// openLessonsPageHTML copies the site's table as of December 2026.
const openLessonsPageHTML = `<table class="table od-jadval"><thead><tr><th>Kodi</th><th>Turi</th><th>Sana</th><th>Para</th><th>Fan</th><th>Guruh</th><th>Mavzu</th><th>Manzil</th><th>Holati</th><th>Bayonnoma</th></tr></thead><tbody>
<tr><td><a href="hujjat.asp?id=1354523">1354523</a></td><td>Maxsus kurslar uchun ochiq dars</td><td>2026-12-10</td><td>3</td><td>Front End</td><td>2-ATT-25</td><td>Ro'yxat, satr va funksiyalar</td><td>OXU 4-bino 309-xona</td><td class="text-nowrap"><span class="badge od-b-yashil">✓ Tasdiqlangan</span></td><td><a class="btn" href="yangi_hujjat_yaratish.asp?x=1"><i class="lni lni-upload"></i> Yozish </a></td></tr>
<tr><td>1183828</td><td>Ochiq dars</td><td>2026-11-23</td><td>7</td><td>Ma'lumotlar tuzilmasi va algoritmlar</td><td>K4-ATT-25</td><td>To'g'ridan-to'g'ri saralash</td><td>4-o'quv bino, 306-xona</td><td><span class="badge">✓ Tasdiqlangan</span></td><td><a href="hujjat.asp?id=5">Ko'rish</a></td></tr>
</tbody></table>`

func TestParseOpenLessons(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(openLessonsPageHTML))
	list, ok := parseOpenLessons(doc)
	if !ok || len(list) != 2 {
		t.Fatalf("%v %+v", ok, list)
	}
	a := list[0]
	if a.Code != "1354523" || a.Date != "2026-12-10" || a.Para != "3" || a.Group != "2-ATT-25" || a.Status != "Tasdiqlangan" || a.Written {
		t.Fatalf("first: %+v", a)
	}
	if !list[1].Written {
		t.Fatalf("a written report: %+v", list[1])
	}
	doc, _ = html.Parse(strings.NewReader(`<table><tr><th>Oy</th></tr></table>`))
	if _, ok := parseOpenLessons(doc); ok {
		t.Fatal("another table was read as open lessons")
	}
}
