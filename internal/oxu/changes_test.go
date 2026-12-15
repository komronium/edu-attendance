package oxu

import (
	"os"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"
)

// at is a Tashkent clock reading on the given day.
func at(date, clock string) time.Time {
	t, err := time.ParseInLocation("2006-01-02 15:04", date+" "+clock, time.FixedZone("UZT", 5*3600))
	if err != nil {
		panic(err)
	}
	return t
}

func lesson(date, para string) Lesson {
	return Lesson{Date: date, Para: para, Subject: "Fan", Group: "G-1"}
}

func TestChanges(t *testing.T) {
	now := at("2026-11-05", "20:00")
	prev := &Data{Lessons: []Lesson{lesson("2026-11-01", "1"), lesson("2026-11-09", "3"), lesson("2026-11-10", "3")}, Unsaved: []Lesson{lesson("2026-10-01", "2")}}
	next := &Data{Lessons: []Lesson{lesson("2026-11-09", "3"), lesson("2026-11-11", "4")}, Unsaved: []Lesson{lesson("2026-10-01", "2"), lesson("2026-11-04", "5")}}
	got := Changes(prev, next, now, now.Add(-time.Hour))
	if len(got) != 3 {
		t.Fatalf("%+v", got)
	}
	if got[0].Kind != "lesson_added" || got[0].Body != "11.11.2026, 4-para: Fan · G-1" {
		t.Fatalf("%+v", got[0])
	}
	if got[1].Kind != "lesson_removed" || !strings.HasPrefix(got[1].Body, "10.11.2026") {
		t.Fatalf("a past lesson leaving the window is not a removal: %+v", got[1])
	}
	if got[2].Kind != "attendance_missing" || !strings.HasPrefix(got[2].Body, "04.11.2026") {
		t.Fatalf("%+v", got[2])
	}
}

func TestFirstSyncCreatesNoNotices(t *testing.T) {
	next := &Data{Lessons: []Lesson{lesson("2026-11-09", "3")}, Unsaved: []Lesson{lesson("2026-10-01", "2")}}
	if got := Changes(nil, next, at("2026-11-05", "12:00"), time.Time{}); got != nil {
		t.Fatalf("%+v", got)
	}
	// an older snapshot had no unsaved list: filling it in the first time is not news
	if got := Changes(&Data{Lessons: []Lesson{lesson("2026-11-09", "3")}}, next, at("2026-11-05", "12:00"), time.Time{}); len(got) != 0 {
		t.Fatalf("%+v", got)
	}
}

func TestManyChangesStayListedOneByOne(t *testing.T) {
	next := &Data{Lessons: []Lesson{lesson("2026-11-16", "1"), lesson("2026-11-16", "2"), lesson("2026-11-17", "1"), lesson("2026-11-17", "2"), lesson("2026-11-18", "1")}}
	got := Changes(&Data{Lessons: []Lesson{}}, next, at("2026-11-05", "12:00"), time.Time{})
	if len(got) != 1 || got[0].Title != "5 ta yangi dars qo'shildi" || len(strings.Split(got[0].Body, "\n")) != 5 || strings.Contains(got[0].Body, "va yana") {
		t.Fatalf("%+v", got)
	}
}

// the site lists today's lessons as unsaved from the morning: nothing to say until the para is over
func TestAttendanceIsMissingOnlyAfterThePara(t *testing.T) {
	prev := &Data{Unsaved: []Lesson{}}
	next := &Data{Unsaved: []Lesson{lesson("2026-11-10", "5"), lesson("2026-11-10", "6")}}
	if got := Changes(prev, next, at("2026-11-10", "09:55"), at("2026-11-10", "09:45")); len(got) != 0 {
		t.Fatalf("lessons later today are not missing yet: %+v", got)
	}
	// the 5th para ends at 16:10: it is reported then, once, though the site listed it all day
	later := &Data{Unsaved: next.Unsaved}
	got := Changes(next, later, at("2026-11-10", "16:30"), at("2026-11-10", "16:00"))
	if len(got) != 1 || got[0].Kind != "attendance_missing" || !strings.Contains(got[0].Body, "5-para") || strings.Contains(got[0].Body, "6-para") {
		t.Fatalf("%+v", got)
	}
	if got := Changes(later, later, at("2026-11-10", "16:45"), at("2026-11-10", "16:30")); len(got) != 0 {
		t.Fatalf("told twice: %+v", got)
	}
}

