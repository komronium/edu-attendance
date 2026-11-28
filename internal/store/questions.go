package store

import (
	"database/sql"
	"encoding/json"
	"strings"
)

// TopicQuestions holds the teacher's custom oral questions and practical exercises for a missed topic.
type TopicQuestions struct {
	Oral  []string `json:"oral"`
	Tasks []string `json:"tasks"`
}

const maxQuestions = 30

func cleanQuestionList(raw []any, field string) ([]string, error) {
	clean := make([]string, 0, len(raw))
	seen := map[string]bool{}
	for _, x := range raw {
		text, err := cleanText(x, field, 400, false)
		if err != nil {
			return nil, err
		}
		if text == "" {
			continue
		}
		key := strings.ToLower(text)
		if seen[key] {
			continue
		}
		seen[key] = true
		clean = append(clean, text)
	}
	if len(clean) > maxQuestions {
		return nil, invalid("%s %d tadan oshmasin", field, maxQuestions)
	}
	return clean, nil
}

// TopicQuestions returns every customized oral/task question set keyed by normalized topic or session:<id>.
func (s *Store) TopicQuestions() (map[string]TopicQuestions, error) {
	out := map[string]TopicQuestions{}
	rows, err := list(s.db, "select topic_key, oral, tasks from topic_questions", nil, func(r *sql.Rows) ([3]string, error) {
		var v [3]string
		err := r.Scan(&v[0], &v[1], &v[2])
		return v, err
	})
	if err != nil {
		return nil, err
	}
	for _, v := range rows {
		oral := []string{}
		if json.Unmarshal([]byte(v[1]), &oral) != nil || oral == nil {
			oral = []string{}
		}
		tasks := []string{}
		if json.Unmarshal([]byte(v[2]), &tasks) != nil || tasks == nil {
			tasks = []string{}
		}
		out[v[0]] = TopicQuestions{Oral: oral, Tasks: tasks}
	}
	return out, nil
}

// SetTopicQuestions saves custom oral questions and tasks for a topic key; clearing both deletes the override.
func (s *Store) SetTopicQuestions(topicKey any, oral, tasks []any) error {
	key, err := cleanText(topicKey, "mavzu", 220, true)
	if err != nil {
		return err
	}
	cleanOral, err := cleanQuestionList(oral, "savollar")
	if err != nil {
		return err
	}
	cleanTasks, err := cleanQuestionList(tasks, "masalalar")
	if err != nil {
		return err
	}
	if len(cleanOral) == 0 && len(cleanTasks) == 0 {
		_, err := s.db.Exec("delete from topic_questions where topic_key=?", key)
		return err
	}
	oralJSON, err := json.Marshal(cleanOral)
	if err != nil {
		return err
	}
	tasksJSON, err := json.Marshal(cleanTasks)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(
		"insert into topic_questions (topic_key, oral, tasks, updated_at) values (?,?,?,?)"+
			" on conflict (topic_key) do update set oral=excluded.oral, tasks=excluded.tasks, updated_at=excluded.updated_at",
		key, string(oralJSON), string(tasksJSON), now())
	return err
}
