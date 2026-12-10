package oxu

import (
	"strings"
	"testing"

	"golang.org/x/net/html"
)

// workPlanNone copies the site's page for a year without a plan, as of December 2026.
const workPlanNone = `<div class="px-sm-3"><div class="sr-head"><h1>Shaxsiy ish rejam</h1><div>OBLOYEV KOMRONBEK HAMZA O‘G‘LI</div>
<span>2026-2027 o‘quv yili</span></div>
<div class="sr-empty"><h2>Bu o'quv yili uchun reja hali yaratilmagan</h2><p>Yaratganingizda tizim quyidagilarni o'zi to'ldiradi</p>
<button class="sr-btn">Rejani yaratish</button></div></div>`

func TestParseWorkPlan(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(workPlanNone))
	p, ok := parseWorkPlan(doc)
	if !ok || p.Exists || p.Year != "2026-2027" || p.Heading != "Bu o'quv yili uchun reja hali yaratilmagan" {
		t.Fatalf("%v %+v", ok, p)
	}
	made := strings.Replace(workPlanNone, `<h2>Bu o'quv yili uchun reja hali yaratilmagan</h2>`, `<h2>Reja tasdiqlangan</h2>`, 1)
	doc, _ = html.Parse(strings.NewReader(made))
	if p, ok := parseWorkPlan(doc); !ok || !p.Exists {
		t.Fatalf("a made plan: %v %+v", ok, p)
	}
	doc, _ = html.Parse(strings.NewReader(`<h1>Boshqa sahifa</h1>`))
	if _, ok := parseWorkPlan(doc); ok {
		t.Fatal("another page was read as a plan")
	}
}
