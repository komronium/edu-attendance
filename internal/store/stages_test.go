package store

import (
	"database/sql"
	"path/filepath"
	"testing"
)

// The open lesson's stages are ticked one by one: ticking stage 7 alone ticks it alone, and a row saved
// before that keeps what it said (its first Step stages).
func TestKPIStagesOneByOne(t *testing.T) {
	s := open(t)
	yes, no := true, false
	const item = "Ochiq dars o'tkazish"
	check(s.SetKPIProgress("2026-12", item, 4.0)) // an older client: the first four stages
	row := must(s.KPIProgress())[0]
	if row.Stages != nil || row.StageBits(7) != 0b1111 {
		t.Fatalf("a step row is its first stages: %+v bits %b", row, row.StageBits(7))
	}
	// stage 7 alone: stages 5 and 6 stay unticked, 5/7
	check(s.SetKPIStages("2026-12", item, float64(0b1001111), &no))
	row = must(s.KPIProgress())[0]
	if row.Step != 5 || row.Stages == nil || *row.Stages != 0b1001111 || row.StageBits(7)&0b110000 != 0 {
		t.Fatalf("stage 7 alone: %+v", row)
	}
	if marks := must(s.KPIMarks()); len(marks) != 0 {
		t.Fatalf("5/7 is not done: %+v", marks)
	}
	// all seven tick the item, in the same step
	check(s.SetKPIStages("2026-12", item, float64(0b1111111), &yes))
	if marks := must(s.KPIMarks()); len(marks) != 1 {
		t.Fatalf("7/7 ticks the item: %+v", marks)
	}
	// a step again (cannot be done this month) forgets the stage bits
	check(s.SetKPIStep("2026-12", item, -1.0, &no))
	if row = must(s.KPIProgress())[0]; row.Stages != nil || row.Step != -1 || row.StageBits(7) != 0 {
		t.Fatalf("skip: %+v", row)
	}
	// none ticked clears the row
	check(s.SetKPIStages("2026-12", item, 0.0, nil))
	if got := must(s.KPIProgress()); len(got) != 0 {
		t.Fatalf("cleared: %+v", got)
	}
	wantInvalid(t, s.SetKPIStages("2026-12", item, float64(1<<maxStages), nil), "bosqichlar noto'g'ri")
	wantInvalid(t, s.SetKPIStages("2026-12", item, -1.0, nil), "bosqichlar noto'g'ri")
	wantInvalid(t, s.SetKPIStages("2026-12", item, 1.5, nil), "bosqichlar noto'g'ri")
	wantInvalid(t, s.SetKPIStages("x", item, 1.0, nil), "oy noto'g'ri")
}

// A database from before the stages column: it is added, and the rows keep what they said.
func TestKPIStagesMigration(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old.sqlite3")
	db := must(sql.Open("sqlite", path))
	if _, err := db.Exec(`create table kpi_progress (period text not null, item text not null, step integer not null, updated_at real not null, primary key (period, item));
		insert into kpi_progress values ('2026-12', 'Ochiq dars', 4, 0)`); err != nil {
		t.Fatal(err)
	}
	db.Close()
	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	got := must(s.KPIProgress())
	if len(got) != 1 || got[0].Step != 4 || got[0].Stages != nil || got[0].StageBits(7) != 0b1111 {
		t.Fatalf("4/7 must stay 4/7: %+v", got)
	}
}
