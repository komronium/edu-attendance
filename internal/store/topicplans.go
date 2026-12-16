package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

// TopicPlan is a subject's practical topics from its programme, for one form of study. It is the teacher's
// own and lives only here: it is ready before the site has a module or any topic. web/lib/lms.js matches the
// topics of a module to it by name.
type TopicPlan struct {
	Code    string      `json:"code"` // the subject's code in the study plan, "KA1406"
	Form    string      `json:"form"` // kunduzgi, kechki or sirtqi
	Subject string      `json:"subject"`
	Topics  []PlanTopic `json:"topics"`
}

// PlanTopic is one topic and its video: a state of LMSVideo, or "bor" when it is approved with its video.
type PlanTopic struct {
	N     string `json:"n"` // as the programme numbers it, "A14"
	Title string `json:"title"`
	Video string `json:"video"`
}

const maxPlanTopics = 100

var (
	planForms  = []string{"kunduzgi", "kechki", "sirtqi"}
	planCodeRe = regexp.MustCompile(`^[A-Z0-9][A-Z0-9.-]{0,19}$`)
	planNRe    = regexp.MustCompile(`^[A-Z]{0,3}\d{1,3}$`)
)

func (s *Store) TopicPlans() ([]TopicPlan, error) { return topicPlans(s.db) }

func topicPlans(q querier) ([]TopicPlan, error) {
	plans, err := list(q, "select code, form, subject, topics from topic_plans", nil, func(r *sql.Rows) (TopicPlan, error) {
		var p TopicPlan
		var raw string
		if err := r.Scan(&p.Code, &p.Form, &p.Subject, &raw); err != nil {
			return p, err
		}
		return p, json.Unmarshal([]byte(raw), &p.Topics)
	})
	slices.SortFunc(plans, func(a, b TopicPlan) int {
		if a.Subject != b.Subject {
			return strings.Compare(a.Subject, b.Subject)
		}
		if a.Code != b.Code {
			return strings.Compare(a.Code, b.Code)
		}
		return slices.Index(planForms, a.Form) - slices.Index(planForms, b.Form)
	})
	return plans, err
}

// planKey is a topic's name as it is compared: no case, no apostrophes, no punctuation.
func planKey(title string) string {
	title = strings.NewReplacer("ʻ", "", "ʼ", "", "'", "", "`", "", "‘", "", "’", "").Replace(strings.ToLower(title))
	return strings.TrimSpace(notWordRe.ReplaceAllString(title, " "))
}

var notWordRe = regexp.MustCompile(`[^\p{L}\p{N}]+`)

// SetTopicPlan replaces the topics of a subject in one form of study; an empty list removes the plan. A
// topic that was there by name keeps its video. A new one is taken from the sirtqi plan of the same subject
// when that has it, else it is to be recorded.
func (s *Store) SetTopicPlan(code, subject, form any, topics []any) error {
	c, f := strings.ToUpper(strings.TrimSpace(str(code))), str(form)
	if !planCodeRe.MatchString(c) {
		return &ValidationError{Msg: "fan kodi noto'g'ri", Field: "code"}
	}
	if !slices.Contains(planForms, f) {
		return invalid("ta'lim shakli noto'g'ri")
	}
	subj, err := cleanText(subject, "fan", 300, true)
	if err != nil {
		return err
	}
	if len(topics) > maxPlanTopics {
		return invalid("mavzular %d tadan oshmasin", maxPlanTopics)
	}
	clean, names, numbers := make([]PlanTopic, 0, len(topics)), map[string]bool{}, map[string]bool{}
	for _, v := range topics {
		m, _ := v.(map[string]any)
		n := strings.ToUpper(strings.TrimSpace(str(m["n"])))
		title, err := cleanText(m["title"], "mavzu", 200, true)
		if err != nil {
			return err
		}
		if !planNRe.MatchString(n) {
			return invalid("mavzu raqami noto'g'ri: %s", title)
		}
		if names[planKey(title)] || numbers[n] {
			return invalid("mavzu takrorlangan: %s %s", n, title)
		}
		names[planKey(title)], numbers[n] = true, true
		clean = append(clean, PlanTopic{N: n, Title: title})
	}
	return s.tx(func(tx *sql.Tx) error {
		if len(clean) == 0 {
			_, err := tx.Exec("delete from topic_plans where code=? and form=?", c, f)
			return err
		}
		plans, err := topicPlans(tx)
		if err != nil {
			return err
		}
		had, extramural := map[string]string{}, map[string]bool{}
		for _, p := range plans {
			for _, t := range p.Topics {
				if p.Code == c && p.Form == f {
					had[planKey(t.Title)] = t.Video
				} else if p.Code == c && p.Form == "sirtqi" {
					extramural[planKey(t.Title)] = true
				}
			}
		}
		for i := range clean {
			key := planKey(clean[i].Title)
			switch {
			case had[key] != "":
				clean[i].Video = had[key]
			case extramural[key]:
				clean[i].Video = "sirtqi"
			default:
				clean[i].Video = "yozish"
			}
		}
		return savePlan(tx, TopicPlan{Code: c, Form: f, Subject: subj, Topics: clean})
	})
}