// The page and the notices both need to know when a para ends; they keep their own copy of the
// university's times. This fails when one changes without the other.
func TestParaEndTimesMatchThePage(t *testing.T) {
	raw, err := os.ReadFile("../../web/lib/dates.js")
	if err != nil {
		t.Fatal(err)
	}
	block := regexp.MustCompile(`PARA_TIMES = \{([^}]*)\}`).FindSubmatch(raw)
	if block == nil {
		t.Fatal("PARA_TIMES not found in web/lib/dates.js")
	}
	entries := regexp.MustCompile(`(\d+): \["\d\d:\d\d", "(\d\d:\d\d)"\]`).FindAllSubmatch(block[1], -1)
	if len(entries) != len(paraEnd) {
		t.Fatalf("the page has %d paras, the notices %d", len(entries), len(paraEnd))
	}
	for _, e := range entries {
		n, _ := strconv.Atoi(string(e[1]))
		if paraEnd[n] != string(e[2]) {
			t.Errorf("para %d ends %s on the page, %s in the notices", n, e[2], paraEnd[n])
		}
	}
}

// An independent-study para has no attendance, though the site lists it as unsaved: no notice.
func TestIndependentStudyIsNeverMissing(t *testing.T) {
	self := Lesson{Date: "2026-12-14", Para: "7", Subject: "Fan", Type: "Mustaqil talim", Group: "K4-ATT-25"}
	if !self.Independent() || lesson("2026-12-14", "7").Independent() || (Lesson{Type: "Ma`ruza"}).Independent() {
		t.Fatal("Independent reads the site's lesson type")
	}
	prev := &Data{Unsaved: []Lesson{}}
	next := &Data{Unsaved: []Lesson{self}}
	if got := Changes(prev, next, at("2026-12-14", "20:00"), at("2026-12-14", "17:00")); len(got) != 0 {
		t.Fatalf("%+v", got)
	}
}

func TestKPIChangesAreTold(t *testing.T) {
	now := at("2026-12-15", "20:00")
	paper := func(title, status string) Paper {
		return Paper{Title: title, Band: "Xalqaro anjuman tezisi", Date: "2026-11-27", Status: status}
	}
	kpi := func(k string, papers ...Paper) *Data { return &Data{KPI: &KPI{K: k, Papers: papers}} }
	prev := kpi("2.00", paper("A", "Yuklandi"), paper("B", "Yuklandi"), paper("C", "Yuklandi"), paper("D", "Tasdiqlandi"))
	next := kpi("3.50", paper("A", "Tasdiqlandi"), paper("B", "Rad etildi"), paper("C", "Yuklandi"), paper("D", "Tasdiqlandi"),
		paper("E", "Tasdiqlandi"), paper("F", "Yuklandi"))

	got := Changes(prev, next, now, now.Add(-time.Hour))
	want := []Change{
		{Kind: "kpi_rejected", Title: "Ilmiy ish rad etildi", Body: "B · Xalqaro anjuman tezisi\nIzohini saytda ko'ring: 5 ish kuni ichida tuzatib qayta yuklash mumkin.", Link: "#/ilmiy-kpi"},
		{Kind: "kpi_approved", Title: "2 ta ilmiy ish tasdiqlandi", Body: "A · Xalqaro anjuman tezisi\nE · Xalqaro anjuman tezisi", Link: "#/ilmiy-kpi"},
		{Kind: "kpi_up", Title: "Ilmiy KPI ball oshdi: 2 → 3.5", Body: "+1.5 ball", Link: "#/ilmiy-kpi"},
	}
	if len(got) != len(want) {
		t.Fatalf("%+v", got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("%d:\n got %+v\nwant %+v", i, got[i], want[i])
		}
	}

	if got := Changes(next, next, now, now); len(got) != 0 {
		t.Fatalf("told twice: %+v", got)
	}
	if got := Changes(next, kpi("2.00", next.KPI.Papers...), now, now); len(got) != 1 || got[0].Kind != "kpi_down" || got[0].Title != "Ilmiy KPI ball kamaydi: 3.5 → 2" {
		t.Fatalf("a drop: %+v", got)
	}
	// nothing to compare with, or a page that did not say
	for _, d := range []*Data{{}, kpi("")} {
		if got := Changes(d, kpi("2.00"), now, now); len(got) != 0 {
			t.Fatalf("%+v", got)
		}
		if got := Changes(kpi("2.00"), d, now, now); len(got) != 0 {
			t.Fatalf("%+v", got)
		}
	}
}

func TestOnlyARealApprovalIsOne(t *testing.T) {
	for status, want := range map[string]string{"Tasdiqlandi": "approved", "Tasdiqlangan": "approved", "Rad etildi": "rejected",
		"Qaytarildi": "rejected", "Tasdiqlanmadi": "rejected", "Yuklandi": "review", "Tasdiqlash kutilmoqda": "review", "": "review"} {
		if got := (Paper{Status: status}).State(); got != want {
			t.Errorf("%q: %s, want %s", status, got, want)
		}
	}
}
