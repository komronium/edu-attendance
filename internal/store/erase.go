package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"strings"
	"time"
)

// StudentPrefix names the records of erased students in a backup directory: student-<time>-<id>.json.
// Neither `backup --keep` nor Prune touches them.
const StudentPrefix = "student-"

// erasedStudent is everything the database knew about a student, as it is written before they are erased.
type erasedStudent struct {
	ErasedAt string                      `json:"erased_at"`
	Student  map[string]any              `json:"student"`
	Records  map[string][]map[string]any `json:"records"` // by table: the rows that point at the student
	Lessons  []map[string]any            `json:"lessons"` // the lessons those rows name; they stay
	Retakes  []map[string]any            `json:"retake_sessions"`
}

// link is a column that references students(id).
type link struct{ table, column string }

// EraseStudent removes an archived student for good, with every row that points at them, and returns the
// path of the JSON copy of those rows written to BackupDir first ("" for an in-memory database). name must
// be the student's full name. It is all one transaction: if the copy or any delete fails, nothing changes.
func (s *Store) EraseStudent(id int64, name any) (string, error) {
	file := ""
	err := s.tx(func(tx *sql.Tx) error {
		var full string
		var active bool
		err := tx.QueryRow("select name, active from students where id=?", id).Scan(&full, &active)
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		} else if err != nil {
			return err
		}
		if active {
			return invalid("faqat arxivdagi talabani butunlay o'chirish mumkin")
		}
		if typedName(str(name)) != typedName(full) {
			return &ValidationError{Msg: "ism mos kelmadi: talabaning to'liq ismini yozing", Field: "name"}
		}
		links, err := studentLinks(tx)
		if err != nil {
			return err
		}
		record, err := studentRecord(tx, id, links)
		if err != nil {
			return err
		}
		if s.path != "" {
			raw, err := json.MarshalIndent(record, "", "  ")
			if err != nil {
				return err
			}
			if file, err = WriteCopy(raw, BackupDir(s.path), StudentPrefix, fmt.Sprintf("-%d.json", id)); err != nil {
				return fmt.Errorf("backup before erasing a student: %w", err)
			}
		}
		if err := eraseRows(tx, id, links, record.Retakes); err != nil {
			if file != "" {
				os.Remove(file) // the student is still here
			}
			return err
		}
		return nil
	})
	if err != nil {
		return "", err
	}
	return file, nil
}

// typedName is a name as it is compared with one typed by hand: a phone keyboard has its own apostrophe.
// web/lib/rules.js has the same rule.
func typedName(name string) string {
	return strings.NewReplacer("ʻ", "'", "ʼ", "'", "`", "'", "‘", "'", "’", "'").Replace(strings.Join(strings.Fields(name), " "))
}

// studentLinks finds the references in the schema itself, so a table added later is covered too.
func studentLinks(q querier) ([]link, error) {
	return list(q, `select m.name, f."from" from sqlite_master m join pragma_foreign_key_list(m.name) f
        where m.type = 'table' and f."table" = 'students' order by m.name`, nil, func(r *sql.Rows) (link, error) {
		var l link
		err := r.Scan(&l.table, &l.column)
		return l, err
	})
}

func studentRecord(q querier, id int64, links []link) (*erasedStudent, error) {
	out := &erasedStudent{ErasedAt: time.Now().In(Tashkent()).Format(time.RFC3339), Records: map[string][]map[string]any{}}
	found, err := rowMaps(q, "select * from students where id=?", id)
	if err != nil {
		return nil, err
	}
	out.Student = found[0]
	for _, l := range links {
		rows, err := rowMaps(q, fmt.Sprintf(`select * from "%s" where "%s"=? order by 1`, l.table, l.column), id)
		if err != nil {
			return nil, err
		}
		out.Records[l.table] = append(out.Records[l.table], rows...)
	}
	// deleted lessons included: they can still be restored, and the student's row is on them
	if out.Lessons, err = rowMaps(q, `select id, date, para, started_at, room, topic, deleted_at from sessions
        where id in (select session_id from attendance where student_id=?) order by id`, id); err != nil {
		return nil, err
	}
	out.Retakes, err = rowMaps(q, `select * from retake_sessions
        where id in (select retake_session_id from attendance where student_id=?) order by id`, id)
	return out, err
}

func eraseRows(tx *sql.Tx, id int64, links []link, sittings []map[string]any) error {
	for _, l := range links {
		if _, err := tx.Exec(fmt.Sprintf(`delete from "%s" where "%s"=?`, l.table, l.column), id); err != nil {
			return err
		}
	}
	for _, r := range sittings { // an old retake sitting that only this student was on
		if _, err := tx.Exec("delete from retake_sessions where id=? and id not in (select retake_session_id from attendance where retake_session_id is not null)", r["id"]); err != nil {
			return err
		}
	}
	return affected(tx.Exec("delete from students where id=?", id))
}

// rowMaps reads whole rows as column name -> value.
func rowMaps(q querier, query string, args ...any) ([]map[string]any, error) {
	return list(q, query, args, func(r *sql.Rows) (map[string]any, error) {
		cols, err := r.Columns()
		if err != nil {
			return nil, err
		}
		vals, ptrs := make([]any, len(cols)), make([]any, len(cols))
		for i := range vals {
			ptrs[i] = &vals[i]
		}
		if err := r.Scan(ptrs...); err != nil {
			return nil, err
		}
		row := make(map[string]any, len(cols))
		for i, c := range cols {
			row[c] = vals[i]
		}
		return row, nil
	})
}
