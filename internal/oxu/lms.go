package oxu

import (
	"context"
	"errors"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"

	"golang.org/x/net/html"
)

// LMSModule is one course module of the teacher on the site's LMS ("Mening fanlarim").
type LMSModule struct {
	ID       string   `json:"id"`      // modul_id, for links to the module's pages on the site
	Title    string   `json:"title"`   // "Kiberxavfsizlik asoslari (S1-ATT-24) (5-semestr)"
	Subject  string   `json:"subject"` // the subject and department line under the title
	Status   string   `json:"status"`  // as the site shows it: Faol, Qoralama, Tekshiruvda, ...
	State    string   `json:"state"`   // the same as a key: faol, draft, review, del, or "" if unknown
	Open     string   `json:"open"`    // topics open to students
	Topics   string   `json:"topics"`  // topics in the module
	Notes    []string `json:"notes,omitempty"`
	Warning  string   `json:"warning,omitempty"` // e.g. "mavzular soni belgilanmagan"
	Credits  string   `json:"credits"`
	Hours    string   `json:"hours"`
	Students string   `json:"students"`
	// Plan is the topic count set by the head of department ("Modulda 6 ta mavzu bo'ladi"), "" when not set.
	Plan      string     `json:"plan,omitempty"`
	TopicList []LMSTopic `json:"topic_list"`
}

// LMSTopic is one topic of a module and whether it has a video lesson.
type LMSTopic struct {
	N         string `json:"n"`
	Title     string `json:"title"`
	State     string `json:"state"` // draft, review, approved, returned, or ""
	Resources int    `json:"resources"`
	Video     bool   `json:"video"`
	Ready     bool   `json:"ready"` // the video is processed for streaming ("HLS tayyor")

	id string // topic_id on the site, only to read its resources
}

// LMS is the teacher's LMS: modules, and the counters of the LMS dashboard.
type LMS struct {
	Modules  []LMSModule `json:"modules"`
	Pending  string      `json:"pending"`  // submissions not yet graded
	Unread   string      `json:"unread"`   // unread chat messages
	Requests string      `json:"requests"` // enrolment requests
	Progress string      `json:"progress"` // average mastery, "0%"
}

const (
	lmsModulesPage   = "/lms/modules/modullar.asp"
	lmsDashboardPage = "/lms/modules/dashboard.asp"
)

func (c *Client) lms(ctx context.Context) (*LMS, error) {
	doc, err := c.page(ctx, lmsModulesPage)
	if err != nil {
		return nil, err
	}
	modules, ok := parseModules(doc)
	if !ok {
		return nil, errors.New("LMS modullari sahifasi tanilmadi")
	}
	dash, err := c.page(ctx, lmsDashboardPage)
	if err != nil {
		return nil, err
	}
	out := parseDashboard(dash)
	if err := c.topics(ctx, modules); err != nil {
		return nil, err
	}
	out.Modules = modules
	return out, nil
}

var topicState = map[string]string{"0": "draft", "1": "review", "2": "approved", "3": "returned"}

// topics reads every module's topics, and the resources of each topic that has any, to see which have a
// video. A few pages at a time, like the timetable.
func (c *Client) topics(ctx context.Context, modules []LMSModule) error {
	type job struct{ m, t int }
	var jobs []job
	for i := range modules {
		if modules[i].ID == "" {
			continue
		}
		doc, err := c.page(ctx, "/lms/topics/mavzular.asp?"+url.Values{"modul_id": {modules[i].ID}}.Encode())
		if err != nil {
			return err
		}
		modules[i].Plan, modules[i].TopicList = parseTopics(doc)
		for j, t := range modules[i].TopicList {
			if t.Resources > 0 && t.id != "" {
				jobs = append(jobs, job{i, j})
			}
		}
	}
	errs := make([]error, len(jobs))
	slots := make(chan struct{}, weekPagesAtOnce)
	var wg sync.WaitGroup
	for k, jb := range jobs {
		wg.Add(1)
		go func(k int, t *LMSTopic) {
			defer wg.Done()
			slots <- struct{}{}
			defer func() { <-slots }()
			doc, err := c.page(ctx, "/lms/topics/resurslar.asp?"+url.Values{"topic_id": {t.id}}.Encode())
			if err != nil {
				errs[k] = err
				return
			}
			t.Video, t.Ready = parseVideo(doc)
		}(k, &modules[jb.m].TopicList[jb.t])
	}
	wg.Wait()
	for _, err := range errs {
		if err != nil {
			return err
		}
	}
	return nil
}

var planRe = regexp.MustCompile(`(\d+)\s*ta mavzu bo`)

