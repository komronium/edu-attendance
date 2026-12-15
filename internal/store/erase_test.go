package store

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"testing"
)

// erasable is a file database with Aliyev Ali archived after three lessons (a retaken debt with a grade,
// an open debt, and a lesson deleted since) and Karimova Madina, who shares the first two.
func erasable(t *testing.T) (s *Store, path string, ali, madina int64) {
	t.Helper()
	s, path = fileStore(t)
	must(s.AddStudents(names("Aliyev Ali", "Karimova Madina")))
	st := must(s.Students())
	ali, madina = st[0].ID, st[1].ID
	first := must(s.StartSession("2026-11-02", "K4", "Sikllar", 1, 0))
	second := must(s.StartSession("2026-11-03", "K4", "Massivlar", 1, 0))
	deleted := must(s.StartSession("2026-11-04", "K4", "Satrlar", 1, 0))
	for _, id := range []int64{first, second, deleted} {
		check(s.SetPresent(id, ali, false))
	}
	check(s.SetPresent(first, madina, false))
	check(s.SetRetake(first, ali, true, "2026-11-05", "14:10", "K4 / 309"))
	check(s.SetGrade(first, ali, "4.5"))
	check(s.DeleteSession(deleted))
	check(s.UpdateStudent(ali, nil, false))
	return s, path, ali, madina
}

