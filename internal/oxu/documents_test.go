package oxu

import (
	"strings"
	"testing"

	"golang.org/x/net/html"
)

// documentsHTML copies the site's table as of December 2026, footer row included.
const documentsHTML = `<table><thead><tr><th>N</th><th>id</th><th>Hujjat turi</th><th>Hujjat nomi</th><th>Q` + "`" + `oshilgan vaqti</th><th>Izoh</th></tr></thead><tbody>
<tr><td>1</td><td>314948</td><td>Ogohlantirish</td><td><a href="hujjat.asp?id=314948">OGOHLANTIRISH XATI</a></td><td>01.12.2025 17:09:12</td><td></td></tr>
<tr><td>2</td><td></td><td>Kursdan kursga o'tkazish buyrug'i</td><td><a href="hujjat.asp?id=900">Kursdan kursga o'tkazish</a></td><td>8.11.2026</td><td>izoh</td></tr>
</tbody><tfoot><tr><th></th><th></th><th>Hujjat turi</th><th>Hujjat nomi</th><th>Q` + "`" + `oshilgan vaqti</th><th>Izoh</th></tr></tfoot></table>`

func TestParseDocuments(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(documentsHTML))
	list, ok := parseDocuments(doc)
	if !ok || len(list) != 2 {
		t.Fatalf("%v %+v", ok, list)
	}
	if a := list[0]; a.ID != "314948" || a.Type != "Ogohlantirish" || a.Name != "OGOHLANTIRISH XATI" || a.Date != "2025-12-01" {
		t.Fatalf("first: %+v", a)
	}
	if b := list[1]; b.ID != "900" || b.Date != "2026-11-08" || b.Note != "izoh" {
		t.Fatalf("second: %+v", b)
	}
	doc, _ = html.Parse(strings.NewReader(`<table><tr><th>N</th></tr></table>`))
	if _, ok := parseDocuments(doc); ok {
		t.Fatal("another table was read")
	}
}
