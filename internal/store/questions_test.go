package store

import (
	"strings"
	"testing"
)

func TestTopicQuestions(t *testing.T) {
	s := open(t)
	got := must(s.TopicQuestions())
	if got == nil || len(got) != 0 {
		t.Fatalf("want non-nil empty map, got %+v", got)
	}

	check(s.SetTopicQuestions("  while   sikl operatori ", []any{" while   nima? ", "while nima?", "", "Qachon cheksiz sikl bo'ladi?"}, []any{"1 dan 10 gacha chiqaring", "1 DAN 10 GACHA CHIQARING"}))
	got = must(s.TopicQuestions())
	q, ok := got["while sikl operatori"]
	if !ok || len(q.Oral) != 2 || q.Oral[0] != "while nima?" || q.Oral[1] != "Qachon cheksiz sikl bo'ladi?" || len(q.Tasks) != 1 || q.Tasks[0] != "1 dan 10 gacha chiqaring" {
		t.Fatalf("unexpected saved questions: %+v", got)
	}

	// overwrite existing key with tasks only (oral must remain non-nil empty slice)
	check(s.SetTopicQuestions("while sikl operatori", nil, []any{"Juft sonlarni chiqaring"}))
	got = must(s.TopicQuestions())
	q = got["while sikl operatori"]
	if q.Oral == nil || len(q.Oral) != 0 || len(q.Tasks) != 1 || q.Tasks[0] != "Juft sonlarni chiqaring" {
		t.Fatalf("unexpected overwritten questions: %+v", got)
	}

	// clearing both lists deletes the override
	check(s.SetTopicQuestions("while sikl operatori", nil, []any{"  "}))
	got = must(s.TopicQuestions())
	if len(got) != 0 {
		t.Fatalf("expected cleared override, got %+v", got)
	}
}

func TestTopicQuestionsValidation(t *testing.T) {
	s := open(t)
	wantInvalid(t, s.SetTopicQuestions("   ", []any{"a"}, nil), "mavzu bo'sh bo'lmasligi kerak")

	longItem := strings.Repeat("a", 401)
	wantInvalid(t, s.SetTopicQuestions("sikllar", []any{longItem}, nil), "savollar 400 belgidan oshmasin")

	many := make([]any, 31)
	for i := range many {
		many[i] = "Savol " + string(rune('A'+i%26)) + string(rune('0'+i))
	}
	wantInvalid(t, s.SetTopicQuestions("sikllar", many, nil), "savollar 30 tadan oshmasin")
	wantInvalid(t, s.SetTopicQuestions("sikllar", nil, many), "masalalar 30 tadan oshmasin")
}
