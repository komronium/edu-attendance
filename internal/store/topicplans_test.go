package store

import (
	"path/filepath"
	"strings"
	"testing"
)

func planBy(t *testing.T, s *Store, code, form string) TopicPlan {
	t.Helper()
	for _, p := range must(s.TopicPlans()) {
		if p.Code == code && p.Form == form {
			return p
		}
	}
	return TopicPlan{}
}

// "A1 A3 …" of the topics with this video
func withVideo(p TopicPlan, video string) string {
	var out []string
	for _, t := range p.Topics {
		if t.Video == video {
			out = append(out, t.N)
		}
	}
	return strings.Join(out, " ")
}

func TestFirstTopicPlans(t *testing.T) {
	s := open(t)
	for _, c := range []struct {
		form                string
		n                   int
		bor, sirtqi, yozish string
	}{
		{"kunduzgi", 22, "", "A1 A3 A9 A14 A19 A21", "A2 A4 A5 A6 A7 A8 A10 A11 A12 A13 A15 A16 A17 A18 A20 A22"},
		{"kechki", 15, "", "A1 A3 A9 A14", "A2 A4 A5 A6 A7 A8 A10 A11 A12 A13 A15"},
		{"sirtqi", 6, "A1 A3 A9 A14 A19 A21", "", ""},
	} {
		p := planBy(t, s, "KA1406", c.form)
		if len(p.Topics) != c.n || withVideo(p, "bor") != c.bor || withVideo(p, "sirtqi") != c.sirtqi || withVideo(p, "yozish") != c.yozish {
			t.Errorf("%s: %+v", c.form, p)
		}
	}
	if got := planBy(t, s, "KA1406", "sirtqi").Topics[4]; got.N != "A19" || got.Title != "Dasturiy vositalar xavfsizligi" {
		t.Errorf("%+v", got)
	}
}

func TestFirstPlansAreWrittenOnce(t *testing.T) {
	path := filepath.Join(t.TempDir(), "a.sqlite3")
	s := must(Open(path))
	check(s.SetTopicPlan("KA1406", "Kiberxavfsizlik asoslari", "kechki", nil))
	check(s.SetPlanVideo("KA1406", "kunduzgi", "A2", "yozildi"))
	check(s.Close())
	s = must(Open(path))
	defer s.Close()
	if p := planBy(t, s, "KA1406", "kechki"); len(p.Topics) != 0 {
		t.Errorf("a removed plan came back: %+v", p)
	}
	if got := withVideo(planBy(t, s, "KA1406", "kunduzgi"), "yozildi"); got != "A2" {
		t.Errorf("the teacher's change is gone: %q", got)
	}
}

func TestSetTopicPlan(t *testing.T) {
	s := open(t)
	topic := func(n, title string) any { return map[string]any{"n": n, "title": title} }
	check(s.SetPlanVideo("KA1406", "kechki", "A2", "yozildi"))
	// moved to another number and typed with another apostrophe: still the same topic
	check(s.SetTopicPlan(" ka1406 ", "Kiberxavfsizlik asoslari", "kechki", []any{
		topic("A1", "Axborot xavfsizligini ta’minlash darajalari"), topic("A2", "Axborot xavfsizligi siyosati"), topic("A3", "Yangi mavzu")}))
	p := planBy(t, s, "KA1406", "kechki")
	if len(p.Topics) != 3 || p.Topics[0].Video != "yozildi" || p.Topics[1].Video != "sirtqi" || p.Topics[2].Video != "yozish" {
		t.Fatalf("%+v", p)
	}
	check(s.SetTopicPlan("AL1", "Algoritmlash", "kunduzgi", []any{topic("A1", "Axborot xavfsizligi siyosati")}))
	if got := planBy(t, s, "AL1", "kunduzgi").Topics[0].Video; got != "yozish" {
		t.Errorf("taken from another subject's sirtqi plan: %s", got)
	}
	for name, err := range map[string]error{
		"code":          s.SetTopicPlan("", "Fan", "kechki", []any{topic("A1", "x")}),
		"form":          s.SetTopicPlan("AL1", "Fan", "tungi", []any{topic("A1", "x")}),
		"subject":       s.SetTopicPlan("AL1", " ", "kechki", []any{topic("A1", "x")}),
		"number":        s.SetTopicPlan("AL1", "Fan", "kechki", []any{topic("birinchi", "x")}),
		"no title":      s.SetTopicPlan("AL1", "Fan", "kechki", []any{topic("A1", " ")}),
		"same number":   s.SetTopicPlan("AL1", "Fan", "kechki", []any{topic("A1", "x"), topic("a1", "y")}),
		"same name":     s.SetTopicPlan("AL1", "Fan", "kechki", []any{topic("A1", "x"), topic("A2", "X.")}),
		"not a topic":   s.SetTopicPlan("AL1", "Fan", "kechki", []any{"x"}),
		"state":         s.SetPlanVideo("KA1406", "kechki", "A1", "boshqa"),
		"bor, kechki":   s.SetPlanVideo("KA1406", "kechki", "A1", "bor"),
		"sirtqi itself": s.SetPlanVideo("KA1406", "sirtqi", "A1", "sirtqi"),
		"no topic":      s.SetPlanVideo("KA1406", "kechki", "A99", "yozildi"),
		"no plan":       s.SetPlanVideo("XX1", "kechki", "A1", "yozildi"),
	} {
		if err == nil {
			t.Errorf("%s: accepted", name)
		}
	}
}
