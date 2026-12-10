package oxu

import (
	"strings"
	"testing"

	"golang.org/x/net/html"
)

// extraLoadHTML copies the site's two tables as of December 2026; the works table is empty there.
const extraLoadHTML = `<table class="table"><thead><tr><th>№</th><th>Band</th><th>Limit</th><th>Tasdiqlangan</th><th>Kafedrada</th><th></th></tr></thead><tbody>
<tr><td>1</td><td>Ilmiy maqolalar, tezislar va konferensiya materiallarini tayyorlash</td><td>100 soatgacha</td><td>0 soat</td><td></td><td><button>Ish qo'shish</button></td></tr>
<tr><td>2</td><td>LMS elektron kontenti, videodarslar va raqamli resurslar</td><td>100 soatgacha</td><td>12 soat</td><td></td><td><button>Ish qo'shish</button></td></tr>
</tbody></table>
<table class="table"><thead><tr><th>№</th><th>Ish</th><th>Band</th><th>Sana</th><th>Soat</th><th>Holati</th><th>Fayl</th></tr></thead><tbody>
<tr><td>1</td><td>1-mavzu videosi</td><td>LMS elektron kontenti</td><td>2026-11-02</td><td>12</td><td>Tasdiqlangan</td><td><a href="f.pdf">PDF</a></td></tr>
</tbody></table>`

func TestParseExtraLoad(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(extraLoadHTML))
	x, ok := parseExtraLoad(doc)
	if !ok || len(x.Bands) != 2 || len(x.Works) != 1 {
		t.Fatalf("%v %+v", ok, x)
	}
	if b := x.Bands[1]; b.Limit != "100 soatgacha" || b.Approved != "12 soat" || !strings.HasPrefix(b.Name, "LMS") {
		t.Fatalf("band: %+v", b)
	}
	if w := x.Works[0]; w.Hours != "12" || w.Status != "Tasdiqlangan" || w.Date != "2026-11-02" {
		t.Fatalf("work: %+v", w)
	}
	doc, _ = html.Parse(strings.NewReader(`<table><tr><th>Oy</th></tr></table>`))
	if _, ok := parseExtraLoad(doc); ok {
		t.Fatal("another page was read as the additional load")
	}
}