func count(t *testing.T, s *Store, query string, args ...any) int {
	t.Helper()
	var n int
	if err := s.db.QueryRow(query, args...).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func studentFiles(t *testing.T, path string) []string {
	t.Helper()
	return must(filepath.Glob(filepath.Join(BackupDir(path), "student-*")))
}

func TestErasingAnArchivedStudentLeavesNothingBehind(t *testing.T) {
	s, _, ali, madina := erasable(t)
	other := must(s.Student(madina))

	must(s.EraseStudent(ali, "Aliyev Ali"))

	if _, err := s.Student(ali); !errors.Is(err, ErrNotFound) {
		t.Fatalf("the student is still there: %v", err)
	}
	// the deleted lesson's row too: restoring that lesson must not bring the student back
	if n := count(t, s, "select count(*) from attendance where student_id = ?", ali); n != 0 {
		t.Fatalf("%d attendance rows left", n)
	}
	if n := count(t, s, "select count(*) from pragma_foreign_key_check"); n != 0 {
		t.Fatalf("%d orphan rows", n)
	}
	if r := must(s.Retakes()); r.Missed != 1 || r.Owed != 1 || r.Retaken != 0 {
		t.Fatalf("debts still count the student: %+v", r)
	}
	for _, se := range must(s.Sessions()) {
		if se.Total != 1 {
			t.Fatalf("lesson %s still counts the student: total %d", se.Date, se.Total)
		}
	}
	after := must(s.Student(madina))
	if after.Lessons != other.Lessons || after.Missed != other.Missed || after.Owed != other.Owed {
		t.Fatalf("another student changed: %+v -> %+v", other.Student, after.Student)
	}
}

func TestErasingRemovesARetakeSittingOnlyThisStudentHad(t *testing.T) {
	s, _, ali, madina := erasable(t)
	for id, who := range map[int64][]int64{7: {ali}, 8: {ali, madina}} {
		must(s.db.Exec("insert into retake_sessions (id, date, started_at) values (?, '2026-11-05', 1)", id))
		for _, st := range who {
			must(s.db.Exec("update attendance set retake_session_id=? where student_id=? and session_id=(select id from sessions where date=?)",
				id, st, map[int64]string{7: "2026-11-02", 8: "2026-11-03"}[id]))
		}
	}
	must(s.EraseStudent(ali, "Aliyev Ali"))
	if count(t, s, "select count(*) from retake_sessions where id = 7") != 0 {
		t.Fatal("a sitting nobody is on was left")
	}
	if count(t, s, "select count(*) from retake_sessions where id = 8") != 1 {
		t.Fatal("another student's sitting was removed")
	}
}

func TestErasingCoversEveryTableThatPointsAtStudents(t *testing.T) {
	s, path, ali, madina := erasable(t)
	must(s.db.Exec("create table student_notes (id integer primary key, who integer not null references students(id), note text)"))
	must(s.db.Exec("insert into student_notes (who, note) values (?, 'izoh'), (?, 'boshqa')", ali, madina))
	must(s.EraseStudent(ali, "Aliyev Ali"))
	if n := count(t, s, "select count(*) from student_notes"); n != 1 {
		t.Fatalf("%d notes left, want the other student's one", n)
	}
	var got struct{ Records map[string][]map[string]any }
	check(json.Unmarshal(must(os.ReadFile(studentFiles(t, path)[0])), &got))
	if n := got.Records["student_notes"]; len(n) != 1 || n[0]["note"] != "izoh" {
		t.Fatalf("notes in the backup: %v", n)
	}
}

func TestAnActiveStudentCannotBeErased(t *testing.T) {
	s, path, _, madina := erasable(t)
	_, err := s.EraseStudent(madina, "Karimova Madina")
	wantInvalid(t, err, "faqat arxivdagi talabani butunlay o'chirish mumkin")
	if must(s.Student(madina)).Lessons != 2 || len(studentFiles(t, path)) != 0 {
		t.Fatal("a refused erase changed something")
	}
}

func TestErasingNeedsTheFullName(t *testing.T) {
	s, path, ali, _ := erasable(t)
	for _, name := range []any{nil, "", "Aliyev", "aliyev ali", "Karimova Madina"} {
		_, err := s.EraseStudent(ali, name)
		wantInvalid(t, err, "ism mos kelmadi: talabaning to'liq ismini yozing")
	}
	if must(s.Student(ali)).Lessons != 2 || len(studentFiles(t, path)) != 0 {
		t.Fatal("a wrong name changed something")
	}
	if _, err := s.EraseStudent(999, "Aliyev Ali"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("unknown student: %v", err)
	}
}

func TestTheNameMatchesWhateverApostropheIsTyped(t *testing.T) {
	s := open(t)
	must(s.AddStudents(names("Gʻaniyev O‘tkir")))
	id := must(s.Students())[0].ID
	check(s.UpdateStudent(id, nil, false))
	must(s.EraseStudent(id, "  G'aniyev  O'tkir "))
	if n := len(must(s.Students())); n != 0 {
		t.Fatalf("%d students left", n)
	}
}

func TestErasingWritesEveryRecordToABackupFirst(t *testing.T) {
	s, path, ali, _ := erasable(t)
	file := must(s.EraseStudent(ali, "Aliyev Ali"))
	if files := studentFiles(t, path); len(files) != 1 || files[0] != file {
		t.Fatalf("backup files %v, returned %q", files, file)
	}
	if want := regexp.MustCompile(`^student-\d{8}-\d{6}\.\d{6}-` + strconv.FormatInt(ali, 10) + `\.json$`); !want.MatchString(filepath.Base(file)) {
		t.Fatalf("backup is named %s", filepath.Base(file))
	}
	if mode := must(os.Stat(file)).Mode().Perm(); mode != 0o600 {
		t.Fatalf("backup mode %o", mode)
	}
	var got struct {
		Student map[string]any
		Records map[string][]map[string]any
		Lessons []map[string]any
	}
	check(json.Unmarshal(must(os.ReadFile(file)), &got))
	if got.Student["name"] != "Aliyev Ali" || got.Student["id"] != float64(ali) {
		t.Fatalf("student %v", got.Student)
	}
	rows := got.Records["attendance"]
	if len(rows) != 3 || len(got.Lessons) != 3 {
		t.Fatalf("%d attendance rows, %d lessons, want 3 and 3", len(rows), len(got.Lessons))
	}
	if r := rows[0]; r["grade"] != 4.5 || r["retake_at"] != "2026-11-05" || r["retake_room"] != "K4 / 309" || got.Lessons[0]["topic"] != "Sikllar" {
		t.Fatalf("row %v, lesson %v", r, got.Lessons[0])
	}
}

func TestNothingIsErasedWhenTheBackupFails(t *testing.T) {
	s, path, ali, _ := erasable(t)
	check(os.WriteFile(BackupDir(path), []byte("not a directory"), 0o600))
	if _, err := s.EraseStudent(ali, "Aliyev Ali"); err == nil {
		t.Fatal("erased without a backup")
	}
	if must(s.Student(ali)).Lessons != 2 {
		t.Fatal("records were lost")
	}
}

func TestAFailedEraseIsRolledBackWhole(t *testing.T) {
	s, path, ali, _ := erasable(t)
	must(s.db.Exec("create trigger stop before delete on students begin select raise(abort, 'stop'); end"))
	if _, err := s.EraseStudent(ali, "Aliyev Ali"); err == nil {
		t.Fatal("no error")
	}
	if n := count(t, s, "select count(*) from attendance where student_id = ?", ali); n != 3 {
		t.Fatalf("%d attendance rows after a failed erase, want all 3", n)
	}
	if f := studentFiles(t, path); len(f) != 0 {
		t.Fatalf("a backup of a student who was not erased: %v", f)
	}
}
