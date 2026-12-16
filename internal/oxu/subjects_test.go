package oxu

import (
	"strings"
	"testing"

	"golang.org/x/net/html"
)

// subjectsHTML copies the site's table as of December 2026, with the headings again as its last row ("Resusrs" is the site's spelling).
const subjectsHTML = `<table class="table"><thead><tr><th>N</th><th>id</th><th>Fan nomi</th><th>Ruscha nomi</th><th>Inglizcha nomi</th><th>Kafedra nomi</th><th>Resusrs soni</th><th>Uquv reja soni</th><th>Fan dastur</th><th>Silabus</th><th>Fan mavzulari</th><th>Mavzu resurslari</th></tr></thead><tbody>
<tr><td>1</td><td>121</td><td>Bulutli texnologiyalar va taqsimlangan tizimlar</td><td>Облачные технологии</td><td>Cloud Technologies</td><td>Aniq fanlar va raqamli texnologiyalar kafedrasi</td><td><a href="uqituvchi_fan_reseurs.asp?fan=121">8</a></td><td><a href="x">1</a></td><td>0</td><td>0</td><td><a href="y">16</a></td><td>0</td></tr>
<tr><td>2</td><td>448</td><td>Ma'lumotlar tuzilmasi va algoritmlar</td><td>Структуры данных</td><td>Data structures</td><td>Aniq fanlar va raqamli texnologiyalar kafedrasi</td><td>8</td><td>1</td><td>1</td><td>1</td><td>24</td><td>3</td></tr>
<tr><td>N</td><td>id</td><td>Fan nomi</td><td>Ruscha nomi</td><td>Inglizcha nomi</td><td>Kafedra nomi</td><td>Resusrs soni</td><td>Uquv reja soni</td><td>Fan dastur</td><td>Silabus</td><td>Fan mavzulari</td><td>Mavzu resurslari</td></tr>
</tbody></table>`

func TestParseSubjects(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(subjectsHTML))
	list, ok := parseSubjects(doc)
	if !ok || len(list) != 2 {
		t.Fatalf("%v %+v", ok, list)
	}
	if a := list[0]; a.ID != "121" || a.Programme != "0" || a.Syllabus != "0" || a.Topics != "16" || a.Resources != "8" {
		t.Fatalf("first: %+v", a)
	}
	if b := list[1]; b.Syllabus != "1" || b.TopicResources != "3" {
		t.Fatalf("second: %+v", b)
	}
	doc, _ = html.Parse(strings.NewReader(`<table><tr><th>Fan nomi</th></tr></table>`))
	if _, ok := parseSubjects(doc); ok {
		t.Fatal("a table without Silabus was read")
	}
}
