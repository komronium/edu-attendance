package oxu

import (
	"context"
	"strings"
	"testing"

	"golang.org/x/net/html"
)

const topicsForm = `<select name="ses"><option value="0">Tanlanmagan</option><option value="22">2026-2027 Kuzgi semestr</option></select>
<select name="fan"><option value="0">TANLANMAGAN</option><option value="121">Bulutli texnologiyalar</option><option value="7">Algoritmlar</option></select>
<select name="ur_fan"><option value="0">TANLANMAGAN</option></select>`

const topicsBulutli = `<select name="ur_fan"><option value="0">TANLANMAGAN</option><option value="555">60610100 -Kompyuter ilmlari</option></select>`

const topicsTable = `<table><thead><tr><th>N</th><th>Fan</th><th>Mavzu nomi</th><th>Resurs</th><th>Kiritilgan vaqt</th><th>Dars turi</th></tr></thead><tbody>
<tr><td>1</td><td>Bulutli texnologiyalar</td><td>Infratuzilma xizmat sifatida - IaaS</td><td>950527 <button>O'chirish</button></td><td>22.09.2026 10:28</td><td>Ma'ruza</td></tr>
<tr><td>2</td><td>Bulutli texnologiyalar</td><td>Platforma xizmat sifatida - PaaS</td><td></td><td>22.09.2026 10:28</td><td>Amaliyot</td></tr>
</tbody></table>`

func TestParseSiteTopics(t *testing.T) {
	doc, _ := html.Parse(strings.NewReader(topicsTable))
	list := parseSiteTopics(doc)
	if len(list) != 2 || list[0].Title != "Infratuzilma xizmat sifatida - IaaS" || !list[0].Resource || list[1].Resource || list[1].Type != "Amaliyot" {
		t.Fatalf("%+v", list)
	}
}

func TestSubjectTopicsNamesEveryFilter(t *testing.T) {
	routes := map[string]string{
		"/kabinet.asp":          `<h4>Maxsus kod: 123456</h4>`,
		topicsPage:              topicsForm,
		topicsPage + "?fan=121": topicsBulutli,
		topicsPage + "?fan=7":   topicsForm, // no study plan: nothing read
		topicsPage + "?dars_turi=0&fan=121&ses=22&ur_fan=555": topicsTable,
	}
	c, _ := site(t, routes)
	got, err := c.subjectTopics(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 1 || got[0].Subject != "Bulutli texnologiyalar" || got[0].Plan != "60610100 -Kompyuter ilmlari" || len(got[0].Topics) != 2 {
		t.Fatalf("%+v", got)
	}
}