// parseTopics reads a module's topic cards and the planned topic count.
func parseTopics(doc *html.Node) (plan string, list []LMSTopic) {
	if g := planRe.FindStringSubmatch(classText(doc, "mz-reja")); g != nil {
		plan = g[1]
	}
	list = []LMSTopic{}
	for _, card := range byClass(doc, "mavzu-card") {
		t := LMSTopic{N: classText(card, "mavzu-num"), State: topicState[attr(card, "data-th")]}
		if a := byClass(card, "mavzu-title"); len(a) > 0 {
			t.Title = text(a[0])
			if u, err := url.Parse(attr(a[0], "href")); err == nil && u.Host == "" {
				if v := u.Query().Get("topic_id"); isNumber(v) {
					t.id = v
				}
			}
		}
		if m := byClass(card, "mavzu-meta"); len(m) > 0 {
			if n, err := strconv.Atoi(firstNumber.FindString(text(m[0]))); err == nil && strings.Contains(text(m[0]), "resurs") {
				t.Resources = n
			}
		}
		if t.Title != "" {
			list = append(list, t)
		}
	}
	return plan, list
}

// parseVideo looks for a "Video dars" in the "Turi" column of the resource table.
func parseVideo(doc *html.Node) (video, ready bool) {
	for _, t := range tables(doc) {
		if len(t) == 0 {
			continue
		}
		col := -1
		for i, h := range t[0] {
			if h == "Turi" {
				col = i
			}
		}
		if col < 0 {
			continue
		}
		for _, r := range t[1:] {
			if len(r) > col && strings.Contains(r[col], "Video") {
				video = true
				ready = ready || strings.Contains(r[col], "tayyor")
			}
		}
	}
	return video, ready
}

var (
	firstNumber = regexp.MustCompile(`\d+`)
	openTopics  = regexp.MustCompile(`(\d+)\s*/\s*(\d+)`)
	moduleState = map[string]string{"mm-s-faol": "faol", "mm-s-draft": "draft", "mm-s-review": "review", "mm-s-del": "del"}
)

// parseModules reads the module cards. ok is false when the page is not the module list at all, so a
// changed page is a warning rather than an empty list.
func parseModules(doc *html.Node) (list []LMSModule, ok bool) {
	grids := byClass(doc, "mm-grid")
	if len(grids) == 0 {
		return nil, false
	}
	list = []LMSModule{}
	for _, card := range byClass(grids[0], "mm-card") {
		m := LMSModule{Title: classText(card, "mm-title"), Subject: classText(card, "mm-sub")}
		if m.Title == "" {
			continue
		}
		if st := byClass(card, "mm-status"); len(st) > 0 {
			m.Status = text(st[0])
			for class, key := range moduleState {
				if hasClass(st[0], class) {
					m.State = key
				}
			}
		}
		if mz := byClass(card, "mm-mz-matn"); len(mz) > 0 {
			if g := openTopics.FindStringSubmatch(text(mz[0])); g != nil {
				m.Open, m.Topics = g[1], g[2]
			}
			for _, class := range []string{"c0", "c1", "c3"} {
				for _, n := range byClass(mz[0], class) {
					m.Notes = append(m.Notes, strings.TrimSpace(strings.TrimLeft(text(n), "✎⚠✓✔✗✘ ")))
				}
			}
			m.Warning = strings.TrimSpace(strings.TrimLeft(classText(mz[0], "ogoh"), "⚠ "))
		}
		for _, chip := range byClass(card, "mm-chip") {
			t, n := text(chip), firstNumber.FindString(text(chip))
			switch {
			case strings.Contains(t, "kredit"):
				m.Credits = n
			case strings.Contains(t, "soat"):
				m.Hours = n
			case strings.Contains(t, "talaba"):
				m.Students = n
			}
		}
		m.ID = moduleID(card)
		list = append(list, m)
	}
	return list, true
}

// moduleID takes modul_id from the card's topics link, and only a plain number.
func moduleID(card *html.Node) string {
	id := ""
	walk(card, func(n *html.Node) {
		if id != "" || n.Type != html.ElementNode || n.Data != "a" {
			return
		}
		if u, err := url.Parse(attr(n, "href")); err == nil && u.Host == "" {
			if v := u.Query().Get("modul_id"); isNumber(v) {
				id = v
			}
		}
	})
	return id
}

// parseDashboard reads the counters by their labels, so a reordered grid still reads right.
func parseDashboard(doc *html.Node) *LMS {
	out := &LMS{}
	for _, card := range byClass(doc, "stat-card") {
		label, value := strings.ToLower(classText(card, "stat-label")), classText(card, "stat-value")
		switch {
		case strings.Contains(label, "tekshirilmagan"):
			out.Pending = value
		case strings.Contains(label, "xabar"):
			out.Unread = value
		case strings.Contains(label, "so'rov") || strings.Contains(label, "so‘rov"):
			out.Requests = value
		case strings.Contains(label, "o'zlashtirish") || strings.Contains(label, "o‘zlashtirish"):
			out.Progress = value
		}
	}
	return out
}