func savePlan(q querier, p TopicPlan) error {
	raw, err := json.Marshal(p.Topics)
	if err != nil {
		return err
	}
	_, err = q.Exec("insert into topic_plans (code, form, subject, topics, updated_at) values (?, ?, ?, ?, ?)"+
		" on conflict (code, form) do update set subject = excluded.subject, topics = excluded.topics, updated_at = excluded.updated_at",
		p.Code, p.Form, p.Subject, string(raw), now())
	return err
}

// SetPlanVideo records the video of one planned topic. "bor" is for the sirtqi plan, "sirtqi" for the others.
func (s *Store) SetPlanVideo(code, form, n, state any) error {
	c, f, num, st := str(code), str(form), str(n), str(state)
	if !lmsVideoStates[st] && st != "bor" || st == "bor" && f != "sirtqi" || st == "sirtqi" && f == "sirtqi" {
		return invalid("video holati noto'g'ri")
	}
	return s.tx(func(tx *sql.Tx) error {
		var p TopicPlan
		var raw string
		err := tx.QueryRow("select code, form, subject, topics from topic_plans where code=? and form=?", c, f).Scan(&p.Code, &p.Form, &p.Subject, &raw)
		if errors.Is(err, sql.ErrNoRows) {
			return ErrNotFound
		} else if err != nil {
			return err
		}
		if err := json.Unmarshal([]byte(raw), &p.Topics); err != nil {
			return err
		}
		i := slices.IndexFunc(p.Topics, func(t PlanTopic) bool { return t.N == num })
		if i < 0 {
			return ErrNotFound
		}
		p.Topics[i].Video = st
		return savePlan(tx, p)
	})
}

// cyberTopics are the practical topics of KA1406 in its full-time programme, A1 to A22 (2026-2027). The
// evening programme is the first fifteen, the extramural one the six of cyberExtramural.
var cyberTopics = []string{
	"Kiberxavfsizlikning asosiy tushunchalari",
	"Axborot xavfsizligini ta'minlash darajalari",
	"Axborotning kriptografik himoyasi",
	"Kriptografiya tarixi va klassik shifrlar",
	"Simmetrik kriptotizimlar",
	"Ochiq kalitli kriptotizimlar",
	"Elektron raqamli imzo va ma'lumotlar yaxlitligi",
	"Disk va fayllarni shifrlash",
	"Foydalanishni nazoratlash",
	"Parolli autentifikatsiya va hujumlar",
	"Biometrik autentifikatsiya",
	"Ma'lumotlarni fizik himoyalash",
	"Foydalanishni boshqarish modellari",
	"Tarmoq xavfsizligi asoslari",
	"Tarmoq zaifliklari va hujumlari",
	"Firewall, VPN va simsiz xavfsizlik",
	"Foydalanuvchanlikni ta'minlash",
	"Zaxiralash va hodisalarni qaydlash",
	"Dasturiy vositalar xavfsizligi",
	"Zararkunanda dasturiy kodlar",
	"Axborot xavfsizligi siyosati",
	"Kiberjinoyatchilik, kiberhuquq va kiberetika",
}

var cyberExtramural = []int{1, 3, 9, 14, 19, 21} // approved on the site, each with its video

const plansSeeded = "topic_plans_seeded" // in settings, so a plan changed or removed later is not put back

// seedTopicPlans writes the first plans, once.
func (s *Store) seedTopicPlans() error {
	return s.tx(func(tx *sql.Tx) error {
		if done, err := exists(tx, "select 1 from settings where key=?", plansSeeded); err != nil || done {
			return err
		}
		plan := func(form string, upTo int, shared, rest string) TopicPlan {
			p := TopicPlan{Code: "KA1406", Form: form, Subject: "Kiberxavfsizlik asoslari"}
			for i, title := range cyberTopics[:upTo] {
				video := rest
				if slices.Contains(cyberExtramural, i+1) {
					video = shared
				}
				if video != "" {
					p.Topics = append(p.Topics, PlanTopic{N: "A" + strconv.Itoa(i+1), Title: title, Video: video})
				}
			}
			return p
		}
		for _, p := range []TopicPlan{plan("sirtqi", 22, "bor", ""), plan("kechki", 15, "sirtqi", "yozish"), plan("kunduzgi", 22, "sirtqi", "yozish")} {
			if err := savePlan(tx, p); err != nil {
				return err
			}
		}
		_, err := tx.Exec("insert into settings (key, value) values (?, '1')", plansSeeded)
		return err
	})
}
